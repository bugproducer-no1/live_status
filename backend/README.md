# VPN Live Backend

VPN节点管理系统的后端服务，基于 FastAPI 构建。

## 技术栈

- **框架**: FastAPI 0.100+
- **数据库**: SQLite 3
- **服务器**: Uvicorn
- **Python版本**: 3.12+

## 目录结构

```
backend/
└── main.py              # FastAPI 应用入口，包含所有API端点
```

## 快速开始

### 安装依赖

```bash
pip install -r requirements.txt
```

### 启动服务

```bash
cd backend
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

或直接运行：

```bash
python main.py
```

服务启动后访问：
- API文档: http://localhost:8000/docs
- ReDoc文档: http://localhost:8000/redoc

## API 端点

### 节点管理

#### 获取节点列表
```
GET /api/nodes
```

参数：
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| page | int | 否 | 页码，默认1 |
| page_size | int | 否 | 每页条数，默认20，最大200 |
| protocol_types | string | 否 | 协议类型筛选，逗号分隔 |
| sources | string | 否 | 来源筛选，逗号分隔 |
| capture_range | int | 否 | 捕获时间范围（天），支持7、30 |
| search | string | 否 | 搜索关键字 |

响应：
```json
{
  "items": [...],
  "total": 100,
  "page": 1,
  "page_size": 20,
  "aliveSummary": {"up": 60, "down": 27, "untested": 13},
  "protocolSummary": {"vmess": 29, "vless": 18, ...},
  "protocolSummaryByAlive": {...}
}
```

#### 获取节点详情
```
GET /api/nodes/{hash_code}
```

#### 获取节点指标
```
GET /api/nodes/{hash_code}/metrics?days=7
```

#### 单节点测速
```
POST /api/nodes/speed-test
```

请求体：
```json
{
  "rawNode": "vmess://..."
}
```

响应：
```json
{
  "latency": 150.5,
  "speed": 100.0,
  "alive": 1,
  "testTime": "2026-03-20T10:00:00"
}
```

#### 批量测速
```
POST /api/nodes/batch-speed-test
```

请求体：
```json
{
  "nodes": ["vmess://...", "vless://...", ...]
}
```

### 订阅管理

#### 获取订阅列表
```
GET /api/subscribes
```

参数：
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| page | int | 否 | 页码 |
| page_size | int | 否 | 每页条数 |
| available | int | 否 | 可用状态筛选：0/1 |
| search | string | 否 | 搜索关键字 |

#### 获取订阅关联节点
```
GET /api/subscribes/{subscribe_url}/nodes
```

### 导出功能

#### 导出节点原始配置
```
GET /api/export/nodes
```

#### 导出域名库
```
GET /api/export/domains
```

响应：
```json
{
  "domains": ["example.com", ...],
  "total": 100,
  "preview": ["example.com", ...]
}
```

#### 导出IP库
```
GET /api/export/ips
```

响应：
```json
{
  "ips": ["1.2.3.4:8080", ...],
  "total": 100,
  "preview": ["1.2.3.4:8080", ...]
}
```

#### 导出破解配置
```
GET /api/export/config
```

响应：
```json
{
  "items": [
    {
      "ipPort": "1.2.3.4:8080",
      "config": "[1.2.3.4:8080]\nprotocolType=0xAD07\n..."
    }
  ],
  "total": 100,
  "preview": [...]
}
```

### AI 接口

#### 查询节点数据
```
POST /api/ai/query
```

请求体：
```json
{
  "query_type": "list",  // 或 "statistics"
  "protocol_type": "vmess",
  "alive_status": 1,
  "limit": 10
}
```

#### 获取接口说明
```
GET /api/ai/schema
```

### 系统消息接口

#### 获取系统消息列表
```
GET /api/system-messages
```

参数：
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| level | string | 否 | 消息等级筛选：error/warning/info |
| since | int | 否 | 起始时间(Unix秒) |
| last_read_id | int | 否 | 最后已读消息ID，用于计算未读数量 |

响应：
```json
{
  "items": [
    {
      "id": 1,
      "ts": "2026-03-23T10:00:00",
      "level": "info",
      "content": "系统运行正常"
    }
  ],
  "total": 30,
  "unread": 5
}
```

## 数据库配置

### 默认配置

数据库文件路径：`../vpn.db`（相对于backend目录）

### 自定义路径

修改 `main.py` 中的 `DB_PATH` 变量：

```python
DB_PATH = os.path.join(BASE_DIR, "vpn.db")
```

或通过环境变量：

```python
DB_PATH = os.environ.get("DB_PATH", os.path.join(BASE_DIR, "vpn.db"))
```

## 数据库表结构

### vpn_nodes

节点信息表，存储所有VPN节点数据。

关键字段：
- `hashCode`: 主键，节点唯一标识
- `rawNode`: 原始节点配置字符串
- `alive`: 存活状态 (1可用/0待测试/-1失活)
- `ipList`: IP地址列表，JSON数组格式

### vpn_node_metrics

节点指标表，存储历史测试数据。

关键字段：
- `hashCode`: 关联节点
- `ts`: 采样时间戳
- `alive`: 采样时刻状态
- `latency`: 延迟
- `speed`: 速度

### subscribe_urls

订阅链接表，存储订阅源信息。

关键字段：
- `subscribeUrl`: 主键，订阅链接
- `available`: 可用状态
- `source`: 来源标签

### system_message

系统消息表，存储系统运行时的消息通知。

关键字段：
- `id`: 主键，自增
- `ts`: 消息时间(Unix秒)
- `level`: 消息等级 (error/warning/info)
- `content`: 消息内容

## 性能优化

### 索引

数据库已创建以下索引：

```sql
-- vpn_nodes 表
CREATE INDEX idx_name_alive ON vpn_nodes(name, alive);
CREATE INDEX idx_source_alive ON vpn_nodes(source, alive);
CREATE INDEX idx_alive_testTime ON vpn_nodes(alive, testTime);

-- vpn_node_metrics 表
CREATE INDEX idx_metrics_hash_ts ON vpn_node_metrics(hashCode, ts);
CREATE INDEX idx_metrics_ts ON vpn_node_metrics(ts);
```

### 查询优化

1. **合并统计查询**: 单次SQL获取多个统计数据
2. **分页限制**: 最大每页200条
3. **指标数据限制**: 默认返回最近7条，最多30天

### 数据清理

建议定期清理历史指标数据：

```python
import time

cutoff_ts = int(time.time()) - 30 * 24 * 3600
cursor.execute("DELETE FROM vpn_node_metrics WHERE ts < ?", (cutoff_ts,))
```

## 开发指南

### 添加新端点

```python
@app.get("/api/new-endpoint")
def new_endpoint():
    conn = get_connection()
    try:
        # 业务逻辑
        return {"result": "success"}
    finally:
        conn.close()
```

### 添加新模型

```python
from pydantic import BaseModel

class NewModel(BaseModel):
    field1: str
    field2: int = 0
```

### 错误处理

```python
from fastapi import HTTPException

@app.get("/api/example/{id}")
def example(id: str):
    if not exists(id):
        raise HTTPException(status_code=404, detail="资源不存在")
    return {"id": id}
```

## 部署

### Docker

```bash
# 构建镜像
docker build -t vpn-live:latest .

# 运行容器
docker run -d -p 8000:8000 -v vpn-data:/data vpn-live:latest
```

### 生产环境

```bash
# 使用 gunicorn + uvicorn
gunicorn main:app -w 4 -k uvicorn.workers.UvicornWorker -b 0.0.0.0:8000
```

## 注意事项

1. **数据库连接**: 每次请求创建新连接，请求结束后关闭
2. **JSON字段**: source、ipList等字段存储为JSON字符串，需要序列化/反序列化
3. **时间格式**: 数据库使用Unix时间戳(秒)，API返回ISO格式字符串
4. **CORS**: 已配置允许所有来源，生产环境需要限制
