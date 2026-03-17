import json
import os
import random
import uuid
from datetime import datetime

from .main import get_connection, init_db

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONF_PATH = os.path.join(BASE_DIR, "conf")

PROTOCOLS = ["vmess", "vless", "ss", "ssr", "trojan"]
SOURCES = [
    "telegram",
    "github",
    "airport",
    "shareweb",
    "v2board",
    "sspanel",
    "shadowrocket",
    "customer",
    "other",
]


def parse_conf(path: str) -> dict:
    data: dict[str, str] = {}
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if "=" not in line:
                continue
            k, v = line.split("=", 1)
            data[k.strip()] = v.strip()
    return data


def rand_domain() -> str:
    tlds = ["top", "com", "net", "xyz", "site", "vip"]
    a = random.choice(["sg", "hk", "jp", "us", "de", "fr", "nl"])
    b = random.choice(["edge", "cdn", "node", "fast", "gold", "lux"])
    return f"{a}{random.randint(1,9)}.{b}{random.randint(1,99)}.{random.choice(tlds)}"


def rand_ipv4() -> str:
    return ".".join(str(random.randint(1, 254)) for _ in range(4))


def rand_ipv6() -> str:
    parts = [format(random.randint(0, 65535), "x") for _ in range(8)]
    return ":".join(parts)


def rand_ip_list_json(port: int) -> str:
    # 1~3 个 IP（混合 v4/v6），按 conf 说明用 JSON 数组格式存储
    ips = []
    for _ in range(random.randint(1, 3)):
        if random.random() < 0.55:
            ips.append(f"{rand_ipv4()}:{port}")
        else:
            ips.append(f"{rand_ipv6()}:{port}")
    return json.dumps(ips, ensure_ascii=False)


def build_raw_node(protocol: str, domain: str, port: int, tag: str) -> str:
    if protocol == "vmess":
        return f"vmess://{uuid.uuid4().hex}@{domain}:{port}#{tag}"
    if protocol == "vless":
        return f"vless://{uuid.uuid4()}@{domain}:{port}?encryption=none#{tag}"
    if protocol == "ss":
        return f"ss://{uuid.uuid4().hex}@{domain}:{port}#{tag}"
    if protocol == "ssr":
        return f"ssr://{uuid.uuid4().hex}@{domain}:{port}#{tag}"
    if protocol == "trojan":
        return f"trojan://{uuid.uuid4()}@{domain}:{port}#{tag}"
    return f"{protocol}://{uuid.uuid4()}@{domain}:{port}#{tag}"


def seed(count: int = 120) -> None:
    init_db()
    base = parse_conf(CONF_PATH) if os.path.exists(CONF_PATH) else {}

    now = int(datetime.utcnow().timestamp())

    rows = []
    for i in range(count):
        protocol = random.choice(PROTOCOLS)
        source = random.choice(SOURCES)

        # 时间随机分布：捕获时间在近 30 天内，测试时间在捕获后到现在之间
        capture_offset_days = random.randint(0, 29)
        capture_time = now - capture_offset_days * 24 * 60 * 60
        test_time = capture_time + random.randint(0, 3) * 24 * 60 * 60
        test_time = min(test_time, now)

        port = random.randint(10000, 60000)
        domain = rand_domain()
        tag = source
        raw_node = build_raw_node(protocol, domain, port, tag)

        # alive: 1 可用, 0 待测试, -1 失活
        r_alive = random.random()
        if r_alive < 0.58:
            alive = 1
        elif r_alive < 0.82:
            alive = 0
        else:
            alive = -1

        if alive == 1:
            latency = round(random.uniform(35, 420), 1)
            speed = round(random.uniform(5, 220), 2)
        elif alive == -1:
            latency = round(random.uniform(300, 1200), 1)
            speed = round(random.uniform(0.1, 8), 2)
        else:
            latency = None
            speed = None

        # conf 字段映射（缺的字段按合理默认生成）
        rows.append(
            {
                "hashCode": uuid.uuid4().hex,
                "rawNode": raw_node,
                "captureTime": capture_time,
                "testTime": test_time,
                "ipList": rand_ip_list_json(port),
                "protocolType": base.get("protocolType", protocol),
                "tokenOffset": int(base.get("tokenOffset", "0") or 0),
                "source": source,
                "sourceUrl": base.get("sourceUrl", f"https://example.com/{source}/{i+1}"),
                "name": protocol,  # 用于协议筛选：vmess/vless/ss/ssr/trojan
                "pwd": base.get("pwd", str(uuid.uuid4())),
                "encryptMethod": base.get("encryptMethod", random.choice(["auto", "aes-128-gcm", "chacha20-poly1305"])),
                "aid": int(base.get("aid", "0") or 0),
                "network": base.get("network", random.choice(["tcp", "ws", "grpc", "tls"])),
                "productId": base.get("productId", str(random.randint(100000, 999999))),
                "domainName": domain,
                "visitIp": f"{rand_ipv6()}/128" if random.random() < 0.5 else f"{rand_ipv4()}/32",
                "sni": base.get("sni", domain),
                "host": base.get("host", domain),
                "path": base.get("path", f"/{protocol}-{random.randint(1,9)}"),
                "alive": alive,
                "obfs": base.get("obfs", random.choice(["http", "tls", "none"])),
                "obfsParam": base.get("obfsParam", random.choice(["/qwen", "/api", "/cdn", ""])),
                "latency": latency,
                "speed": speed,
            }
        )

    conn = get_connection()
    try:
        conn.execute("DELETE FROM vpn_nodes")
        conn.execute("DELETE FROM vpn_node_metrics")

        cols = [
            "hashCode",
            "rawNode",
            "captureTime",
            "testTime",
            "ipList",
            "protocolType",
            "tokenOffset",
            "source",
            "sourceUrl",
            "name",
            "pwd",
            "encryptMethod",
            "aid",
            "network",
            "productId",
            "domainName",
            "visitIp",
            "sni",
            "host",
            "path",
            "alive",
            "obfs",
            "obfsParam",
            "latency",
            "speed",
        ]
        placeholders = ",".join("?" for _ in cols)
        sql = f"INSERT INTO vpn_nodes ({','.join(cols)}) VALUES ({placeholders})"

        for r in rows:
            conn.execute(sql, [r.get(c) for c in cols])

        # 生成每个节点近 30 天时序指标（前端默认展示近 7 天）
        metric_sql = """
        INSERT INTO vpn_node_metrics (hashCode, ts, alive, activity, latency, speed)
        VALUES (?, ?, ?, ?, ?, ?)
        """
        for r in rows:
            base_alive = int(r["alive"])
            # 以当天 00:00:00 作为采样点
            for d in range(0, 30):
                ts = now - d * 24 * 60 * 60
                # 活跃度：可用更容易活跃；待测试偶尔活跃；失活很少
                p = 0.72 if base_alive == 1 else (0.32 if base_alive == 0 else 0.12)
                activity = 1 if random.random() < p else 0

                # 指标：若不活跃，则 latency/speed 为空（模拟没有测试数据）
                if activity == 0:
                    latency_v = None
                    speed_v = None
                    alive_v = base_alive
                else:
                    # 活跃时，alive 可能会短暂波动
                    if base_alive == 1 and random.random() < 0.08:
                        alive_v = 0
                    elif base_alive == 0 and random.random() < 0.08:
                        alive_v = 1
                    else:
                        alive_v = base_alive

                    if alive_v == 1:
                        latency_v = round(random.uniform(35, 420), 1)
                        speed_v = round(random.uniform(5, 220), 2)
                    elif alive_v == -1:
                        latency_v = round(random.uniform(300, 1200), 1)
                        speed_v = round(random.uniform(0.1, 8), 2)
                    else:
                        latency_v = round(random.uniform(80, 900), 1)
                        speed_v = round(random.uniform(0.2, 40), 2)

                conn.execute(
                    metric_sql,
                    (r["hashCode"], ts, int(alive_v), int(activity), latency_v, speed_v),
                )

        conn.commit()
        print(f"Inserted {len(rows)} rows into vpn_nodes and metrics.")
    finally:
        conn.close()


if __name__ == "__main__":
    seed()

