#!/usr/bin/env python3
"""
生成随机测试数据脚本
清空 vpn_nodes 表并插入符合新字段格式的随机数据
"""
import sqlite3
import json
import random
import hashlib
import time
import os
from datetime import datetime, timedelta

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
DB_PATH = os.path.join(PROJECT_DIR, "vpn.db")
INIT_SQL_PATH = os.path.join(PROJECT_DIR, "init.sql")

PROTOCOLS = ["vmess", "vless", "ss", "ssr", "trojan"]
PROTOCOL_TYPE_MAP = {
    "vmess": "0xAD07",
    "vless": "0xAD08",
    "ss": "0xAD01",
    "ssr": "0xAD02",
    "trojan": "0xAD03",
}
SOURCES = ["telegram", "github", "airport", "shareweb", "v2board", "sspanel", "shadowrocket", "customer", "other"]
LOCATIONS = ["中国", "美国", "日本", "新加坡", "香港", "韩国", "德国", "英国", "法国", "俄罗斯", "加拿大", "澳大利亚"]
DOMAIN_TAGS = ["机场", "免费", "付费", "高速", "稳定", "IEPL", "BGP", "中转", "直连", "专线"]
ENCRYPT_METHODS = ["aes-128-gcm", "aes-256-gcm", "chacha20-poly1305", "auto", "none"]
NETWORKS = ["tcp", "ws", "grpc", "http", "h2"]


def init_db():
    """初始化数据库表结构"""
    if not os.path.exists(INIT_SQL_PATH):
        raise RuntimeError(f"init.sql not found at {INIT_SQL_PATH}")
    
    conn = sqlite3.connect(DB_PATH)
    try:
        with open(INIT_SQL_PATH, "r", encoding="utf-8") as f:
            sql_script = f.read()
        conn.executescript(sql_script)
        conn.commit()
    finally:
        conn.close()


def random_ipv4():
    return f"{random.randint(1, 255)}.{random.randint(0, 255)}.{random.randint(0, 255)}.{random.randint(1, 254)}"


def random_ipv6():
    parts = [format(random.randint(0, 65535), 'x') for _ in range(8)]
    return ":".join(parts)


def random_uuid():
    return f"{random.randint(0, 0xffffffff):08x}-{random.randint(0, 0xffff):04x}-{random.randint(0, 0xffff):04x}-{random.randint(0, 0xffff):04x}-{random.randint(0, 0xffffffffffff):012x}"


def random_domain():
    prefixes = ["node", "server", "cdn", "proxy", "api", "gw", "vpn", "cloud", "data"]
    suffixes = ["com", "net", "org", "io", "xyz", "top", "cc", "co"]
    names = ["example", "test", "demo", "sample", "my", "fast", "super", "ultra"]
    return f"{random.choice(prefixes)}{random.randint(1, 999)}.{random.choice(names)}.{random.choice(suffixes)}"


def generate_ip_list(port):
    """生成 IP 列表，包含 IP:PORT 和位置信息"""
    count = random.randint(1, 3)
    ip_list = []
    for _ in range(count):
        if random.random() > 0.3:
            ip = random_ipv4()
        else:
            ip = random_ipv6()
        location = random.choice(LOCATIONS)
        ip_list.append({"ip": f"{ip}:{port}", "location": location})
    return json.dumps(ip_list, ensure_ascii=False)


def generate_source():
    """生成来源列表"""
    count = random.randint(1, 3)
    sources = random.sample(SOURCES, min(count, len(SOURCES)))
    return json.dumps(sources, ensure_ascii=False)


def generate_source_url():
    """生成来源 URL 列表"""
    count = random.randint(1, 2)
    urls = []
    for _ in range(count):
        domain = random_domain()
        urls.append(f"https://{domain}/subscribe/{random_uuid()}")
    return json.dumps(urls, ensure_ascii=False)


def generate_domain_desc():
    """生成域名描述标签"""
    count = random.randint(1, 3)
    tags = random.sample(DOMAIN_TAGS, min(count, len(DOMAIN_TAGS)))
    return json.dumps(tags, ensure_ascii=False)


def generate_raw_node(protocol, domain, port, uuid):
    """生成原始节点字符串"""
    if protocol == "vmess":
        config = {
            "v": "2",
            "ps": f"node-{random.randint(1000, 9999)}",
            "add": domain,
            "port": str(port),
            "id": uuid,
            "aid": "0",
            "net": random.choice(NETWORKS),
            "type": "none",
            "host": domain,
            "path": "/",
            "tls": "tls" if random.random() > 0.5 else ""
        }
        import base64
        b64 = base64.b64encode(json.dumps(config).encode()).decode()
        return f"vmess://{b64}"
    elif protocol == "vless":
        return f"vless://{uuid}@{domain}:{port}?type={random.choice(NETWORKS)}&security=tls#{random.randint(1000, 9999)}"
    elif protocol == "ss":
        method = random.choice(ENCRYPT_METHODS)
        password = random_uuid()[:16]
        return f"ss://{method}:{password}@{domain}:{port}#{random.randint(1000, 9999)}"
    elif protocol == "ssr":
        return f"ssr://{domain}:{port}:origin:{random.choice(ENCRYPT_METHODS)}:plain:{random_uuid()[:16]}/?group=test#{random.randint(1000, 9999)}"
    elif protocol == "trojan":
        return f"trojan://{uuid}@{domain}:{port}?security=tls#{random.randint(1000, 9999)}"
    return f"{protocol}://{domain}:{port}"


def generate_nodes(count=100):
    """生成指定数量的节点数据"""
    nodes = []
    now = int(time.time())
    
    for i in range(count):
        protocol = random.choice(PROTOCOLS)
        domain = random_domain()
        port = random.randint(1000, 65535)
        uuid = random_uuid()
        
        raw_node = generate_raw_node(protocol, domain, port, uuid)
        hash_code = hashlib.sha256(raw_node.encode()).hexdigest()
        
        capture_time = now - random.randint(0, 30) * 24 * 3600
        test_time = capture_time + random.randint(0, 7) * 24 * 3600
        
        alive = random.choices([1, 0, -1], weights=[60, 20, 20])[0]
        latency = round(random.uniform(50, 500), 1) if alive == 1 else None
        speed = round(random.uniform(10, 200), 1) if alive == 1 else None
        
        subscribe_url = f"https://{random.choice(['node', 'cdn', 'proxy', 'api'])}{random.randint(1, 999)}.{random.choice(['com', 'net', 'org', 'io'])}/subscribe/{random_uuid()}"
        
        node = {
            "hashCode": hash_code,
            "rawNode": raw_node,
            "captureTime": capture_time,
            "testTime": test_time,
            "ipList": generate_ip_list(port),
            "protocolType": PROTOCOL_TYPE_MAP.get(protocol, "0xAD00"),
            "tokenOffset": 0,
            "source": generate_source(),
            "sourceUrl": generate_source_url(),
            "subscribeUrl": subscribe_url,
            "name": protocol,
            "pwd": uuid,
            "encryptMethod": random.choice(ENCRYPT_METHODS),
            "aid": 0,
            "network": random.choice(NETWORKS),
            "productId": None,
            "domainName": domain,
            "domainDesc": generate_domain_desc(),
            "visitIp": random_ipv4(),
            "sni": domain if random.random() > 0.3 else None,
            "host": domain if random.random() > 0.5 else None,
            "path": "/" if random.random() > 0.5 else None,
            "alive": alive,
            "obfs": None,
            "obfsParam": None,
            "latency": latency,
            "speed": speed,
        }
        nodes.append(node)
    
    return nodes


def generate_metrics(nodes):
    """为节点生成指标数据"""
    metrics = []
    now = int(time.time())
    
    for node in nodes:
        days = random.randint(1, 7)
        for day_offset in range(days):
            ts = now - day_offset * 24 * 3600 + random.randint(0, 3600)
            
            if node["alive"] == 1:
                alive = random.choices([1, -1], weights=[85, 15])[0]
            elif node["alive"] == -1:
                alive = random.choices([1, -1], weights=[20, 80])[0]
            else:
                alive = random.choices([1, 0, -1], weights=[30, 40, 30])[0]
            
            latency = round(random.uniform(50, 500), 1) if alive == 1 else None
            speed = round(random.uniform(10, 200), 1) if alive == 1 else None
            activity = 1 if alive == 1 else 0
            
            metric = {
                "hashCode": node["hashCode"],
                "ts": ts,
                "alive": alive,
                "activity": activity,
                "latency": latency,
                "speed": speed,
            }
            metrics.append(metric)
    
    return metrics


def insert_nodes(nodes, metrics):
    """插入节点数据到数据库"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        cursor = conn.cursor()
        
        # 初始化数据库（如果表不存在则创建）
        init_db()
        
        # 清空现有数据
        try:
            cursor.execute("DELETE FROM vpn_node_metrics")
        except:
            pass
        cursor.execute("DELETE FROM vpn_nodes")
        print("已清空现有数据")
        
        # 插入新数据
        for node in nodes:
            cursor.execute("""
                INSERT INTO vpn_nodes (
                    hashCode, rawNode, captureTime, testTime, ipList,
                    protocolType, tokenOffset, source, sourceUrl, subscribeUrl, name,
                    pwd, encryptMethod, aid, network, productId,
                    domainName, domainDesc, visitIp, sni, host,
                    path, alive, obfs, obfsParam, latency, speed
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                node["hashCode"], node["rawNode"], node["captureTime"], node["testTime"], node["ipList"],
                node["protocolType"], node["tokenOffset"], node["source"], node["sourceUrl"], node["subscribeUrl"], node["name"],
                node["pwd"], node["encryptMethod"], node["aid"], node["network"], node["productId"],
                node["domainName"], node["domainDesc"], node["visitIp"], node["sni"], node["host"],
                node["path"], node["alive"], node["obfs"], node["obfsParam"], node["latency"], node["speed"]
            ))
        
        conn.commit()
        print(f"已插入 {len(nodes)} 条节点数据")
        
        # 插入指标数据
        for metric in metrics:
            cursor.execute("""
                INSERT OR REPLACE INTO vpn_node_metrics (
                    hashCode, ts, alive, activity, latency, speed
                ) VALUES (?, ?, ?, ?, ?, ?)
            """, (
                metric["hashCode"], metric["ts"], metric["alive"],
                metric["activity"], metric["latency"], metric["speed"]
            ))
        
        conn.commit()
        print(f"已插入 {len(metrics)} 条指标数据")
        
        # 统计信息
        cursor.execute("SELECT COUNT(1) as c FROM vpn_nodes WHERE alive = 1")
        up = cursor.fetchone()["c"]
        cursor.execute("SELECT COUNT(1) as c FROM vpn_nodes WHERE alive = -1")
        down = cursor.fetchone()["c"]
        cursor.execute("SELECT COUNT(1) as c FROM vpn_nodes WHERE alive = 0")
        untested = cursor.fetchone()["c"]
        
        print(f"\n节点统计:")
        print(f"  可用: {up}")
        print(f"  失活: {down}")
        print(f"  待测试: {untested}")
        
        cursor.execute("SELECT COUNT(1) as c FROM vpn_node_metrics")
        metrics_count = cursor.fetchone()["c"]
        print(f"\n指标数据: {metrics_count} 条")
        
    finally:
        conn.close()


def generate_subscribe_urls(count=50):
    """生成订阅链接数据"""
    subscribe_urls = []
    now = int(time.time())
    
    domains = ["node", "server", "cdn", "proxy", "api", "gw", "vpn", "cloud", "data", "fast", "ultra", "super"]
    suffixes = ["com", "net", "org", "io", "xyz", "top", "cc", "co"]
    paths = ["subscribe", "sub", "api", "v2ray", "clash"]
    
    for i in range(count):
        domain = f"{random.choice(domains)}{random.randint(1, 999)}.{random.choice(domains)}.{random.choice(suffixes)}"
        path = f"{random.choice(paths)}/{random_uuid()}"
        url = f"https://{domain}/{path}"
        
        capture_time = now - random.randint(0, 30) * 24 * 3600
        available = random.choices([0, 1], weights=[20, 80])[0]
        
        source_count = random.randint(1, 2)
        sources = random.sample(SOURCES, min(source_count, len(SOURCES)))
        
        tag_count = random.randint(1, 3)
        tags = random.sample(DOMAIN_TAGS, min(tag_count, len(DOMAIN_TAGS)))
        
        host = f"{random.choice(domains)}{random.randint(1, 999)}.{random.choice(suffixes)}"
        
        subscribe_urls.append({
            "subscribeUrl": url,
            "captureTime": capture_time,
            "available": available,
            "source": json.dumps(sources, ensure_ascii=False),
            "tag": json.dumps(tags, ensure_ascii=False),
            "host": host,
        })
    
    return subscribe_urls


def insert_subscribe_urls(subscribe_urls):
    """插入订阅链接数据到数据库"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        cursor = conn.cursor()
        
        cursor.execute("DELETE FROM subscribe_urls")
        print("已清空订阅链接数据")
        
        for item in subscribe_urls:
            cursor.execute("""
                INSERT INTO subscribe_urls (
                    subscribeUrl, captureTime, available, source, tag, host
                ) VALUES (?, ?, ?, ?, ?, ?)
            """, (
                item["subscribeUrl"], item["captureTime"], item["available"],
                item["source"], item["tag"], item["host"]
            ))
        
        conn.commit()
        print(f"已插入 {len(subscribe_urls)} 条订阅链接数据")
        
        cursor.execute("SELECT COUNT(1) as c FROM subscribe_urls WHERE available = 1")
        available = cursor.fetchone()["c"]
        cursor.execute("SELECT COUNT(1) as c FROM subscribe_urls WHERE available = 0")
        unavailable = cursor.fetchone()["c"]
        
        print(f"\n订阅链接统计:")
        print(f"  可用: {available}")
        print(f"  不可用: {unavailable}")
        
    finally:
        conn.close()


def generate_system_messages(count=30):
    """生成系统消息测试数据"""
    messages = []
    now = int(time.time())
    
    error_messages = [
        "节点连接超时: 192.168.1.100:8080",
        "订阅链接解析失败: https://example.com/sub",
        "数据库连接失败",
        "节点认证失败: UUID不匹配",
        "网络请求异常: SSL证书验证失败",
        "测速服务无响应",
        "节点已被封禁: 45.76.33.1",
        "配置解析错误: JSON格式不正确",
    ]
    
    warning_messages = [
        "节点延迟过高: 超过500ms",
        "节点速度下降: 当前速度 < 10Mbps",
        "即将到期的订阅链接",
        "部分节点数据缺失",
        "测速任务队列已满",
        "内存使用率超过80%",
        "节点来源重复",
    ]
    
    info_messages = [
        "定时测速任务已完成",
        "数据同步成功",
        "新节点已添加",
        "订阅链接已更新",
        "系统运行正常",
        "备份任务已完成",
        "数据库优化完成",
    ]
    
    message_pool = {
        "error": error_messages,
        "warning": warning_messages,
        "info": info_messages,
    }
    
    for i in range(count):
        level = random.choices(
            ["error", "warning", "info"],
            weights=[10, 20, 70]
        )[0]
        
        message = random.choice(message_pool[level])
        ts = now - random.randint(0, 24) * 3600
        
        messages.append({
            "ts": ts,
            "level": level,
            "content": message
        })
    
    messages.sort(key=lambda x: x["ts"], reverse=True)
    
    return messages


def insert_system_messages(messages):
    """插入系统消息数据到数据库"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        cursor = conn.cursor()
        
        cursor.execute("DELETE FROM system_message")
        print("已清空系统消息数据")
        
        for item in messages:
            cursor.execute("""
                INSERT INTO system_message (ts, level, content)
                VALUES (?, ?, ?)
            """, (item["ts"], item["level"], item["content"]))
        
        conn.commit()
        print(f"已插入 {len(messages)} 条系统消息数据")
        
        cursor.execute("SELECT COUNT(1) as c FROM system_message WHERE level = 'error'")
        error_count = cursor.fetchone()["c"]
        cursor.execute("SELECT COUNT(1) as c FROM system_message WHERE level = 'warning'")
        warning_count = cursor.fetchone()["c"]
        cursor.execute("SELECT COUNT(1) as c FROM system_message WHERE level = 'info'")
        info_count = cursor.fetchone()["c"]
        
        print(f"\n系统消息统计:")
        print(f"  error: {error_count}")
        print(f"  warning: {warning_count}")
        print(f"  info: {info_count}")
        
    finally:
        conn.close()


def main():
    print("=" * 50)
    print("VPN 节点随机数据生成器")
    print("=" * 50)
    
    count = 100
    print(f"\n正在生成 {count} 条随机节点数据...")
    nodes = generate_nodes(count)
    
    print("正在生成指标数据...")
    metrics = generate_metrics(nodes)
    
    print("正在插入数据库...")
    insert_nodes(nodes, metrics)
    
    print("\n正在生成订阅链接数据...")
    subscribe_urls = generate_subscribe_urls(50)
    insert_subscribe_urls(subscribe_urls)
    
    print("\n正在生成系统消息数据...")
    messages = generate_system_messages(30)
    insert_system_messages(messages)
    
    print("\n完成！")


if __name__ == "__main__":
    main()
