# VPN Live - VPN节点管理系统

一个基于 FastAPI + React 的 VPN 节点管理平台，支持节点数据的采集、测试、查询和导出。

## 功能特性

- **节点管理**: 支持多种协议类型 (VMess/VLess/SS/SSR/Trojan)
- **状态监控**: 实时查看节点存活状态、延迟、速度
- **智能搜索**: 支持 IPv4/IPv6/UUID/域名等多种搜索方式
- **数据导出**: 一键导出节点配置文件
- **AI接口**: 提供 RESTful API 供 Agent 调用查询
- **Docker支持**: 一键容器化部署

## 项目结构

```
vpn_live/
├── backend/                 # 后端服务
│   └── main.py             # FastAPI 应用入口
├── frontend/                # 前端应用
│   ├── src/
│   │   ├── App.tsx         # 主组件
│   │   └── styles.css      # 样式文件
│   ├── package.json
│   └── vite.config.ts
├── init.sql                 # 数据库初始化脚本
├── vpn.db                   # SQLite 数据库
├── requirements.txt         # Python 依赖
├── Dockerfile              # Docker 构建文件
└── README.md
```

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

#### 访问应用

浏览器打开: **http://localhost:8000**

## API 接口

### 前端接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/nodes` | GET | 获取节点列表 |
| `/api/summary` | GET | 获取节点统计摘要 |
| `/api/filters` | GET | 获取筛选选项 |
| `/api/export/nodes` | GET | 导出节点配置 |

### AI 接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/ai/query` | POST | 查询节点数据 |
| `/api/ai/schema` | GET | 获取接口说明 |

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

## 数据库结构

### vpn_nodes 表

| 字段 | 类型 | 说明 |
|------|------|------|
| hashCode | TEXT | 主键，节点哈希值 |
| rawNode | TEXT | 原始节点信息 |
| captureTime | INTEGER | 捕获时间(Unix秒) |
| testTime | INTEGER | 测试时间(Unix秒) |
| ipList | TEXT | IP地址列表(JSON) |
| protocolType | TEXT | 协议类型 |
| source | TEXT | 数据来源 |
| name | TEXT | 节点名称 |
| domainName | TEXT | 域名 |
| visitIp | TEXT | 访问IP |
| alive | INTEGER | 存活状态(1/0/-1) |
| latency | REAL | 延迟(ms) |
| speed | REAL | 速度(Mbps) |

### vpn_node_metrics 表

用于存储节点历史指标数据。

## 配置说明

### 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `DB_PATH` | `/data/vpn.db` | 数据库路径 |

## 技术栈

- **后端**: FastAPI, SQLite, Uvicorn
- **前端**: React, TypeScript, Vite
- **容器化**: Docker, Docker Compose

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
