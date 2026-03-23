# VPN Live - VPN节点管理系统

一个基于 FastAPI + React 的 VPN 节点管理平台，支持节点数据的采集、测试、查询和导出。

## 功能特性

### 核心功能
- **节点管理**: 支持多种协议类型 (VMess/VLess/SS/SSR/Trojan)
- **状态监控**: 实时查看节点存活状态、延迟、速度
- **智能搜索**: 支持 IPv4/IPv6/UUID/域名等多种搜索方式
- **数据导出**: 一键导出节点配置文件、域名库、IP库
- **批量测速**: 支持批量导入节点进行测速
- **订阅管理**: 订阅链接管理与统计
- **系统消息**: 实时系统通知，支持等级筛选和未读计数

### 页面功能
| 页面 | 功能描述 |
|------|----------|
| 首页 | 节点列表展示、筛选、搜索、测速、详情查看 |
| 订阅链接页 | 订阅链接管理、统计、原始节点查看 |
| 工具页 | 批量测速、数据导出、分析功能 |

### 技术亮点
- **AI接口**: 提供 RESTful API 供 Agent 调用查询
- **Docker支持**: 一键容器化部署
- **性能优化**: 针对百万级数据量优化查询性能

## 项目结构

```
vpn_live/
├── backend/                 # 后端服务
│   ├── main.py             # FastAPI 应用入口
│   └── README.md           # 后端文档
├── frontend/                # 前端应用
│   ├── src/
│   │   ├── App.tsx         # 主组件
│   │   └── styles.css      # 样式文件
│   ├── package.json
│   ├── vite.config.ts
│   └── README.md           # 前端文档
├── docs/                    # 文档目录
│   └── backend-insert-guide.md  # 后端数据插入指南
├── scripts/                 # 脚本目录
│   └── generate_test_data.py    # 测试数据生成脚本
├── init.sql                 # 数据库初始化脚本
├── vpn.db                   # SQLite 数据库
├── requirements.txt         # Python 依赖
├── Dockerfile              # Docker 构建文件
└── README.md               # 项目总览文档
```

## 文档导航

| 文档 | 说明 |
|------|------|
| [README.md](README.md) | 项目总览（本文档） |
| [backend/README.md](backend/README.md) | 后端服务详细文档 |
| [frontend/README.md](frontend/README.md) | 前端应用详细文档 |
| [docs/backend-insert-guide.md](docs/backend-insert-guide.md) | 数据库插入操作指南 |

## 快速开始

### 环境要求

- Python 3.12+
- Node.js 20+
- SQLite 3

### 本地开发

#### 1. 后端启动

```bash
# 安装依赖
pip install -r requirements.txt

# 启动后端服务
cd backend
python main.py
```

后端服务运行在 `http://localhost:8000`

#### 2. 前端启动

```bash
# 安装依赖
cd frontend
npm install

# 启动开发服务器
npm run dev
```

前端开发服务器运行在 `http://localhost:5173`

### Docker 部署

#### 构建镜像

```bash
docker build -t vpn-live:latest .
```

#### 运行容器

```bash
docker run -d \
  --name vpn-live \
  -p 8000:8000 \
  -v vpn-data:/data \
  vpn-live:latest
```

#### Docker Compose（推荐）

```yaml
version: '3.8'
services:
  vpn-live:
    image: vpn-live:latest
    container_name: vpn-live
    ports:
      - "8000:8000"
    volumes:
      - vpn-data:/data
    restart: unless-stopped

volumes:
  vpn-data:
```

#### 镜像说明

- **基础镜像**: python:3.12-alpine（最小化Alpine Linux）
- **多阶段构建**: 前端构建和后端依赖分离，最终镜像仅包含运行时必需文件
- **预估大小**: ~150MB（Alpine基础镜像 + Python依赖 + 前端静态文件）
- **安全**: 使用非root用户运行服务

#### 数据持久化

数据库文件存储在容器内 `/data/vpn.db`，建议使用数据卷持久化：

```bash
# 查看数据卷
docker volume ls

# 备份数据
docker cp vpn-live:/data/vpn.db ./backup/

# 恢复数据
docker cp ./backup/vpn.db vpn-live:/data/vpn.db
```

#### 访问应用

浏览器打开: **http://localhost:8000**

## API 接口

### 节点管理接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/nodes` | GET | 获取节点列表（支持分页、筛选、搜索） |
| `/api/nodes/{hash_code}` | GET | 获取单个节点详情 |
| `/api/nodes/{hash_code}/metrics` | GET | 获取节点历史指标数据 |
| `/api/nodes/speed-test` | POST | 单节点测速 |
| `/api/nodes/batch-speed-test` | POST | 批量节点测速 |

### 订阅管理接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/subscribes` | GET | 获取订阅链接列表 |
| `/api/subscribes/{url}/nodes` | GET | 获取订阅链接关联的节点 |

### 导出接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/export/nodes` | GET | 导出节点原始配置 |
| `/api/export/domains` | GET | 导出域名库（去重） |
| `/api/export/ips` | GET | 导出IP库（去重） |
| `/api/export/config` | GET | 导出破解配置 |

### AI 接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/ai/query` | POST | 查询节点数据 |
| `/api/ai/schema` | GET | 获取接口说明 |

### 系统消息接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/system-messages` | GET | 获取系统消息列表 |

#### 系统消息接口参数

```
GET /api/system-messages
```

| 参数 | 类型 | 说明 |
|------|------|------|
| `level` | string | 消息等级筛选：error/warning/info |
| `since` | int | 起始时间(Unix秒) |
| `last_read_id` | int | 最后已读消息ID，用于计算未读数量 |

#### AI 查询示例

**列表查询**
```bash
curl -X POST http://localhost:8000/api/ai/query \
  -H "Content-Type: application/json" \
  -d '{
    "query_type": "list",
    "protocol_type": "vmess",
    "alive_status": 1,
    "limit": 10
  }'
```

**统计查询**
```bash
curl -X POST http://localhost:8000/api/ai/query \
  -H "Content-Type: application/json" \
  -d '{
    "query_type": "statistics"
  }'
```

### 节点列表接口参数

```
GET /api/nodes
```

| 参数 | 类型 | 说明 |
|------|------|------|
| `page` | int | 页码，默认1 |
| `page_size` | int | 每页条数，默认20，最大200 |
| `protocol_types` | string | 协议类型筛选，逗号分隔 |
| `sources` | string | 来源筛选，逗号分隔 |
| `capture_range` | int | 捕获时间范围（天），支持7、30 |
| `search` | string | 搜索关键字（支持IP/UUID/域名/SNI/Host） |

## 数据库结构

### vpn_nodes 表（节点信息表）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| hashCode | TEXT | 是 | 主键，节点哈希值 |
| rawNode | TEXT | 是 | 原始节点信息 |
| captureTime | INTEGER | 是 | 捕获时间(Unix秒) |
| testTime | INTEGER | 是 | 测试时间(Unix秒) |
| ipList | TEXT | 是 | IP地址列表(JSON数组)，格式: `[{"ip":"1.2.3.4:8080","location":"中国"}]` |
| protocolType | TEXT | 是 | 协议类型编码(十六进制)，如 `0xAD07` |
| tokenOffset | INTEGER | 否 | Token偏移量，默认0 |
| source | TEXT | 是 | 数据来源(JSON数组)，如 `["telegram","github"]` |
| sourceUrl | TEXT | 否 | 数据源URL(JSON数组) |
| name | TEXT | 是 | 协议名称(用于筛选)：vmess/vless/ss/ssr/trojan |
| pwd | TEXT | 是 | 密码/UUID |
| encryptMethod | TEXT | 是 | 加密方法 |
| aid | INTEGER | 否 | 额外ID，默认0 |
| network | TEXT | 否 | 网络协议：tcp/ws/h2/grpc |
| productId | TEXT | 否 | 产品ID |
| domainName | TEXT | 是 | 域名 |
| domainDesc | TEXT | 否 | 域名描述标签(JSON数组) |
| visitIp | TEXT | 是 | 访问IP |
| sni | TEXT | 否 | SNI设置 |
| host | TEXT | 否 | 主机地址 |
| path | TEXT | 否 | 路径 |
| alive | INTEGER | 否 | 存活状态：1可用/0待测试/-1失活，默认0 |
| obfs | TEXT | 否 | 混淆方式 |
| obfsParam | TEXT | 否 | 混淆参数 |
| latency | REAL | 否 | 延迟(ms) |
| speed | REAL | 否 | 速度(Mbps) |

### vpn_node_metrics 表（节点指标表）

用于存储节点历史指标数据，支持绘制近7天的活跃度/延迟/速度曲线。

| 字段 | 类型 | 说明 |
|------|------|------|
| hashCode | TEXT | 关联vpn_nodes的主键 |
| ts | INTEGER | 采样时间(Unix秒) |
| alive | INTEGER | 采样时刻存活状态 |
| activity | INTEGER | 活跃度：1当天活跃/0不活跃 |
| latency | REAL | 延迟(ms) |
| speed | REAL | 速度(Mbps) |

### subscribe_urls 表（订阅链接表）

| 字段 | 类型 | 说明 |
|------|------|------|
| subscribeUrl | TEXT | 主键，订阅链接URL |
| captureTime | INTEGER | 捕获时间(Unix秒) |
| available | INTEGER | 可用状态：1可用/0不可用 |
| source | TEXT | 数据来源(JSON数组) |
| tag | TEXT | 标签(JSON数组) |
| host | TEXT | 主机地址 |

### system_message 表（系统消息表）

用于存储系统运行时的消息通知，支持按等级筛选和未读计数。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER | 主键，自增 |
| ts | INTEGER | 消息时间(Unix秒) |
| level | TEXT | 消息等级：error/warning/info |
| content | TEXT | 消息内容 |

## 配置说明

### 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `DB_PATH` | `/data/vpn.db` | 数据库路径 |

## 技术栈

### 后端
- **框架**: FastAPI 0.100+
- **数据库**: SQLite 3
- **服务器**: Uvicorn
- **Python版本**: 3.12+

### 前端
- **框架**: React 18
- **语言**: TypeScript
- **构建工具**: Vite 5
- **图表**: Chart.js + react-chartjs-2
- **Node.js版本**: 20+

### 容器化
- Docker
- Docker Compose（可选）

## 性能优化

本项目针对百万级数据量进行了以下优化：

### 后端优化

1. **合并统计查询**: 将多次独立查询合并为单次聚合查询，减少数据库访问次数
   ```sql
   -- 单次查询获取总数和各状态统计
   SELECT COUNT(1) AS total,
          SUM(CASE WHEN alive = 1 THEN 1 ELSE 0 END) AS up,
          SUM(CASE WHEN alive = -1 THEN 1 ELSE 0 END) AS down,
          SUM(CASE WHEN alive = 0 THEN 1 ELSE 0 END) AS untested
   FROM vpn_nodes WHERE ...
   ```

2. **分页查询**: 默认每页20条，最大200条，避免全量加载

3. **指标数据限制**: metrics 接口限制返回最近7条记录，days参数最大30天

### 数据库索引

```sql
-- vpn_nodes 表索引
CREATE INDEX idx_name_alive ON vpn_nodes(name, alive);
CREATE INDEX idx_source_alive ON vpn_nodes(source, alive);
CREATE INDEX idx_alive_testTime ON vpn_nodes(alive, testTime);

-- vpn_node_metrics 表索引
CREATE INDEX idx_metrics_hash_ts ON vpn_node_metrics(hashCode, ts);
CREATE INDEX idx_metrics_ts ON vpn_node_metrics(ts);
```

### 数据清理建议

建议定期清理 `vpn_node_metrics` 表中超过30天的历史数据：

```python
# 清理30天前的指标数据
cutoff_ts = int(time.time()) - 30 * 24 * 3600
cursor.execute("DELETE FROM vpn_node_metrics WHERE ts < ?", (cutoff_ts,))
```

### 前端优化

- 分页加载，避免一次性渲染大量数据
- 懒加载节点详情和指标图表

## 许可证

MIT License
