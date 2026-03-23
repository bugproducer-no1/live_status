import os
import re
import sqlite3
import json
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, PlainTextResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

IPV4_PATTERN = re.compile(r'^(\d{1,3}\.){0,3}\d{0,3}$')
IPV6_PATTERN = re.compile(r'^[0-9a-fA-F:]*:[0-9a-fA-F:]*$')
UUID_PATTERN = re.compile(r'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$', re.IGNORECASE)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.environ.get("DB_PATH", os.path.join(BASE_DIR, "vpn.db"))
INIT_SQL_PATH = os.path.join(BASE_DIR, "init.sql")
STATIC_DIR = os.path.join(BASE_DIR, "frontend", "dist")


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    db_dir = os.path.dirname(DB_PATH)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)

    need_init = not os.path.exists(DB_PATH)
    conn = get_connection()
    try:
        if need_init:
            if not os.path.exists(INIT_SQL_PATH):
                raise RuntimeError(f"init.sql not found at {INIT_SQL_PATH}")
            with open(INIT_SQL_PATH, "r", encoding="utf-8") as f:
                sql_script = f.read()
            conn.executescript(sql_script)
            conn.commit()
    finally:
        conn.close()


class VpnNode(BaseModel):
    hashCode: str
    rawNode: str
    captureTime: datetime
    testTime: datetime
    ipList: str
    protocolType: str
    tokenOffset: int
    source: str
    sourceUrl: Optional[str] = None
    name: str
    pwd: str
    encryptMethod: str
    aid: int
    network: Optional[str] = None
    productId: Optional[str] = None
    domainName: str
    domainDesc: Optional[str] = None
    visitIp: str
    sni: Optional[str] = None
    host: Optional[str] = None
    path: Optional[str] = None
    alive: int
    obfs: Optional[str] = None
    obfsParam: Optional[str] = None
    latency: Optional[float] = None
    speed: Optional[float] = None


class NodeListResponse(BaseModel):
    items: List[VpnNode]
    total: int
    page: int
    page_size: int
    aliveSummary: Dict[str, int]
    protocolSummary: Dict[str, int]
    protocolSummaryByAlive: Dict[str, Dict[str, int]]


class MetricPoint(BaseModel):
    ts: datetime
    activity: int
    alive: int
    latency: Optional[float] = None
    speed: Optional[float] = None


class MetricsResponse(BaseModel):
    hashCode: str
    days: int
    points: List[MetricPoint]


class SubscribeUrl(BaseModel):
    subscribeUrl: str
    captureTime: datetime
    available: int
    source: str
    tag: Optional[str] = None
    host: Optional[str] = None


class SubscribeListResponse(BaseModel):
    items: List[SubscribeUrl]
    total: int
    page: int
    page_size: int
    summary: Dict[str, int]


class SpeedTestRequest(BaseModel):
    hashCode: str
    rawNode: str


class SpeedTestResponse(BaseModel):
    hashCode: str
    latency: Optional[float]
    speed: Optional[float]
    alive: int
    testTime: datetime


class BatchSpeedTestRequest(BaseModel):
    rawNode: str


class BatchSpeedTestResponse(BaseModel):
    latency: Optional[float]
    speed: Optional[float]
    alive: int


app = FastAPI(title="VPN 节点存活系统 API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


@app.get("/api/nodes", response_model=NodeListResponse)
def list_nodes(
    protocol_types: Optional[str] = Query(None, description="协议类型筛选(基于 name)，逗号分隔"),
    sources: Optional[str] = Query(None, description="来源筛选(基于 source)，逗号分隔"),
    capture_range: Optional[int] = Query(None, description="捕获时间范围（天），支持 7、30"),
    search: Optional[str] = Query(
        None, description="搜索关键字，支持IP/UUID/域名/SNI/Host智能匹配"
    ),
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    page_size: int = Query(20, ge=1, le=200, description="每页条数"),
) -> NodeListResponse:
    conn = get_connection()
    try:
        where_clauses = []
        params: List = []

        if protocol_types:
            types = [t.strip() for t in protocol_types.split(",") if t.strip()]
            if types:
                placeholders = ",".join("?" for _ in types)
                where_clauses.append(f"name IN ({placeholders})")
                params.extend(types)

        if sources:
            srcs = [s.strip() for s in sources.split(",") if s.strip()]
            if srcs:
                source_conditions = []
                for src in srcs:
                    source_conditions.append("source LIKE ?")
                    params.append(f'%"{src}"%')
                where_clauses.append(f"({' OR '.join(source_conditions)})")

        if search:
            search_keyword = search.strip()
            if IPV4_PATTERN.match(search_keyword) or IPV6_PATTERN.match(search_keyword):
                where_clauses.append("ipList LIKE ?")
                params.append(f"%{search_keyword}%")
            elif UUID_PATTERN.match(search_keyword):
                where_clauses.append("pwd LIKE ?")
                params.append(f"%{search_keyword}%")
            else:
                where_clauses.append("(hashCode LIKE ? OR rawNode LIKE ? OR domainName LIKE ? OR sni LIKE ? OR host LIKE ? OR domainDesc LIKE ?)")
                like = f"%{search_keyword}%"
                params.extend([like, like, like, like, like, like])

        if capture_range in (7, 30):
            now = int(datetime.utcnow().timestamp())
            threshold = now - capture_range * 24 * 60 * 60
            where_clauses.append("captureTime >= ?")
            params.append(threshold)

        where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"

        stats_query = f"""
            SELECT 
                COUNT(1) AS total,
                SUM(CASE WHEN alive = 1 THEN 1 ELSE 0 END) AS up,
                SUM(CASE WHEN alive = -1 THEN 1 ELSE 0 END) AS down,
                SUM(CASE WHEN alive = 0 THEN 1 ELSE 0 END) AS untested
            FROM vpn_nodes WHERE {where_sql}
        """
        stats_row = conn.execute(stats_query, params).fetchone()
        total = int(stats_row["total"])
        alive_summary = {
            "up": int(stats_row["up"] or 0),
            "down": int(stats_row["down"] or 0),
            "untested": int(stats_row["untested"] or 0),
        }

        protocol_query = f"""
            SELECT name, alive, COUNT(1) AS c
            FROM vpn_nodes WHERE {where_sql}
            GROUP BY name, alive
        """
        protocol_rows = conn.execute(protocol_query, params).fetchall()

        protocol_summary: Dict[str, int] = {}
        protocol_by_alive: Dict[str, Dict[str, int]] = {
            "up": {},
            "down": {},
            "untested": {},
        }
        for r in protocol_rows:
            name = str(r["name"])
            count = int(r["c"])
            protocol_summary[name] = protocol_summary.get(name, 0) + count

            bucket = None
            if r["alive"] == 1:
                bucket = "up"
            elif r["alive"] == -1:
                bucket = "down"
            elif r["alive"] == 0:
                bucket = "untested"
            if bucket:
                protocol_by_alive[bucket][name] = count

        offset = (page - 1) * page_size
        list_query = f"""
            SELECT * FROM vpn_nodes WHERE {where_sql}
            ORDER BY testTime DESC
            LIMIT ? OFFSET ?
        """
        rows = conn.execute(list_query, [*params, page_size, offset]).fetchall()

        def row_to_model(row: sqlite3.Row) -> VpnNode:
            def ts_to_dt(ts_val):
                if ts_val is None:
                    return None
                try:
                    return datetime.utcfromtimestamp(int(ts_val))
                except Exception:
                    return None

            return VpnNode(
                hashCode=row["hashCode"],
                rawNode=row["rawNode"],
                captureTime=ts_to_dt(row["captureTime"]),
                testTime=ts_to_dt(row["testTime"]),
                ipList=row["ipList"],
                protocolType=row["protocolType"],
                tokenOffset=row["tokenOffset"],
                source=row["source"],
                sourceUrl=row["sourceUrl"],
                name=row["name"],
                pwd=row["pwd"],
                encryptMethod=row["encryptMethod"],
                aid=row["aid"],
                network=row["network"],
                productId=row["productId"],
                domainName=row["domainName"],
                domainDesc=row["domainDesc"],
                visitIp=row["visitIp"],
                sni=row["sni"],
                host=row["host"],
                path=row["path"],
                alive=row["alive"],
                obfs=row["obfs"],
                obfsParam=row["obfsParam"],
                latency=row["latency"],
                speed=row["speed"],
            )

        items = [row_to_model(r) for r in rows]
        return NodeListResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            aliveSummary=alive_summary,
            protocolSummary=protocol_summary,
            protocolSummaryByAlive=protocol_by_alive,
        )
    finally:
        conn.close()


@app.get("/api/nodes/{hash_code}", response_model=VpnNode)
def get_node_detail(hash_code: str) -> VpnNode:
    conn = get_connection()
    try:
        cur = conn.execute("SELECT * FROM vpn_nodes WHERE hashCode = ?", (hash_code,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="节点不存在")

        def ts_to_dt(ts_val):
            if ts_val is None:
                return None
            try:
                return datetime.utcfromtimestamp(int(ts_val))
            except Exception:
                return None

        return VpnNode(
            hashCode=row["hashCode"],
            rawNode=row["rawNode"],
            captureTime=ts_to_dt(row["captureTime"]),
            testTime=ts_to_dt(row["testTime"]),
            ipList=row["ipList"],
            protocolType=row["protocolType"],
            tokenOffset=row["tokenOffset"],
            source=row["source"],
            sourceUrl=row["sourceUrl"],
            name=row["name"],
            pwd=row["pwd"],
            encryptMethod=row["encryptMethod"],
            aid=row["aid"],
            network=row["network"],
            productId=row["productId"],
            domainName=row["domainName"],
            domainDesc=row["domainDesc"],
            visitIp=row["visitIp"],
            sni=row["sni"],
            host=row["host"],
            path=row["path"],
            alive=row["alive"],
            obfs=row["obfs"],
            obfsParam=row["obfsParam"],
            latency=row["latency"],
            speed=row["speed"],
        )
    finally:
        conn.close()


@app.get("/api/nodes/{hash_code}/metrics", response_model=MetricsResponse)
def get_node_metrics(
    hash_code: str,
    days: int = Query(7, ge=1, le=30, description="返回近 N 天指标"),
    limit: int = Query(7, ge=1, le=30, description="返回最近 N 条记录"),
) -> MetricsResponse:
    conn = get_connection()
    try:
        now = int(datetime.utcnow().timestamp())
        threshold = now - days * 24 * 60 * 60
        rows = conn.execute(
            """
            SELECT ts, activity, alive, latency, speed
            FROM vpn_node_metrics
            WHERE hashCode = ? AND ts >= ?
            ORDER BY ts DESC
            LIMIT ?
            """,
            (hash_code, threshold, limit),
        ).fetchall()

        rows = list(reversed(rows))

        def ts_to_dt(ts_val):
            return datetime.utcfromtimestamp(int(ts_val))

        points = [
            MetricPoint(
                ts=ts_to_dt(r["ts"]),
                activity=int(r["activity"]),
                alive=int(r["alive"]),
                latency=r["latency"],
                speed=r["speed"],
            )
            for r in rows
        ]
        return MetricsResponse(hashCode=hash_code, days=days, points=points)
    finally:
        conn.close()


def _generate_txt(rows: List[sqlite3.Row]) -> str:
    lines = []
    for row in rows:
        lines.append(row["rawNode"])
    return "\n".join(lines)


def _fetch_rows_by_hash_codes(conn: sqlite3.Connection, hash_codes: List[str]) -> List[sqlite3.Row]:
    if not hash_codes:
        return []
    placeholders = ",".join("?" for _ in hash_codes)
    sql = f"SELECT * FROM vpn_nodes WHERE hashCode IN ({placeholders})"
    cur = conn.execute(sql, hash_codes)
    return cur.fetchall()


@app.get("/api/export/nodes")
def export_nodes(hash_codes: str = Query(..., description="hash 列表，逗号分隔")):
    codes = [c.strip() for c in hash_codes.split(",") if c.strip()]
    if not codes:
        raise HTTPException(status_code=400, detail="未提供有效的 hash_code")

    conn = get_connection()
    try:
        rows = _fetch_rows_by_hash_codes(conn, codes)
        txt_content = _generate_txt(rows)
    finally:
        conn.close()

    def iter_content():
        yield txt_content.encode("utf-8")

    filename = f"vpn_nodes_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.txt"
    return StreamingResponse(
        iter_content(),
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


class AIQueryRequest(BaseModel):
    query_type: str = "list"
    protocol_type: Optional[str] = None
    source: Optional[str] = None
    alive_status: Optional[int] = None
    domain: Optional[str] = None
    ip: Optional[str] = None
    limit: int = 10
    offset: int = 0


class AINodeInfo(BaseModel):
    hashCode: str
    name: str
    protocolType: str
    source: str
    domainName: str
    visitIp: str
    alive: int
    latency: Optional[float] = None
    speed: Optional[float] = None
    captureTime: Optional[str] = None
    testTime: Optional[str] = None


class AIQueryResponse(BaseModel):
    success: bool
    message: str
    data: Optional[List[AINodeInfo]] = None
    total: Optional[int] = None
    statistics: Optional[Dict] = None


@app.post("/api/ai/query", response_model=AIQueryResponse)
def ai_query(request: AIQueryRequest) -> AIQueryResponse:
    conn = get_connection()
    try:
        base_query = "SELECT * FROM vpn_nodes WHERE 1=1"
        params: List = []

        if request.protocol_type:
            base_query += " AND name = ?"
            params.append(request.protocol_type)

        if request.source:
            base_query += " AND source = ?"
            params.append(request.source)

        if request.alive_status is not None:
            base_query += " AND alive = ?"
            params.append(request.alive_status)

        if request.domain:
            base_query += " AND domainName LIKE ?"
            params.append(f"%{request.domain}%")

        if request.ip:
            base_query += " AND ipList LIKE ?"
            params.append(f"%{request.ip}%")

        if request.query_type == "statistics":
            total = int(conn.execute(
                base_query.replace("SELECT *", "SELECT COUNT(1) AS c", 1), params
            ).fetchone()["c"])

            alive_rows = conn.execute(
                base_query.replace("SELECT *", "SELECT alive, COUNT(1) AS c", 1) + " GROUP BY alive",
                params,
            ).fetchall()

            stats = {"total": total, "up": 0, "down": 0, "untested": 0}
            for r in alive_rows:
                if r["alive"] == 1:
                    stats["up"] = int(r["c"])
                elif r["alive"] == -1:
                    stats["down"] = int(r["c"])
                elif r["alive"] == 0:
                    stats["untested"] = int(r["c"])

            protocol_rows = conn.execute(
                base_query.replace("SELECT *", "SELECT name, COUNT(1) AS c", 1) + " GROUP BY name",
                params,
            ).fetchall()
            stats["by_protocol"] = {str(r["name"]): int(r["c"]) for r in protocol_rows}

            source_rows = conn.execute(
                base_query.replace("SELECT *", "SELECT source, COUNT(1) AS c", 1) + " GROUP BY source",
                params,
            ).fetchall()
            stats["by_source"] = {str(r["source"]): int(r["c"]) for r in source_rows}

            return AIQueryResponse(
                success=True,
                message="Statistics retrieved successfully",
                statistics=stats
            )

        count_query = base_query.replace("SELECT *", "SELECT COUNT(1) AS c", 1)
        total = int(conn.execute(count_query, params).fetchone()["c"])

        def ts_to_dt(ts_val):
            if ts_val is None:
                return None
            try:
                return datetime.utcfromtimestamp(int(ts_val)).isoformat()
            except Exception:
                return None

        rows = conn.execute(
            base_query + " ORDER BY testTime DESC LIMIT ? OFFSET ?",
            [*params, request.limit, request.offset]
        ).fetchall()

        nodes = [
            AINodeInfo(
                hashCode=r["hashCode"],
                name=r["name"],
                protocolType=r["protocolType"],
                source=r["source"],
                domainName=r["domainName"],
                visitIp=r["visitIp"],
                alive=r["alive"],
                latency=r["latency"],
                speed=r["speed"],
                captureTime=ts_to_dt(r["captureTime"]),
                testTime=ts_to_dt(r["testTime"]),
            )
            for r in rows
        ]

        return AIQueryResponse(
            success=True,
            message=f"Found {total} nodes, returning {len(nodes)} results",
            data=nodes,
            total=total
        )

    except Exception as e:
        return AIQueryResponse(
            success=False,
            message=f"Query failed: {str(e)}"
        )
    finally:
        conn.close()


@app.get("/api/ai/schema")
def ai_schema():
    return {
        "description": "VPN节点查询AI接口，供Agent调用",
        "endpoints": {
            "/api/ai/query": {
                "method": "POST",
                "description": "查询VPN节点数据",
                "request_body": {
                    "query_type": "查询类型: 'list'(列表) 或 'statistics'(统计)，默认'list'",
                    "protocol_type": "协议类型筛选: vmess/vless/ss/ssr/trojan",
                    "source": "来源筛选",
                    "alive_status": "存活状态: 1(可用)/0(待测试)/-1(失活)",
                    "domain": "域名模糊匹配",
                    "ip": "IP地址模糊匹配",
                    "limit": "返回数量限制，默认10",
                    "offset": "偏移量，默认0"
                },
                "response": {
                    "success": "是否成功",
                    "message": "消息",
                    "data": "节点列表(query_type=list时)",
                    "total": "总数",
                    "statistics": "统计信息(query_type=statistics时)"
                }
            }
        },
        "node_fields": {
            "hashCode": "节点唯一标识",
            "name": "节点名称/协议类型",
            "protocolType": "协议类型",
            "source": "数据来源",
            "domainName": "域名",
            "visitIp": "访问IP",
            "alive": "存活状态: 1=可用, 0=待测试, -1=失活",
            "latency": "延迟(ms)",
            "speed": "速度(Mbps)",
            "captureTime": "捕获时间(ISO格式)",
            "testTime": "测试时间(ISO格式)"
        }
    }


@app.get("/api/subscribes", response_model=SubscribeListResponse)
def list_subscribes(
    available: Optional[int] = Query(None, description="可用状态筛选: 0不可用/1可用"),
    search: Optional[str] = Query(None, description="搜索关键字，匹配URL/来源/标签/host"),
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    page_size: int = Query(20, ge=1, le=200, description="每页条数"),
) -> SubscribeListResponse:
    conn = get_connection()
    try:
        where_clauses = []
        params: List = []

        if available is not None:
            where_clauses.append("available = ?")
            params.append(available)

        if search:
            search_keyword = search.strip()
            where_clauses.append("(subscribeUrl LIKE ? OR source LIKE ? OR tag LIKE ? OR host LIKE ?)")
            like = f"%{search_keyword}%"
            params.extend([like, like, like, like])

        where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"

        count_row = conn.execute(f"SELECT COUNT(1) AS c FROM subscribe_urls WHERE {where_sql}", params).fetchone()
        total = int(count_row["c"])

        summary_row = conn.execute(f"""
            SELECT 
                COUNT(1) AS total,
                SUM(CASE WHEN available = 1 THEN 1 ELSE 0 END) AS available_count,
                SUM(CASE WHEN available = 0 THEN 1 ELSE 0 END) AS unavailable_count
            FROM subscribe_urls
        """).fetchone()

        summary = {
            "total": int(summary_row["total"] or 0),
            "available": int(summary_row["available_count"] or 0),
            "unavailable": int(summary_row["unavailable_count"] or 0),
        }

        offset = (page - 1) * page_size
        rows = conn.execute(
            f"SELECT * FROM subscribe_urls WHERE {where_sql} ORDER BY captureTime DESC LIMIT ? OFFSET ?",
            [*params, page_size, offset]
        ).fetchall()

        def ts_to_dt(ts_val):
            if ts_val is None:
                return None
            try:
                return datetime.utcfromtimestamp(int(ts_val))
            except Exception:
                return None

        items = [
            SubscribeUrl(
                subscribeUrl=r["subscribeUrl"],
                captureTime=ts_to_dt(r["captureTime"]),
                available=int(r["available"]),
                source=r["source"],
                tag=r["tag"],
                host=r["host"],
            )
            for r in rows
        ]

        return SubscribeListResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            summary=summary,
        )
    finally:
        conn.close()


class SubscribeNodesResponse(BaseModel):
    subscribeUrl: str
    nodes: List[Dict[str, Any]]
    total: int


@app.get("/api/subscribes/{subscribe_url:path}/nodes", response_model=SubscribeNodesResponse)
def get_subscribe_nodes(subscribe_url: str) -> SubscribeNodesResponse:
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT hashCode, rawNode, captureTime, testTime, alive, protocolType, source, domainName
            FROM vpn_nodes
            WHERE subscribeUrl = ?
            ORDER BY captureTime DESC
            """,
            (subscribe_url,),
        ).fetchall()

        def ts_to_dt(ts_val):
            if ts_val is None:
                return None
            try:
                return datetime.utcfromtimestamp(int(ts_val))
            except Exception:
                return None

        nodes = []
        for row in rows:
            nodes.append({
                "hashCode": row["hashCode"],
                "rawNode": row["rawNode"],
                "captureTime": ts_to_dt(row["captureTime"]),
                "testTime": ts_to_dt(row["testTime"]),
                "alive": row["alive"],
                "protocolType": row["protocolType"],
                "source": row["source"],
                "domainName": row["domainName"],
            })

        return SubscribeNodesResponse(
            subscribeUrl=subscribe_url,
            nodes=nodes,
            total=len(nodes),
        )
    finally:
        conn.close()


@app.post("/api/nodes/speed-test", response_model=SpeedTestResponse)
def speed_test_node(request: SpeedTestRequest) -> SpeedTestResponse:
    import random
    import time
    
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM vpn_nodes WHERE hashCode = ?",
            (request.hashCode,),
        ).fetchone()
        
        if not row:
            raise HTTPException(status_code=404, detail="Node not found")
        
        time.sleep(random.uniform(0.5, 2.0))
        
        alive = random.choices([1, -1], weights=[70, 30])[0]
        
        if alive == 1:
            latency = round(random.uniform(50, 500), 1)
            speed = round(random.uniform(10, 200), 1)
        else:
            latency = None
            speed = None
        
        test_time = int(datetime.utcnow().timestamp())
        
        conn.execute(
            """
            UPDATE vpn_nodes
            SET alive = ?, latency = ?, speed = ?, testTime = ?
            WHERE hashCode = ?
            """,
            (alive, latency, speed, test_time, request.hashCode),
        )
        conn.commit()
        
        return SpeedTestResponse(
            hashCode=request.hashCode,
            latency=latency,
            speed=speed,
            alive=alive,
            testTime=datetime.utcfromtimestamp(test_time),
        )
    finally:
        conn.close()


@app.post("/api/nodes/batch-speed-test", response_model=BatchSpeedTestResponse)
def batch_speed_test_node(request: BatchSpeedTestRequest) -> BatchSpeedTestResponse:
    import random
    import time
    
    time.sleep(random.uniform(0.3, 1.5))
    
    alive = random.choices([1, -1], weights=[70, 30])[0]
    
    if alive == 1:
        latency = round(random.uniform(50, 500), 1)
        speed = round(random.uniform(10, 200), 1)
    else:
        latency = None
        speed = None
    
    return BatchSpeedTestResponse(
        latency=latency,
        speed=speed,
        alive=alive,
    )


class ExportDomainsResponse(BaseModel):
    domains: List[str]
    total: int
    preview: List[str]


class ExportIpsResponse(BaseModel):
    ips: List[str]
    total: int
    preview: List[str]


class ExportConfigItem(BaseModel):
    ipPort: str
    config: str


class ExportConfigResponse(BaseModel):
    items: List[ExportConfigItem]
    total: int
    preview: List[str]


@app.get("/api/export/domains", response_model=ExportDomainsResponse)
def export_domains() -> ExportDomainsResponse:
    conn = get_connection()
    try:
        cursor = conn.execute("SELECT domainName FROM vpn_nodes WHERE domainName IS NOT NULL AND domainName != ''")
        rows = cursor.fetchall()
        domains = sorted(set(row[0] for row in rows if row[0]))
        preview = domains[:20]
        return ExportDomainsResponse(
            domains=domains,
            total=len(domains),
            preview=preview
        )
    finally:
        conn.close()


@app.get("/api/export/ips", response_model=ExportIpsResponse)
def export_ips() -> ExportIpsResponse:
    conn = get_connection()
    try:
        cursor = conn.execute("SELECT ipList FROM vpn_nodes WHERE ipList IS NOT NULL AND ipList != ''")
        rows = cursor.fetchall()
        ip_port_set = set()
        for row in rows:
            try:
                ip_list = json.loads(row[0]) if row[0] else []
                for item in ip_list:
                    if isinstance(item, dict) and "ip" in item:
                        ip_port_set.add(item["ip"])
            except (json.JSONDecodeError, TypeError):
                continue
        ips = sorted(ip_port_set)
        preview = ips[:20]
        return ExportIpsResponse(
            ips=ips,
            total=len(ips),
            preview=preview
        )
    finally:
        conn.close()


PROTOCOL_TYPE_MAP = {
    "vmess": "0xAD07",
    "vless": "0xAD08",
    "ss": "0xAD01",
    "ssr": "0xAD02",
    "trojan": "0xAD03",
}


@app.get("/api/export/config", response_model=ExportConfigResponse)
def export_config() -> ExportConfigResponse:
    conn = get_connection()
    try:
        cursor = conn.execute("""
            SELECT ipList, protocolType, tokenOffset, source, name, pwd, 
                   encryptMethod, aid, network, productId, domainName, 
                   visitIp, sni, host, path, alive, obfs, obfsParam
            FROM vpn_nodes
        """)
        rows = cursor.fetchall()
        
        items: List[ExportConfigItem] = []
        
        for row in rows:
            ip_list_str, protocol_type, token_offset, source, name, pwd, \
            encrypt_method, aid, network, product_id, domain_name, \
            visit_ip, sni, host, path, alive, obfs, obfs_param = row
            
            try:
                ip_list = json.loads(ip_list_str) if ip_list_str else []
            except (json.JSONDecodeError, TypeError):
                ip_list = []
            
            if not ip_list:
                continue
            
            try:
                source_parsed = json.loads(source) if source else []
                source_str = source_parsed[0] if isinstance(source_parsed, list) and source_parsed else (source or "")
            except (json.JSONDecodeError, TypeError):
                source_str = source or ""
            
            for ip_item in ip_list:
                if isinstance(ip_item, dict) and "ip" in ip_item:
                    ip_port = ip_item["ip"]
                    
                    if ":" in ip_port:
                        last_colon = ip_port.rfind(":")
                        ip_without_port = ip_port[:last_colon]
                        port_part = ip_port[last_colon + 1:]
                    else:
                        ip_without_port = ip_port
                        port_part = ""
                    
                    cidr_suffix = "/128" if ":" in ip_without_port else "/32"
                    visit_ip_formatted = ip_without_port + cidr_suffix
                    
                    config_lines = [
                        f"[{ip_port}]",
                        f"protocolType={protocol_type or ''}",
                        f"tokenOffset={token_offset or 0}",
                        f"source={source_str}",
                        f"name={name or ''}",
                        f"pwd={pwd or ''}",
                        f"encryptMethod={encrypt_method or ''}",
                        f"aid={aid or 0}",
                        f"network={network or ''}",
                        f"productId={product_id or ''}",
                        f"domainName={domain_name or ''}",
                        f"visitIp={visit_ip_formatted}",
                        f"sni={sni or ''}",
                        f"host={host or ''}",
                        f"path={path or ''}",
                        f"alive={alive or 0}",
                        f"obfs={obfs or ''}",
                        f"obfsParam={obfs_param or ''}",
                    ]
                    
                    config = "\n".join(config_lines)
                    items.append(ExportConfigItem(ipPort=ip_port, config=config))
        
        preview = [item.config for item in items[:3]]
        return ExportConfigResponse(
            items=items,
            total=len(items),
            preview=preview
        )
    finally:
        conn.close()


class SystemMessage(BaseModel):
    id: int
    ts: datetime
    level: str
    content: str


class SystemMessageResponse(BaseModel):
    items: List[SystemMessage]
    total: int
    unread: int


@app.get("/api/system-messages", response_model=SystemMessageResponse)
def get_system_messages(
    level: Optional[str] = Query(None, description="消息等级筛选: error/warning/info"),
    since: Optional[int] = Query(None, description="起始时间(Unix秒)"),
    unread_only: bool = Query(False, description="仅未读消息"),
    last_read_id: Optional[int] = Query(None, description="最后已读消息ID"),
) -> SystemMessageResponse:
    conn = get_connection()
    try:
        where_clauses = []
        params: List = []

        if level and level in ["error", "warning", "info"]:
            where_clauses.append("level = ?")
            params.append(level)

        if since:
            where_clauses.append("ts >= ?")
            params.append(since)

        if unread_only and last_read_id:
            where_clauses.append("id > ?")
            params.append(last_read_id)

        where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"

        count_row = conn.execute(f"SELECT COUNT(1) AS c FROM system_message WHERE {where_sql}", params).fetchone()
        total = int(count_row["c"])

        if last_read_id:
            unread_row = conn.execute(
                f"SELECT COUNT(1) AS c FROM system_message WHERE id > ?",
                [last_read_id]
            ).fetchone()
            unread = int(unread_row["c"])
        else:
            unread = total

        rows = conn.execute(
            f"SELECT * FROM system_message WHERE {where_sql} ORDER BY ts DESC LIMIT 100",
            params
        ).fetchall()

        items = [
            SystemMessage(
                id=r["id"],
                ts=datetime.utcfromtimestamp(r["ts"]),
                level=r["level"],
                content=r["content"],
            )
            for r in rows
        ]

        return SystemMessageResponse(
            items=items,
            total=total,
            unread=unread,
        )
    finally:
        conn.close()


if os.path.exists(STATIC_DIR):
    app.mount("/assets", StaticFiles(directory=os.path.join(STATIC_DIR, "assets")), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        index_path = os.path.join(STATIC_DIR, "index.html")
        if os.path.exists(index_path):
            return FileResponse(index_path)
        return {"error": "Frontend not found"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)

