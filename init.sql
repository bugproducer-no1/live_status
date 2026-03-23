-- 创建VPN配置表，基于指定的配置格式
CREATE TABLE IF NOT EXISTS vpn_nodes (
    hashCode TEXT PRIMARY KEY NOT NULL,  -- 哈希值，主键，不能为空
    rawNode TEXT NOT NULL,               -- 原始节点信息，不能为空
    captureTime INTEGER NOT NULL,        -- 捕获时间(Unix 秒)，不能为空
    testTime INTEGER NOT NULL,           -- 测试时间(Unix 秒)，不能为空
    ipList TEXT NOT NULL,                -- IP地址列表(JSON数组)，格式: [{"ip":"1.2.3.4","location":"中国"},...]
    protocolType TEXT NOT NULL,          -- 协议类型(原始编码/标识)，不能为空
    tokenOffset INTEGER DEFAULT 0,       -- Token偏移量
    source TEXT NOT NULL,                -- 数据源(JSON数组)，格式: ["telegram","github",...]
    sourceUrl TEXT,                      -- 数据源URL(JSON数组)，格式: ["url1","url2",...]
    subscribeUrl TEXT,                   -- 订阅链接URL
    name TEXT NOT NULL,                  -- 节点名称(用于协议筛选：vmess/vless/ss/ssr/trojan)，不能为空
    pwd TEXT NOT NULL,                   -- 密码，不能为空
    encryptMethod TEXT NOT NULL,         -- 加密方法，不能为空
    aid INTEGER DEFAULT 0,               -- 额外ID
    network TEXT,                        -- 网络协议
    productId TEXT,                      -- 产品ID
    domainName TEXT NOT NULL,            -- 域名，不能为空
    domainDesc TEXT,                     -- 域名描述标签(JSON数组)，格式: ["标签1","标签2",...]
    visitIp TEXT NOT NULL,               -- 访问IP地址，不能为空
    sni TEXT,                            -- SNI设置
    host TEXT,                           -- 主机地址
    path TEXT,                           -- 路径
    alive INTEGER DEFAULT 0,             -- 存活状态(1可用/0待测试/-1失活)
    obfs TEXT,                           -- 混淆方式
    obfsParam TEXT,                      -- 混淆参数
    latency REAL,                        -- 时延(ms)，允许为负
    speed REAL                           -- 速度(Mbps)，允许为负
);

-- 创建索引以提高查询性能
CREATE INDEX IF NOT EXISTS idx_source ON vpn_nodes(source);
CREATE INDEX IF NOT EXISTS idx_name ON vpn_nodes(name);
CREATE INDEX IF NOT EXISTS idx_domainName ON vpn_nodes(domainName);
CREATE INDEX IF NOT EXISTS idx_alive ON vpn_nodes(alive);
CREATE INDEX IF NOT EXISTS idx_captureTime ON vpn_nodes(captureTime);
CREATE INDEX IF NOT EXISTS idx_testTime ON vpn_nodes(testTime);
CREATE INDEX IF NOT EXISTS idx_name_alive ON vpn_nodes(name, alive);
CREATE INDEX IF NOT EXISTS idx_source_alive ON vpn_nodes(source, alive);
CREATE INDEX IF NOT EXISTS idx_alive_testTime ON vpn_nodes(alive, testTime);
CREATE INDEX IF NOT EXISTS idx_subscribeUrl ON vpn_nodes(subscribeUrl);

-- 节点时序指标表（用于近7天曲线：活跃度/时延/速度）
CREATE TABLE IF NOT EXISTS vpn_node_metrics (
    hashCode TEXT NOT NULL,              -- 关联 vpn_nodes.hashCode
    ts INTEGER NOT NULL,                 -- 指标采样时间(Unix 秒)
    alive INTEGER NOT NULL,              -- 1可用/0待测试/-1失活（采样时刻）
    activity INTEGER NOT NULL DEFAULT 0, -- 活跃度(0/1)：当天是否活跃
    latency REAL,                        -- 时延(ms)
    speed REAL,                          -- 速度(Mbps)
    PRIMARY KEY (hashCode, ts)
);

CREATE INDEX IF NOT EXISTS idx_metrics_hash_ts ON vpn_node_metrics(hashCode, ts);
CREATE INDEX IF NOT EXISTS idx_metrics_ts ON vpn_node_metrics(ts);

-- 订阅链接表
CREATE TABLE IF NOT EXISTS subscribe_urls (
    subscribeUrl TEXT PRIMARY KEY NOT NULL,  -- 订阅链接URL，主键
    captureTime INTEGER NOT NULL,            -- 捕获时间(Unix 秒)
    available INTEGER DEFAULT 1,             -- 可用状态(0不可用/1可用)
    source TEXT NOT NULL,                    -- 来源(JSON数组)，格式: ["github","telegram",...]
    tag TEXT,                                -- 标签(JSON数组)，格式: ["机场","AI",...]
    host TEXT                                -- 主机地址
);

CREATE INDEX IF NOT EXISTS idx_subscribe_available ON subscribe_urls(available);
CREATE INDEX IF NOT EXISTS idx_subscribe_captureTime ON subscribe_urls(captureTime);
CREATE INDEX IF NOT EXISTS idx_subscribe_host ON subscribe_urls(host);

-- 系统消息表
CREATE TABLE IF NOT EXISTS system_message (
    id INTEGER PRIMARY KEY AUTOINCREMENT,    -- 消息ID，自增
    ts INTEGER NOT NULL,                     -- 消息时间(Unix 秒)
    level TEXT NOT NULL,                     -- 消息等级: error/warning/info
    content TEXT NOT NULL                    -- 消息内容
);

CREATE INDEX IF NOT EXISTS idx_system_message_ts ON system_message(ts);
CREATE INDEX IF NOT EXISTS idx_system_message_level ON system_message(level);
