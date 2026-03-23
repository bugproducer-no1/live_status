# VPN Live Frontend

VPN节点管理系统的前端应用，基于 React + TypeScript + Vite 构建。

## 技术栈

- **框架**: React 18
- **语言**: TypeScript
- **构建工具**: Vite 5
- **图表**: Chart.js + react-chartjs-2
- **样式**: 原生 CSS

## 目录结构

```
frontend/
├── src/
│   ├── App.tsx          # 主组件，包含所有页面逻辑
│   ├── styles.css       # 全局样式
│   └── main.tsx         # 入口文件
├── public/              # 静态资源
├── index.html           # HTML模板
├── package.json         # 依赖配置
├── tsconfig.json        # TypeScript配置
└── vite.config.ts       # Vite配置
```

## 页面说明

### 首页 (Home)

节点管理主页面，功能包括：

- **统计卡片**: 显示总计、可用、失活、待测试节点数量
- **筛选功能**: 按协议类型、来源、捕获时间筛选
- **搜索功能**: 支持IPv4/IPv6/UUID/域名/SNI/Host智能搜索
- **节点列表**: 分页展示节点信息
- **节点详情**: 右侧面板显示节点详细信息和历史指标曲线
- **测速功能**: 单节点实时测速

### 订阅链接页 (Subscribe)

订阅链接管理页面，功能包括：

- **统计卡片**: 显示总计、可用、不可用订阅数量
- **订阅列表**: 分页展示订阅链接信息
- **状态筛选**: 按可用/不可用筛选
- **详情查看**: 查看订阅关联的原始节点
- **导出功能**: 导出选中的订阅链接和主机地址

### 工具页 (Tools)

工具集合页面，包含：

#### 批量测速
- 支持导入txt/csv文件或直接粘贴节点
- 格式校验（vmess/vless/ss/ssr/trojan://...）
- 最多支持100个节点同时测速
- 实时显示测速结果
- 统计协议分布和可用性

#### 导出功能
- **导出域名库**: 从节点数据中提取域名（去重）
- **导出IP库**: 从节点数据中提取IP:PORT（去重）
- **导出破解配置**: 导出特定格式的配置文件

### 系统消息

- **消息提示球**: 页面右侧悬浮显示
- **未读计数**: 实时显示未读消息数量
- **等级筛选**: 支持按错误/警告/信息筛选
- **自动刷新**: 每小时自动获取最新消息

## 组件说明

### 主要组件

| 组件 | 说明 |
|------|------|
| `App` | 主组件，包含路由和状态管理 |
| `MetricsCharts` | 节点指标曲线图组件 |
| `NodeDetailPanel` | 节点详情面板 |

### 类型定义

```typescript
interface VpnNode {
  hashCode: string;        // 节点唯一标识
  rawNode: string;         // 原始节点配置
  captureTime: string;     // 捕获时间
  testTime: string;        // 测试时间
  ipList: string;          // IP列表(JSON)
  protocolType: string;    // 协议类型
  source: string;          // 来源(JSON)
  name: string;            // 协议名称
  domainName: string;      // 域名
  alive: number;           // 存活状态
  latency?: number;        // 延迟
  speed?: number;          // 速度
  // ... 其他字段
}

interface NodeListResponse {
  items: VpnNode[];
  total: number;
  page: number;
  page_size: number;
  aliveSummary: { up: number; down: number; untested: number };
  protocolSummary: Record<string, number>;
}

interface SystemMessage {
  id: number;
  ts: string;
  level: "error" | "warning" | "info";
  content: string;
}
```

## 开发指南

### 安装依赖

```bash
npm install
```

### 启动开发服务器

```bash
npm run dev
```

开发服务器运行在 `http://localhost:5173`，支持热更新。

### 构建生产版本

```bash
npm run build
```

构建产物输出到 `dist/` 目录。

### 预览生产版本

```bash
npm run preview
```

## API 调用

前端通过 Vite 代理访问后端 API，配置如下：

```typescript
// vite.config.ts
export default defineConfig({
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true
      }
    }
  }
})
```

### 常用 API

```typescript
// 获取节点列表
fetch('/api/nodes?page=1&page_size=20')

// 获取节点详情
fetch('/api/nodes/{hashCode}')

// 获取节点指标
fetch('/api/nodes/{hashCode}/metrics?days=7')

// 单节点测速
fetch('/api/nodes/speed-test', {
  method: 'POST',
  body: JSON.stringify({ rawNode: '...' })
})

// 批量测速
fetch('/api/nodes/batch-speed-test', {
  method: 'POST',
  body: JSON.stringify({ nodes: [...] })
})

// 导出域名
fetch('/api/export/domains')

// 导出IP
fetch('/api/export/ips')

// 导出配置
fetch('/api/export/config')

// 获取系统消息
fetch('/api/system-messages?level=error&since=1640000000')
```

## 样式规范

### CSS 类命名

- 使用小写字母和连字符
- 组件相关类名以组件名开头
- 状态类使用 `.is-*` 或 `.has-*`

### 主要样式类

| 类名 | 说明 |
|------|------|
| `.container` | 主容器 |
| `.header` | 页面头部 |
| `.nav-tabs` | 导航标签 |
| `.stat-cards` | 统计卡片容器 |
| `.stat-card` | 单个统计卡片 |
| `.filter-bar` | 筛选栏 |
| `.search-box` | 搜索框 |
| `.data-table` | 数据表格 |
| `.detail-panel` | 详情面板 |
| `.btn` | 按钮基础类 |
| `.btn-primary` | 主要按钮 |
| `.btn-success` | 成功按钮 |

## 环境要求

- Node.js >= 20.0.0
- npm >= 9.0.0

## 注意事项

1. **代理配置**: 开发环境需要后端服务运行在 8000 端口
2. **构建产物**: 生产构建后需要配合后端静态文件服务使用
3. **浏览器兼容**: 支持 Chrome、Firefox、Safari 最新版本
