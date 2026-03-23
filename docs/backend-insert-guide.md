# 后端数据插入指南

本文档介绍如何向 `vpn_nodes` 和 `vpn_node_metrics` 表插入 VPN 节点数据。

## 数据库连接

```python
import sqlite3

DB_PATH = "/path/to/vpn.db"

def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn
```

---

## 一、vpn_nodes 表（节点信息表）

```sql
CREATE TABLE IF NOT EXISTS vpn_nodes (
    hashCode TEXT PRIMARY KEY NOT NULL,
    rawNode TEXT NOT NULL,
    captureTime INTEGER NOT NULL,
    testTime INTEGER NOT NULL,
    ipList TEXT NOT NULL,
    protocolType TEXT NOT NULL,
    tokenOffset INTEGER DEFAULT 0,
    source TEXT NOT NULL,
    sourceUrl TEXT,
    name TEXT NOT NULL,
    pwd TEXT NOT NULL,
    encryptMethod TEXT NOT NULL,
    aid INTEGER DEFAULT 0,
    network TEXT,
    productId TEXT,
    domainName TEXT NOT NULL,
    domainDesc TEXT,
    visitIp TEXT NOT NULL,
    sni TEXT,
    host TEXT,
    path TEXT,
    alive INTEGER DEFAULT 0,
    obfs TEXT,
    obfsParam TEXT,
    latency REAL,
    speed REAL
);
```

## 字段说明

### 必填字段

| 字段 | 类型 | 说明 | 示例 |
|------|------|------|------|
| hashCode | TEXT | 节点唯一标识，建议使用 MD5/SHA256 | `"a1b2c3d4e5f6..."` |
| rawNode | TEXT | 原始节点配置字符串 | `"vmess://base64..."` |
| captureTime | INTEGER | 捕获时间，Unix 时间戳(秒) | `1700000000` |
| testTime | INTEGER | 测试时间，Unix 时间戳(秒) | `1700000000` |
| ipList | TEXT | IP 地址列表(JSON数组)，含IP和位置 | `[{"ip":"1.2.3.4","location":"中国"}]` |
| protocolType | TEXT | 协议类型编码 | `"vmess"`, `"vless"` |
| source | TEXT | 数据来源(JSON数组) | `["telegram","github"]` |
| name | TEXT | 协议名称(用于筛选) | `"vmess"`, `"trojan"` |
| pwd | TEXT | 密码/UUID | `"uuid-or-password"` |
| encryptMethod | TEXT | 加密方法 | `"aes-128-gcm"` |
| domainName | TEXT | 域名 | `"example.com"` |
| visitIp | TEXT | 访问 IP | `"1.2.3.4"` |

### 可选字段

| 字段 | 类型 | 说明 | 默认值 |
|------|------|------|--------|
| tokenOffset | INTEGER | Token 偏移量 | `0` |
| sourceUrl | TEXT | 数据源 URL(JSON数组) | `NULL` |
| domainDesc | TEXT | 域名描述标签(JSON数组) | `NULL` |
| aid | INTEGER | 额外 ID | `0` |
| network | TEXT | 网络协议 | `NULL` |
| productId | TEXT | 产品 ID | `NULL` |
| sni | TEXT | SNI 设置 | `NULL` |
| host | TEXT | 主机地址 | `NULL` |
| path | TEXT | 路径 | `NULL` |
| alive | INTEGER | 存活状态 | `0` |
| obfs | TEXT | 混淆方式 | `NULL` |
| obfsParam | TEXT | 混淆参数 | `NULL` |
| latency | REAL | 延迟(ms) | `NULL` |
| speed | REAL | 速度(Mbps) | `NULL` |

### alive 字段值说明

| 值 | 含义 |
|----|------|
| `1` | 可用 |
| `0` | 待测试 |
| `-1` | 失活 |

## 插入数据示例

### Python 示例

```python
import sqlite3
import json
import time
import hashlib

def insert_node(node_data: dict):
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT OR REPLACE INTO vpn_nodes (
                hashCode, rawNode, captureTime, testTime, ipList,
                protocolType, source, sourceUrl, name, pwd, encryptMethod,
                domainName, domainDesc, visitIp, alive, latency, speed
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            node_data["hashCode"],
            node_data["rawNode"],
            node_data["captureTime"],
            node_data["testTime"],
            json.dumps(node_data["ipList"], ensure_ascii=False),
            node_data["protocolType"],
            json.dumps(node_data["source"], ensure_ascii=False),
            json.dumps(node_data.get("sourceUrl", []), ensure_ascii=False) if node_data.get("sourceUrl") else None,
            node_data["name"],
            node_data["pwd"],
            node_data["encryptMethod"],
            node_data["domainName"],
            json.dumps(node_data.get("domainDesc", []), ensure_ascii=False) if node_data.get("domainDesc") else None,
            node_data["visitIp"],
            node_data.get("alive", 0),
            node_data.get("latency"),
            node_data.get("speed"),
        ))
        conn.commit()
    finally:
        conn.close()

# 示例数据
node = {
    "hashCode": hashlib.sha256(b"unique-node-id").hexdigest(),
    "rawNode": "vmess://base64encodedstring...",
    "captureTime": int(time.time()),
    "testTime": int(time.time()),
    "ipList": [
        {"ip": "192.179.2.21", "location": "中国"},
        {"ip": "2001:db8::1", "location": "新加坡"}
    ],
    "protocolType": "vmess",
    "source": ["telegram", "github"],
    "sourceUrl": ["https://t.me/channel1", "https://github.com/repo"],
    "name": "vmess",
    "pwd": "b5abc22d-b94f-4ef7-8b2d-7bacc9daede2",
    "encryptMethod": "aes-128-gcm",
    "domainName": "example.com",
    "domainDesc": ["机场", "高速", "稳定"],
    "visitIp": "1.2.3.4",
    "alive": 1,
    "latency": 150.5,
    "speed": 100.0
}

insert_node(node)
```

### 批量插入

```python
def batch_insert_nodes(nodes: list):
    conn = get_connection()
    try:
        cursor = conn.cursor()
        data = [
            (
                n["hashCode"],
                n["rawNode"],
                n["captureTime"],
                n["testTime"],
                json.dumps(n["ipList"]),
                n["protocolType"],
                n["source"],
                n["name"],
                n["pwd"],
                n["encryptMethod"],
                n["domainName"],
                n["visitIp"],
                n.get("alive", 0),
                n.get("latency"),
                n.get("speed"),
            )
            for n in nodes
        ]
        cursor.executemany("""
            INSERT OR REPLACE INTO vpn_nodes (
                hashCode, rawNode, captureTime, testTime, ipList,
                protocolType, source, name, pwd, encryptMethod,
                domainName, visitIp, alive, latency, speed
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, data)
        conn.commit()
    finally:
        conn.close()
```

## 更新节点状态

```python
def update_node_status(hash_code: str, alive: int, latency: float = None, speed: float = None):
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE vpn_nodes 
            SET alive = ?, latency = ?, speed = ?, testTime = ?
            WHERE hashCode = ?
        """, (alive, latency, speed, int(time.time()), hash_code))
        conn.commit()
    finally:
        conn.close()
```

## 注意事项

1. **hashCode 唯一性**: 作为主键，必须保证唯一，建议使用原始节点内容的哈希值
2. **时间戳格式**: 使用 Unix 时间戳(秒)，不是毫秒
3. **ipList 格式**: 必须是 JSON 数组字符串，如 `["1.2.3.4"]`
4. **INSERT OR REPLACE**: 使用此语法实现 upsert，存在则更新，不存在则插入
5. **事务处理**: 批量操作时使用事务提高性能

## 索引优化

数据库已创建以下索引以提高查询性能:

```sql
CREATE INDEX idx_source ON vpn_nodes(source);
CREATE INDEX idx_name ON vpn_nodes(name);
CREATE INDEX idx_domainName ON vpn_nodes(domainName);
CREATE INDEX idx_alive ON vpn_nodes(alive);
CREATE INDEX idx_captureTime ON vpn_nodes(captureTime);
CREATE INDEX idx_testTime ON vpn_nodes(testTime);
```

## 完整示例脚本

```python
#!/usr/bin/env python3
import sqlite3
import json
import time
import hashlib

DB_PATH = "vpn.db"

def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def parse_vmess_node(vmess_url: str) -> dict:
    """解析 vmess:// 链接"""
    import base64
    
    b64_content = vmess_url.replace("vmess://", "")
    decoded = base64.b64decode(b64_content).decode("utf-8")
    config = json.loads(decoded)
    
    return {
        "hashCode": hashlib.sha256(vmess_url.encode()).hexdigest(),
        "rawNode": vmess_url,
        "captureTime": int(time.time()),
        "testTime": int(time.time()),
        "ipList": json.dumps([config.get("add", "")]),
        "protocolType": "vmess",
        "source": "custom",
        "name": "vmess",
        "pwd": config.get("id", ""),
        "encryptMethod": config.get("scy", "auto"),
        "domainName": config.get("add", ""),
        "visitIp": config.get("add", ""),
        "network": config.get("net", "tcp"),
        "host": config.get("host", ""),
        "path": config.get("path", ""),
        "alive": 0,
    }

if __name__ == "__main__":
    vmess_url = "vmess://eyJhZGQiOiIxMjcuMC4wLjEiLCJhaWQiOiIwIiwiaG9zdCI6IiIsImlkIjoiYjVhYmMyMmQtYjk0Zi00ZWY3LThiMmQtN2JhY2M5ZGFlZGUyIiwibmV0IjoidGNwIiwicGF0aCI6IiIsInBvcnQiOiI0NDMiLCJzY3kiOiJhdXRvIiwic25pIjoiIiwidGxzIjoiIiwidiI6IjIiLCJ0eXBlIjoibm9uZSJ9"
    
    node = parse_vmess_node(vmess_url)
    
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT OR REPLACE INTO vpn_nodes (
            hashCode, rawNode, captureTime, testTime, ipList,
            protocolType, source, name, pwd, encryptMethod,
            domainName, visitIp, network, host, path, alive
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        node["hashCode"], node["rawNode"], node["captureTime"], node["testTime"],
        node["ipList"], node["protocolType"], node["source"], node["name"],
        node["pwd"], node["encryptMethod"], node["domainName"], node["visitIp"],
        node["network"], node["host"], node["path"], node["alive"]
    ))
    conn.commit()
    conn.close()
    
    print(f"节点已插入: {node['hashCode'][:16]}...")
```

---

## 二、vpn_node_metrics 表（节点时序指标表）

用于存储节点的历史指标数据，支持绘制近7天的活跃度/延迟/速度曲线。

### 表结构

```sql
CREATE TABLE IF NOT EXISTS vpn_node_metrics (
    hashCode TEXT NOT NULL,              -- 关联 vpn_nodes.hashCode
    ts INTEGER NOT NULL,                 -- 指标采样时间(Unix 秒)
    alive INTEGER NOT NULL,              -- 1可用/0待测试/-1失活（采样时刻）
    activity INTEGER NOT NULL DEFAULT 0, -- 活跃度(0/1)：当天是否活跃
    latency REAL,                        -- 时延(ms)
    speed REAL,                          -- 速度(Mbps)
    PRIMARY KEY (hashCode, ts)
);
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| hashCode | TEXT | 是 | 关联 vpn_nodes 表的主键 |
| ts | INTEGER | 是 | 采样时间，Unix 时间戳(秒) |
| alive | INTEGER | 是 | 采样时刻的存活状态: 1=可用, 0=待测试, -1=失活 |
| activity | INTEGER | 是 | 活跃度: 1=当天活跃, 0=不活跃 |
| latency | REAL | 否 | 延迟(ms) |
| speed | REAL | 否 | 速度(Mbps) |

### alive 字段值说明

| 值 | 含义 |
|----|------|
| `1` | 可用 |
| `0` | 待测试 |
| `-1` | 失活 |

### 插入指标数据

#### 单条插入

```python
import time

def insert_metric(hash_code: str, alive: int, latency: float = None, speed: float = None, activity: int = 0):
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT OR REPLACE INTO vpn_node_metrics (
                hashCode, ts, alive, activity, latency, speed
            ) VALUES (?, ?, ?, ?, ?, ?)
        """, (
            hash_code,
            int(time.time()),
            alive,
            activity,
            latency,
            speed,
        ))
        conn.commit()
    finally:
        conn.close()

# 示例：记录节点测试结果
insert_metric(
    hash_code="a1b2c3d4e5f6...",
    alive=1,
    latency=150.5,
    speed=100.0,
    activity=1
)
```

#### 批量插入

```python
def batch_insert_metrics(metrics: list):
    """
    批量插入指标数据
    
    Args:
        metrics: 指标列表，每项包含 hashCode, ts, alive, activity, latency, speed
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        data = [
            (
                m["hashCode"],
                m["ts"],
                m["alive"],
                m.get("activity", 0),
                m.get("latency"),
                m.get("speed"),
            )
            for m in metrics
        ]
        cursor.executemany("""
            INSERT OR REPLACE INTO vpn_node_metrics (
                hashCode, ts, alive, activity, latency, speed
            ) VALUES (?, ?, ?, ?, ?, ?)
        """, data)
        conn.commit()
    finally:
        conn.close()

# 示例：批量插入多个节点的测试结果
metrics = [
    {"hashCode": "hash1", "ts": 1700000000, "alive": 1, "latency": 100, "speed": 50, "activity": 1},
    {"hashCode": "hash2", "ts": 1700000000, "alive": -1, "latency": None, "speed": None, "activity": 0},
    {"hashCode": "hash3", "ts": 1700000000, "alive": 1, "latency": 200, "speed": 80, "activity": 1},
]
batch_insert_metrics(metrics)
```

### 定时采样示例

推荐每小时或每天定时采样，记录节点状态变化：

```python
import time
from datetime import datetime

def sample_all_nodes():
    """
    对所有节点进行采样，记录当前状态到 metrics 表
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        
        # 获取所有节点当前状态
        cursor.execute("SELECT hashCode, alive, latency, speed FROM vpn_nodes")
        nodes = cursor.fetchall()
        
        ts = int(time.time())
        today_active = datetime.utcnow().hour < 24  # 当天是否已活跃
        
        metrics = [
            {
                "hashCode": node["hashCode"],
                "ts": ts,
                "alive": node["alive"],
                "activity": 1 if node["alive"] == 1 else 0,
                "latency": node["latency"],
                "speed": node["speed"],
            }
            for node in nodes
        ]
        
        # 批量插入
        cursor.executemany("""
            INSERT OR REPLACE INTO vpn_node_metrics (
                hashCode, ts, alive, activity, latency, speed
            ) VALUES (?, ?, ?, ?, ?, ?)
        """, [
            (m["hashCode"], m["ts"], m["alive"], m["activity"], m["latency"], m["speed"])
            for m in metrics
        ])
        conn.commit()
        
        print(f"已采样 {len(metrics)} 个节点的指标数据")
        
    finally:
        conn.close()

if __name__ == "__main__":
    sample_all_nodes()
```

### 查询历史指标

```python
def get_node_metrics(hash_code: str, hours: int = 168):
    """
    获取节点近 N 小时的指标数据
    
    Args:
        hash_code: 节点哈希值
        hours: 查询时间范围(小时)，默认168小时(7天)
    
    Returns:
        指标数据列表
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        since_ts = int(time.time()) - hours * 3600
        cursor.execute("""
            SELECT ts, alive, activity, latency, speed
            FROM vpn_node_metrics
            WHERE hashCode = ? AND ts >= ?
            ORDER BY ts ASC
        """, (hash_code, since_ts))
        
        return [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()

# 示例：获取近7天数据
metrics = get_node_metrics("a1b2c3d4e5f6...", hours=168)
for m in metrics:
    print(f"{m['ts']}: alive={m['alive']}, latency={m['latency']}ms")
```

### 统计活跃度

```python
def get_activity_stats(hours: int = 168):
    """
    统计近 N 小时的节点活跃度
    
    Returns:
        按时间分组的活跃节点数量
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        since_ts = int(time.time()) - hours * 3600
        cursor.execute("""
            SELECT ts, COUNT(*) as active_count
            FROM vpn_node_metrics
            WHERE ts >= ? AND alive = 1
            GROUP BY ts
            ORDER BY ts ASC
        """, (since_ts,))
        
        return [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()
```

### 注意事项

1. **联合主键**: `(hashCode, ts)` 组成联合主键，同一节点同一时间只能有一条记录
2. **时间戳精度**: 使用 Unix 时间戳(秒)，建议采样间隔至少 1 小时
3. **数据关联**: 插入前确保 `hashCode` 在 `vpn_nodes` 表中存在
4. **清理策略**: 建议定期清理超过 30 天的历史指标数据

### 清理历史数据

```python
def cleanup_old_metrics(days: int = 30):
    """
    清理 N 天前的历史指标数据
    
    Args:
        days: 保留天数，默认30天
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cutoff_ts = int(time.time()) - days * 24 * 3600
        cursor.execute("DELETE FROM vpn_node_metrics WHERE ts < ?", (cutoff_ts,))
        deleted = cursor.rowcount
        conn.commit()
        print(f"已清理 {deleted} 条历史指标数据")
    finally:
        conn.close()
```

---

## 三、完整工作流示例

### 节点测试 + 指标记录

```python
#!/usr/bin/env python3
"""
节点测试脚本示例
1. 从数据库读取待测试节点
2. 执行连通性测试
3. 更新节点状态
4. 记录测试指标
"""
import sqlite3
import time
import json

DB_PATH = "vpn.db"

def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def test_node_connectivity(node: dict) -> dict:
    """
    模拟节点连通性测试
    实际项目中替换为真实的测试逻辑
    """
    import random
    
    # 模拟测试结果
    is_alive = random.random() > 0.3  # 70% 可用率
    latency = random.uniform(50, 500) if is_alive else None
    speed = random.uniform(10, 200) if is_alive else None
    
    return {
        "alive": 1 if is_alive else -1,
        "latency": round(latency, 1) if latency else None,
        "speed": round(speed, 1) if speed else None,
    }

def run_node_test():
    conn = get_connection()
    try:
        cursor = conn.cursor()
        
        # 获取所有节点
        cursor.execute("SELECT hashCode, domainName, visitIp FROM vpn_nodes")
        nodes = cursor.fetchall()
        
        ts = int(time.time())
        metrics = []
        
        for node in nodes:
            # 执行测试
            result = test_node_connectivity(dict(node))
            
            # 更新节点状态
            cursor.execute("""
                UPDATE vpn_nodes 
                SET alive = ?, latency = ?, speed = ?, testTime = ?
                WHERE hashCode = ?
            """, (
                result["alive"],
                result["latency"],
                result["speed"],
                ts,
                node["hashCode"]
            ))
            
            # 准备指标数据
            metrics.append({
                "hashCode": node["hashCode"],
                "ts": ts,
                "alive": result["alive"],
                "activity": 1 if result["alive"] == 1 else 0,
                "latency": result["latency"],
                "speed": result["speed"],
            })
        
        # 批量插入指标
        cursor.executemany("""
            INSERT OR REPLACE INTO vpn_node_metrics (
                hashCode, ts, alive, activity, latency, speed
            ) VALUES (?, ?, ?, ?, ?, ?)
        """, [
            (m["hashCode"], m["ts"], m["alive"], m["activity"], m["latency"], m["speed"])
            for m in metrics
        ])
        
        conn.commit()
        print(f"测试完成: {len(nodes)} 个节点, {sum(1 for m in metrics if m['alive'] == 1)} 个可用")
        
    finally:
        conn.close()

if __name__ == "__main__":
    run_node_test()
```

---

## 四、性能优化建议

### 百万级数据优化

当数据量达到百万级别时，建议采取以下优化措施：

### 1. 批量操作

使用事务和批量插入提高性能：

```python
def batch_insert_with_transaction(nodes: list):
    conn = get_connection()
    try:
        cursor = conn.cursor()
        conn.execute("BEGIN TRANSACTION")
        
        for node in nodes:
            cursor.execute(...)
        
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
```

### 2. 分批处理

大数据量时分批处理，避免内存溢出：

```python
def process_large_dataset(batch_size=1000):
    conn = get_connection()
    try:
        cursor = conn.cursor()
        offset = 0
        
        while True:
            cursor.execute(
                "SELECT * FROM vpn_nodes LIMIT ? OFFSET ?",
                (batch_size, offset)
            )
            batch = cursor.fetchall()
            if not batch:
                break
            
            # 处理当前批次
            process_batch(batch)
            offset += batch_size
    finally:
        conn.close()
```

### 3. 定期清理历史数据

建议定期清理 `vpn_node_metrics` 表中超过30天的数据：

```python
def cleanup_old_metrics(days: int = 30):
    """
    清理 N 天前的历史指标数据
    建议每天定时执行
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cutoff_ts = int(time.time()) - days * 24 * 3600
        
        # 先统计要删除的数量
        cursor.execute(
            "SELECT COUNT(1) AS c FROM vpn_node_metrics WHERE ts < ?",
            (cutoff_ts,)
        )
        count = cursor.fetchone()["c"]
        
        # 执行删除
        cursor.execute("DELETE FROM vpn_node_metrics WHERE ts < ?", (cutoff_ts,))
        conn.commit()
        
        # 执行 VACUUM 回收空间（可选，大数据量时慎用）
        # cursor.execute("VACUUM")
        
        print(f"已清理 {count} 条历史指标数据")
        return count
    finally:
        conn.close()
```

### 4. 数据库维护

定期执行数据库维护操作：

```python
def optimize_database():
    """
    数据库优化维护
    建议每周执行一次
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        
        # 分析表统计信息
        cursor.execute("ANALYZE")
        
        # 重建索引（可选）
        # cursor.execute("REINDEX")
        
        conn.commit()
        print("数据库优化完成")
    finally:
        conn.close()
```

### 5. 索引使用建议

确保查询条件使用已有索引：

```python
# 好的查询 - 使用索引
cursor.execute(
    "SELECT * FROM vpn_nodes WHERE name = ? AND alive = ? ORDER BY testTime DESC LIMIT 100",
    ("vmess", 1)
)

# 避免 - LIKE 前缀模糊查询无法使用索引
cursor.execute(
    "SELECT * FROM vpn_nodes WHERE domainName LIKE ?",
    ("%example%",)  # 全表扫描
)

# 优化方案 - 使用全文搜索或额外字段
```

### 6. 连接池

对于高并发场景，考虑使用连接池：

```python
from contextlib import contextmanager

@contextmanager
def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()

# 使用方式
with get_db_connection() as conn:
    cursor = conn.cursor()
    cursor.execute(...)
```

---

## 五、subscribe_urls 表（订阅链接表）

### 表结构

```sql
CREATE TABLE IF NOT EXISTS subscribe_urls (
    subscribeUrl TEXT PRIMARY KEY NOT NULL,
    captureTime INTEGER NOT NULL,
    available INTEGER DEFAULT 1,
    source TEXT NOT NULL,
    tag TEXT,
    host TEXT
);
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| subscribeUrl | TEXT | 是 | 主键，订阅链接URL |
| captureTime | INTEGER | 是 | 捕获时间(Unix秒) |
| available | INTEGER | 否 | 可用状态：1=可用，0=不可用，默认1 |
| source | TEXT | 是 | 数据来源(JSON数组)，如 `["github","telegram"]` |
| tag | TEXT | 否 | 标签(JSON数组)，如 `["机场","AI"]` |
| host | TEXT | 否 | 主机地址 |

### 插入订阅链接

```python
import json
import time

def insert_subscribe_url(url: str, source: list, tag: list = None, host: str = None):
    """
    插入订阅链接
    
    Args:
        url: 订阅链接URL
        source: 来源列表，如 ["github", "telegram"]
        tag: 标签列表，如 ["机场", "AI"]
        host: 主机地址
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT OR REPLACE INTO subscribe_urls (
                subscribeUrl, captureTime, available, source, tag, host
            ) VALUES (?, ?, ?, ?, ?, ?)
        """, (
            url,
            int(time.time()),
            1,  # 默认可用
            json.dumps(source, ensure_ascii=False),
            json.dumps(tag, ensure_ascii=False) if tag else None,
            host
        ))
        conn.commit()
    finally:
        conn.close()

# 示例
insert_subscribe_url(
    url="https://example.com/subscribe/abc123",
    source=["github", "telegram"],
    tag=["机场", "免费"],
    host="example.com"
)
```

### 更新订阅状态

```python
def update_subscribe_status(url: str, available: int):
    """更新订阅链接可用状态"""
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE subscribe_urls SET available = ? WHERE subscribeUrl = ?
        """, (available, url))
        conn.commit()
    finally:
        conn.close()
```

---

## 六、system_message 表（系统消息表）

### 表结构

```sql
CREATE TABLE IF NOT EXISTS system_message (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    level TEXT NOT NULL,
    content TEXT NOT NULL
);
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | INTEGER | 是 | 主键，自增 |
| ts | INTEGER | 是 | 消息时间(Unix秒) |
| level | TEXT | 是 | 消息等级：error/warning/info |
| content | TEXT | 是 | 消息内容 |

### level 字段值说明

| 值 | 含义 | 使用场景 |
|----|------|----------|
| `error` | 错误 | 系统错误、连接失败、认证失败等 |
| `warning` | 警告 | 性能警告、资源不足、即将过期等 |
| `info` | 信息 | 正常操作通知、任务完成等 |

### 插入系统消息

```python
import time

def add_system_message(level: str, content: str):
    """
    添加系统消息
    
    Args:
        level: 消息等级 (error/warning/info)
        content: 消息内容
    """
    if level not in ("error", "warning", "info"):
        raise ValueError("level must be error, warning or info")
    
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO system_message (ts, level, content)
            VALUES (?, ?, ?)
        """, (int(time.time()), level, content))
        conn.commit()
        return cursor.lastrowid
    finally:
        conn.close()

# 示例
add_system_message("error", "节点连接超时: 192.168.1.100:8080")
add_system_message("warning", "节点延迟过高: 超过500ms")
add_system_message("info", "定时测速任务已完成")
```

### 查询系统消息

```python
def get_system_messages(level: str = None, since: int = None, limit: int = 100):
    """
    查询系统消息
    
    Args:
        level: 按等级筛选，None表示全部
        since: 起始时间(Unix秒)，None表示不限制
        limit: 返回数量限制
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        
        sql = "SELECT * FROM system_message"
        params = []
        conditions = []
        
        if level:
            conditions.append("level = ?")
            params.append(level)
        if since:
            conditions.append("ts >= ?")
            params.append(since)
        
        if conditions:
            sql += " WHERE " + " AND ".join(conditions)
        
        sql += " ORDER BY ts DESC LIMIT ?"
        params.append(limit)
        
        cursor.execute(sql, params)
        return [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()

# 示例：获取最近1小时的错误消息
recent_errors = get_system_messages(
    level="error",
    since=int(time.time()) - 3600
)
```

### 清理历史消息

```python
def cleanup_old_messages(days: int = 7):
    """
    清理 N 天前的历史消息
    
    Args:
        days: 保留天数，默认7天
    """
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cutoff_ts = int(time.time()) - days * 24 * 3600
        cursor.execute("DELETE FROM system_message WHERE ts < ?", (cutoff_ts,))
        deleted = cursor.rowcount
        conn.commit()
        print(f"已清理 {deleted} 条历史消息")
        return deleted
    finally:
        conn.close()
```
