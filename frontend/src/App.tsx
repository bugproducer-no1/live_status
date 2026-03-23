import React, { useEffect, useMemo, useState } from "react";
import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from "chart.js";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

type ProtocolType = "vmess" | "vless" | "ss" | "ssr" | "trojan" | string;
type SourceType =
  | "telegram"
  | "github"
  | "airport"
  | "shareweb"
  | "v2board"
  | "sspanel"
  | "shadowrocket"
  | "customer"
  | "other"
  | string;

export interface VpnNode {
  hashCode: string;
  rawNode: string;
  captureTime: string;
  testTime: string;
  ipList: string;
  protocolType: string;
  tokenOffset: number;
  source: string;
  sourceUrl?: string | null;
  name: string;
  pwd: string;
  encryptMethod: string;
  aid: number;
  network?: string | null;
  productId?: string | null;
  domainName: string;
  domainDesc?: string | null;
  visitIp: string;
  sni?: string | null;
  host?: string | null;
  path?: string | null;
  alive: number;
  obfs?: string | null;
  obfsParam?: string | null;
  latency?: number | null;
  speed?: number | null;
}

interface NodeListResponse {
  items: VpnNode[];
  total: number;
  page: number;
  page_size: number;
  aliveSummary: { up: number; down: number; untested: number };
  protocolSummary: Record<string, number>;
  protocolSummaryByAlive: {
    up: Record<string, number>;
    down: Record<string, number>;
    untested: Record<string, number>;
  };
}

type View = "home" | "analysis";

const PROTOCOL_OPTIONS: ProtocolType[] = ["vmess", "vless", "ss", "ssr", "trojan"];
const SOURCE_OPTIONS: SourceType[] = [
  "telegram",
  "github",
  "airport",
  "shareweb",
  "v2board",
  "sspanel",
  "shadowrocket",
  "customer",
  "other"
];

function formatDate(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

export interface SubscribeUrl {
  subscribeUrl: string;
  captureTime: string;
  available: number;
  source: string;
  tag?: string | null;
  host?: string | null;
}

interface SubscribeListResponse {
  items: SubscribeUrl[];
  total: number;
  page: number;
  page_size: number;
  summary: { total: number; available: number; unavailable: number };
}

function useSubscribes() {
  const [items, setItems] = useState<SubscribeUrl[]>([]);
  const [summary, setSummary] = useState<{ total: number; available: number; unavailable: number }>({ total: 0, available: 0, unavailable: 0 });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = async (params?: {
    available?: number;
    search?: string;
    page?: number;
    pageSize?: number;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const searchParams = new URLSearchParams();
      if (params?.available !== undefined) {
        searchParams.set("available", String(params.available));
      }
      if (params?.search) {
        searchParams.set("search", params.search);
      }
      if (params?.page) {
        searchParams.set("page", String(params.page));
      }
      if (params?.pageSize) {
        searchParams.set("page_size", String(params.pageSize));
      }

      const res = await fetch(`/api/subscribes?${searchParams.toString()}`);
      if (!res.ok) throw new Error(`请求失败：${res.status}`);
      const data: SubscribeListResponse = await res.json();
      setItems(data.items);
      setTotal(data.total);
      setSummary(data.summary);
    } catch (e: any) {
      setError(e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  return { items, summary, total, loading, error, reload };
}

export interface SystemMessage {
  id: number;
  ts: string;
  level: "error" | "warning" | "info";
  content: string;
}

interface SystemMessageResponse {
  items: SystemMessage[];
  total: number;
  unread: number;
}

function useSystemMessages() {
  const [items, setItems] = useState<SystemMessage[]>([]);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [lastReadId, setLastReadId] = useState<number>(() => {
    const stored = localStorage.getItem("systemMessageLastReadId");
    return stored ? parseInt(stored, 10) : 0;
  });

  const reload = async (params?: { level?: string; since?: number }) => {
    setLoading(true);
    try {
      const searchParams = new URLSearchParams();
      if (params?.level) {
        searchParams.set("level", params.level);
      }
      if (params?.since) {
        searchParams.set("since", String(params.since));
      }
      if (lastReadId > 0) {
        searchParams.set("last_read_id", String(lastReadId));
      }
      const qs = searchParams.toString();
      const res = await fetch(`/api/system-messages${qs ? `?${qs}` : ""}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: SystemMessageResponse = await res.json();
      setItems(data.items);
      setTotal(data.total);
      setUnread(data.unread);
    } catch (e: any) {
      console.error("Failed to load system messages:", e);
    } finally {
      setLoading(false);
    }
  };

  const markAllRead = () => {
    if (items.length > 0) {
      const maxId = Math.max(...items.map(m => m.id));
      setLastReadId(maxId);
      localStorage.setItem("systemMessageLastReadId", String(maxId));
      setUnread(0);
    }
  };

  return { items, total, unread, loading, lastReadId, reload, markAllRead };
}

function useNodes() {
  const [nodes, setNodes] = useState<VpnNode[]>([]);
  const [meta, setMeta] = useState<NodeListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = async (params?: {
    protocolTypes?: ProtocolType[];
    sources?: SourceType[];
    captureRange?: number | null;
    search?: string;
    page?: number;
    pageSize?: number;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const searchParams = new URLSearchParams();
      if (params?.protocolTypes && params.protocolTypes.length > 0) {
        searchParams.set("protocol_types", params.protocolTypes.join(","));
      }
      if (params?.sources && params.sources.length > 0) {
        searchParams.set("sources", params.sources.join(","));
      }
      if (params?.captureRange) {
        searchParams.set("capture_range", String(params.captureRange));
      }
      if (params?.search) {
        searchParams.set("search", params.search);
      }
      if (params?.page) {
        searchParams.set("page", String(params.page));
      }
      if (params?.pageSize) {
        searchParams.set("page_size", String(params.pageSize));
      }
      const qs = searchParams.toString();
      const res = await fetch(`/api/nodes${qs ? `?${qs}` : ""}`);
      if (!res.ok) {
        throw new Error(`加载失败：${res.status}`);
      }
      const data: NodeListResponse = await res.json();
      setNodes(data.items);
      setMeta(data);
    } catch (e: any) {
      setError(e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  return { nodes, meta, loading, error, reload };
}

interface HomeProps {
  nodes: VpnNode[];
  meta: NodeListResponse | null;
  loading: boolean;
  error: string | null;
  onReload: (opts?: {
    protocolTypes?: ProtocolType[];
    sources?: SourceType[];
    captureRange?: number | null;
    search?: string;
    page?: number;
    pageSize?: number;
  }) => void;
  detailHash: string | null;
  onSelectDetail: (hash: string) => void;
  onCloseDetail: () => void;
}

type MetricPoint = {
  ts: string;
  activity: number;
  alive: number;
  latency: number | null;
  speed: number | null;
};

function formatDateOnly(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

const MetricsCharts: React.FC<{ hashCode: string }> = ({ hashCode }) => {
  const [points, setPoints] = useState<MetricPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/nodes/${hashCode}/metrics?days=7`);
        if (!res.ok) throw new Error(`加载失败：${res.status}`);
        const data = await res.json();
        setPoints(data.points ?? []);
      } catch (e: any) {
        setError(e.message ?? String(e));
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [hashCode]);

  if (loading) return <div style={{ color: "#6b7280", fontSize: 13 }}>曲线加载中...</div>;
  if (error) return <div style={{ color: "#b91c1c", fontSize: 13 }}>曲线加载失败：{error}</div>;

  if (!points.length) {
    const emptyData = {
      labels: ["未测试"],
      datasets: [
        {
          label: "活跃度",
          data: [null],
          borderColor: "#f59e0b",
          backgroundColor: "rgba(245, 158, 11, 0.1)",
          fill: true,
          tension: 0.4,
          pointRadius: 0,
          showLine: true,
          spanGaps: true
        },
        {
          label: "时延 (ms)",
          data: [null],
          borderColor: "#4f46e5",
          backgroundColor: "rgba(79, 70, 229, 0.1)",
          fill: true,
          tension: 0.4,
          pointRadius: 0,
          showLine: true,
          spanGaps: true
        },
        {
          label: "速度 (Mbps)",
          data: [null],
          borderColor: "#10b981",
          backgroundColor: "rgba(16, 185, 129, 0.1)",
          fill: true,
          tension: 0.4,
          pointRadius: 0,
          showLine: true,
          spanGaps: true
        }
      ]
    };

    const emptyOptions = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index" as const,
        intersect: false
      },
      plugins: {
        legend: {
          display: true,
          position: "top" as const,
          labels: {
            usePointStyle: true,
            pointStyle: "circle" as const,
            padding: 15,
            font: {
              size: 12,
              weight: "500" as const
            }
          }
        },
        tooltip: {
          enabled: false
        }
      },
      scales: {
        x: {
          display: true,
          title: {
            display: true,
            text: "时间",
            font: {
              size: 13,
              weight: "600" as const
            },
            color: "#6b7280"
          },
          grid: {
            display: false
          },
          ticks: {
            font: {
              size: 11
            },
            color: "#6b7280"
          }
        },
        y: {
          display: true,
          position: "left" as const,
          title: {
            display: true,
            text: "数值",
            font: {
              size: 12,
              weight: "600" as const
            },
            color: "#6b7280"
          },
          grid: {
            color: "rgba(0, 0, 0, 0.05)"
          },
          ticks: {
            font: {
              size: 11
            },
            color: "#6b7280"
          },
          min: 0,
          max: 100
        }
      }
    };

    return (
      <div className="detail-vertical-section">
        <div style={{ height: "320px" }}>
          <Line data={emptyData} options={emptyOptions} />
        </div>
      </div>
    );
  }

  const labels = points.map((p) => formatDateOnly(p.ts));
  
  const maxLatency = Math.max(...points.map(p => p.latency ?? 0), 1);
  const maxSpeed = Math.max(...points.map(p => p.speed ?? 0), 1);

  const data = {
    labels,
    datasets: [
      {
        label: "活跃度",
        data: points.map((p) => (p.activity != null ? p.activity : null)),
        borderColor: "#f59e0b",
        backgroundColor: "rgba(245, 158, 11, 0.1)",
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: "#f59e0b",
        pointBorderColor: "#fff",
        pointBorderWidth: 2,
        pointHoverBackgroundColor: "#f59e0b",
        pointHoverBorderColor: "#fff",
        pointHoverBorderWidth: 3,
        pointHoverRadius: 7,
        pointStyle: "circle",
        showLine: true,
        spanGaps: true
      },
      {
        label: "时延 (ms)",
        data: points.map((p) => (p.latency != null ? p.latency : null)),
        borderColor: "#4f46e5",
        backgroundColor: "rgba(79, 70, 229, 0.1)",
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: "#4f46e5",
        pointBorderColor: "#fff",
        pointBorderWidth: 2,
        pointHoverBackgroundColor: "#4f46e5",
        pointHoverBorderColor: "#fff",
        pointHoverBorderWidth: 3,
        pointHoverRadius: 7,
        pointStyle: "circle",
        showLine: true,
        spanGaps: true
      },
      {
        label: "速度 (Mbps)",
        data: points.map((p) => (p.speed != null ? p.speed : null)),
        borderColor: "#10b981",
        backgroundColor: "rgba(16, 185, 129, 0.1)",
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: "#10b981",
        pointBorderColor: "#fff",
        pointBorderWidth: 2,
        pointHoverBackgroundColor: "#10b981",
        pointHoverBorderColor: "#fff",
        pointHoverBorderWidth: 3,
        pointHoverRadius: 7,
        pointStyle: "circle",
        showLine: true,
        spanGaps: true
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: "index" as const,
      intersect: false
    },
    plugins: {
      legend: {
        display: true,
        position: "top" as const,
        labels: {
          usePointStyle: true,
          pointStyle: "circle" as const,
          padding: 15,
          font: {
            size: 12,
            weight: "500" as const
          }
        }
      },
      tooltip: {
        backgroundColor: "rgba(31, 41, 55, 0.95)",
        titleColor: "#fff",
        bodyColor: "#fff",
        borderColor: "rgba(255, 255, 255, 0.1)",
        borderWidth: 1,
        padding: 12,
        displayColors: true,
        callbacks: {
          label: (context: any) => {
            const value = context.raw;
            const dataset = context.dataset;
            if (value == null) return null;
            if (dataset.label === "活跃度") {
              return `${dataset.label}: ${value === 1 ? "活跃" : value === -1 ? "不活跃" : "未知"}`;
            } else if (dataset.label === "时延 (ms)") {
              return `${dataset.label}: ${value} ms`;
            } else if (dataset.label === "速度 (Mbps)") {
              return `${dataset.label}: ${value} Mbps`;
            }
            return `${dataset.label}: ${value}`;
          }
        }
      }
    },
    scales: {
      x: {
        display: true,
        title: {
          display: true,
          text: "时间",
          font: {
            size: 13,
            weight: "600" as const
          },
          color: "#6b7280"
        },
        grid: {
          display: false
        },
        ticks: {
          maxRotation: 45,
          minRotation: 45,
          font: {
            size: 11
          },
          color: "#6b7280"
        }
      },
      y: {
        display: true,
        position: "left" as const,
        title: {
          display: true,
          text: "数值",
          font: {
            size: 12,
            weight: "600" as const
          },
          color: "#6b7280"
        },
        grid: {
          color: "rgba(0, 0, 0, 0.05)"
        },
        ticks: {
          font: {
            size: 11
          },
          color: "#6b7280",
          callback: (value: number) => {
            if (value % 1 === 0) return value;
            return value;
          }
        },
        min: 0,
        max: Math.max(maxLatency, maxSpeed, 100)
      }
    }
  };

  return (
    <div className="detail-vertical-section">
      <div style={{ height: "320px" }}>
        <Line data={data} options={options} />
      </div>
    </div>
  );
};

const SideDetail: React.FC<{ hashCode: string; onClose: () => void; animateIn: boolean }> = ({
  hashCode,
  onClose,
  animateIn
}) => {
  const [node, setNode] = useState<VpnNode | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/nodes/${hashCode}`);
        if (!res.ok) throw new Error(`加载失败：${res.status}`);
        const data: VpnNode = await res.json();
        setNode(data);
      } catch (e: any) {
        setError(e.message ?? String(e));
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [hashCode]);

  return (
    <aside className={"detail-side-card" + (animateIn ? " animate" : "")}>
      <div className="detail-side-header">
        <div className="detail-side-title">节点详情</div>
        <button className="btn" onClick={onClose}>
          关闭
        </button>
      </div>
      {loading && <div className="empty-tip">正在加载...</div>}
      {!loading && error && <div className="empty-tip">加载失败：{error}</div>}
      {!loading && !error && node && (
        <div className="detail-vertical">
          <MetricsCharts hashCode={hashCode} />
          <div className="detail-vertical-section">
            <div style={{ fontWeight: 600, marginBottom: 8 }}>基础信息</div>
            <div className="detail-vertical-grid">
              <div className="detail-vertical-label">名称</div>
              <div className="detail-vertical-value">{node.name}</div>

              <div className="detail-vertical-label">协议类型</div>
              <div className="detail-vertical-value">{node.protocolType}</div>

              <div className="detail-vertical-label">来源</div>
              <div className="detail-vertical-value">
                {(() => {
                  try {
                    const sources = JSON.parse(node.source);
                    if (Array.isArray(sources)) {
                      return sources.join(", ");
                    }
                    return node.source;
                  } catch {
                    return node.source;
                  }
                })()}
              </div>

              <div className="detail-vertical-label">来源链接</div>
              <div className="detail-vertical-value">
                {(() => {
                  if (!node.sourceUrl) return "-";
                  try {
                    const urls = JSON.parse(node.sourceUrl);
                    if (Array.isArray(urls) && urls.length > 0) {
                      return urls.map((url, i) => (
                        <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="source-link">
                          {url}
                        </a>
                      ));
                    }
                    return "-";
                  } catch {
                    return node.sourceUrl;
                  }
                })()}
              </div>

              <div className="detail-vertical-label">域名标签</div>
              <div className="detail-vertical-value">
                {(() => {
                  if (!node.domainDesc) return "-";
                  try {
                    const tags = JSON.parse(node.domainDesc);
                    if (Array.isArray(tags) && tags.length > 0) {
                      return tags.join(", ");
                    }
                    return "-";
                  } catch {
                    return node.domainDesc;
                  }
                })()}
              </div>

              <div className="detail-vertical-label">状态</div>
              <div className="detail-vertical-value">
                {node.alive === 1 ? "可用" : node.alive === -1 ? "失活" : "待测试"}
              </div>

              <div className="detail-vertical-label">时延</div>
              <div className="detail-vertical-value">
                {node.latency != null ? `${node.latency} ms` : "-"}
              </div>

              <div className="detail-vertical-label">速度</div>
              <div className="detail-vertical-value">
                {node.speed != null ? `${node.speed} Mbps` : "-"}
              </div>

              <div className="detail-vertical-label">捕获时间</div>
              <div className="detail-vertical-value">{formatDate(node.captureTime)}</div>

              <div className="detail-vertical-label">最近测试</div>
              <div className="detail-vertical-value">{formatDate(node.testTime)}</div>
            </div>
          </div>

          <div className="detail-vertical-section">
            <div style={{ fontWeight: 600, marginBottom: 8 }}>连接参数</div>
            <div className="detail-vertical-grid">
              <div className="detail-vertical-label">域名</div>
              <div className="detail-vertical-value">{node.domainName}</div>

              <div className="detail-vertical-label">访问 IP</div>
              <div className="detail-vertical-value">{node.visitIp}</div>

              <div className="detail-vertical-label">IP 列表</div>
              <div className="detail-vertical-value mono">{node.ipList}</div>

              <div className="detail-vertical-label">SNI</div>
              <div className="detail-vertical-value">{node.sni || "-"}</div>

              <div className="detail-vertical-label">Host</div>
              <div className="detail-vertical-value">{node.host || "-"}</div>

              <div className="detail-vertical-label">Path</div>
              <div className="detail-vertical-value">{node.path || "-"}</div>

              <div className="detail-vertical-label">加密方式</div>
              <div className="detail-vertical-value">{node.encryptMethod}</div>

              <div className="detail-vertical-label">密码</div>
              <div className="detail-vertical-value mono">{node.pwd}</div>

              <div className="detail-vertical-label">混淆</div>
              <div className="detail-vertical-value">{node.obfs || "-"}</div>

              <div className="detail-vertical-label">混淆参数</div>
              <div className="detail-vertical-value">{node.obfsParam || "-"}</div>
            </div>
          </div>

          <div className="detail-vertical-section">
            <div style={{ fontWeight: 600, marginBottom: 8 }}>原始节点信息</div>
            <pre className="mono" style={{ whiteSpace: "pre-wrap", wordBreak: "break-all", margin: 0 }}>
              {node.rawNode}
            </pre>
          </div>
        </div>
      )}
    </aside>
  );
};

interface SubscribeNode {
  hashCode: string;
  rawNode: string;
  captureTime: string | null;
  testTime: string | null;
  alive: number;
  protocolType: string;
  source: string;
  domainName: string;
}

interface SubscribeNodesResponse {
  subscribeUrl: string;
  nodes: SubscribeNode[];
  total: number;
}

function useSubscribeNodes() {
  const [nodes, setNodes] = useState<SubscribeNode[]>([]);
  const [subscribeUrl, setSubscribeUrl] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (url: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/subscribes/${encodeURIComponent(url)}/nodes`);
      if (!res.ok) throw new Error(`请求失败：${res.status}`);
      const data: SubscribeNodesResponse = await res.json();
      setNodes(data.nodes);
      setSubscribeUrl(data.subscribeUrl);
    } catch (e: any) {
      setError(e.message ?? String(e));
      setNodes([]);
    } finally {
      setLoading(false);
    }
  };

  const clear = () => {
    setNodes([]);
    setSubscribeUrl("");
    setError(null);
  };

  return { nodes, subscribeUrl, loading, error, load, clear };
}

const SubscribeView: React.FC = () => {
  const { items, summary, total, loading, error, reload } = useSubscribes();
  const { nodes: detailNodes, subscribeUrl: detailUrl, loading: detailLoading, error: detailError, load: loadDetail, clear: clearDetail } = useSubscribeNodes();
  const [search, setSearch] = useState("");
  const [availableFilter, setAvailableFilter] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedUrls, setSelectedUrls] = useState<Set<string>>(new Set());
  const pageSize = 20;

  useEffect(() => {
    void reload({
      available: availableFilter ?? undefined,
      search: search.trim() || undefined,
      page,
      pageSize
    });
  }, [availableFilter, page]);

  useEffect(() => {
    setPage(1);
  }, [availableFilter]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleShowDetail = async (url: string) => {
    await loadDetail(url);
    setDetailOpen(true);
  };

  const handleCloseDetail = () => {
    setDetailOpen(false);
    clearDetail();
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedUrls(new Set(items.map(item => item.subscribeUrl)));
    } else {
      setSelectedUrls(new Set());
    }
  };

  const handleSelectOne = (url: string, checked: boolean) => {
    const newSet = new Set(selectedUrls);
    if (checked) {
      newSet.add(url);
    } else {
      newSet.delete(url);
    }
    setSelectedUrls(newSet);
  };

  const handleExportUrls = () => {
    if (selectedUrls.size === 0) return;
    const urls = Array.from(selectedUrls);
    const content = urls.join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'subscribe_urls.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHosts = () => {
    if (selectedUrls.size === 0) return;
    const selectedItems = items.filter(item => selectedUrls.has(item.subscribeUrl));
    const hosts = selectedItems
      .map(item => item.host)
      .filter((h): h is string => !!h);
    const content = hosts.join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'subscribe_hosts.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const allSelected = items.length > 0 && selectedUrls.size === items.length;
  const someSelected = selectedUrls.size > 0 && selectedUrls.size < items.length;

  return (
    <div className="subscribe-view">
      <div className="subscribe-header">
        <div className="stat-cards">
          <div
            className={`stat-card stat-total ${availableFilter === null ? "active" : ""}`}
            onClick={() => setAvailableFilter(null)}
            style={{ cursor: "pointer" }}
          >
            <div className="stat-title">总计</div>
            <div className="stat-value">{summary.total}</div>
          </div>

          <div
            className={`stat-card stat-up ${availableFilter === 1 ? "active" : ""}`}
            onClick={() => setAvailableFilter(1)}
            style={{ cursor: "pointer" }}
          >
            <div className="stat-title">可用</div>
            <div className="stat-value">{summary.available}</div>
          </div>

          <div
            className={`stat-card stat-down ${availableFilter === 0 ? "active" : ""}`}
            onClick={() => setAvailableFilter(0)}
            style={{ cursor: "pointer" }}
          >
            <div className="stat-title">不可用</div>
            <div className="stat-value">{summary.unavailable}</div>
          </div>
        </div>

        <div className="search-wrapper">
          <button
            className="search-icon-btn"
            onClick={() => {
              setPage(1);
              void reload({
                available: availableFilter ?? undefined,
                search: search.trim() || undefined,
                page: 1,
                pageSize
              });
            }}
            title="搜索"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
          </button>
          <input
            className="search-input"
            placeholder="搜索订阅链接 / 来源 / 标签 / host"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setPage(1);
                void reload({
                  available: availableFilter ?? undefined,
                  search: search.trim() || undefined,
                  page: 1,
                  pageSize
                });
              }
            }}
          />
          <button
            className="btn btn-export"
            onClick={handleExportUrls}
            disabled={selectedUrls.size === 0}
            title={selectedUrls.size === 0 ? "请先选择记录" : "导出选中的订阅链接"}
          >
            导出链接
          </button>
          <button
            className="btn btn-export"
            onClick={handleExportHosts}
            disabled={selectedUrls.size === 0}
            title={selectedUrls.size === 0 ? "请先选择记录" : "导出选中的host"}
          >
            导出host
          </button>
        </div>
      </div>

      <div className="subscribe-content">
        <div className="subscribe-main">
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>
                    <input
                      type="checkbox"
                      checked={allSelected}
                      ref={input => {
                        if (input) input.indeterminate = someSelected;
                      }}
                      onChange={(e) => handleSelectAll(e.target.checked)}
                    />
                  </th>
                  <th style={{ width: 40 }}>序号</th>
                  <th style={{ width: "30%" }}>订阅链接</th>
                  <th style={{ width: 80 }}>捕获时间</th>
                  <th style={{ width: 70 }}>
                    <div className="th-filter-inline">
                      <select
                        className="th-select"
                        value={availableFilter ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setAvailableFilter(v === "" ? null : Number(v));
                        }}
                      >
                        <option value="">状态</option>
                        <option value="1">可用</option>
                        <option value="0">不可用</option>
                      </select>
                    </div>
                  </th>
                  <th style={{ width: 100 }}>Host</th>
                  <th style={{ width: 70 }}>来源</th>
                  <th style={{ width: 70 }}>标签</th>
                  <th style={{ width: 60 }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={9} className="empty-tip">
                      正在加载数据...
                    </td>
                  </tr>
                )}
                {!loading && error && (
                  <tr>
                    <td colSpan={9} className="empty-tip">
                      加载失败：{error}
                    </td>
                  </tr>
                )}
                {!loading && !error && items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="empty-tip">
                      暂无数据
                    </td>
                  </tr>
                )}
                {!loading &&
                  !error &&
                  items.map((item, index) => (
                    <tr key={item.subscribeUrl}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedUrls.has(item.subscribeUrl)}
                          onChange={(e) => handleSelectOne(item.subscribeUrl, e.target.checked)}
                        />
                      </td>
                      <td>{(page - 1) * pageSize + index + 1}</td>
                      <td className="mono subscribe-url-cell">
                        <span className="subscribe-url-text">{item.subscribeUrl}</span>
                      </td>
                      <td>{formatDate(item.captureTime)}</td>
                      <td>
                        {item.available === 1 ? (
                          <span className="status-badge status-up">可用</span>
                        ) : (
                          <span className="status-badge status-down">不可用</span>
                        )}
                      </td>
                      <td className="mono">{item.host || "-"}</td>
                      <td>
                        <div className="source-list">
                          {(() => {
                            try {
                              const sources = JSON.parse(item.source);
                              if (Array.isArray(sources)) {
                                return sources.map((s, i) => (
                                  <span key={i} className="source-badge">{s}</span>
                                ));
                              }
                              return <span className="source-badge">{item.source}</span>;
                            } catch {
                              return <span className="source-badge">{item.source}</span>;
                            }
                          })()}
                        </div>
                      </td>
                      <td>
                        <div className="tag-list">
                          {(() => {
                            if (!item.tag) return "-";
                            try {
                              const tags = JSON.parse(item.tag);
                              if (Array.isArray(tags) && tags.length > 0) {
                                return tags.map((t, i) => (
                                  <span key={i} className="tag-badge">{t}</span>
                                ));
                              }
                              return "-";
                            } catch {
                              return item.tag || "-";
                            }
                          })()}
                        </div>
                      </td>
                      <td>
                        <button
                          className="btn btn-sm"
                          onClick={() => handleShowDetail(item.subscribeUrl)}
                        >
                          详情
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <button
              className="btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              上一页
            </button>
            <span className="pagination-info">
              第 {page} / {totalPages} 页，共 {total} 条
            </span>
            <button
              className="btn"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              下一页
            </button>
          </div>
        </div>

        {detailOpen && (
          <aside className="detail-side-card animate">
            <div className="detail-side-header">
              <div className="detail-side-title">原始节点</div>
              <button className="btn" onClick={handleCloseDetail}>
                关闭
              </button>
            </div>
            <div className="detail-vertical">
              <div className="detail-vertical-section">
                <div style={{ fontWeight: 600, marginBottom: 8 }}>订阅链接</div>
                <div className="mono" style={{ fontSize: 12, wordBreak: "break-all", color: "#374151" }}>
                  {detailUrl}
                </div>
              </div>
              
              <div className="detail-vertical-section">
                <div style={{ fontWeight: 600, marginBottom: 8 }}>节点列表（共 {detailNodes.length} 个）</div>
                {detailLoading && <div className="empty-tip">加载中...</div>}
                {detailError && <div className="empty-tip">加载失败：{detailError}</div>}
                {!detailLoading && !detailError && detailNodes.length === 0 && (
                  <div className="empty-tip">该订阅链接下暂无节点数据</div>
                )}
                {!detailLoading && !detailError && detailNodes.map((node, idx) => (
                  <div key={node.hashCode} className="raw-node-item">
                    <div className="raw-node-header">
                      <span className="raw-node-index">{idx + 1}</span>
                      <span className="raw-node-domain">{node.domainName}</span>
                      <span className={`raw-node-status ${node.alive === 1 ? "up" : "down"}`}>
                        {node.alive === 1 ? "可用" : "不可用"}
                      </span>
                    </div>
                    <pre className="raw-node-content">{node.rawNode}</pre>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};

type ToolSection = "batch-test" | "export" | "analysis" | "trace" | "settings";

interface SpeedTestResult {
  index: number;
  rawNode: string;
  protocolType: string;
  latency: number | null;
  speed: number | null;
  alive: number;
  status: "pending" | "testing" | "done" | "error" | "invalid";
  errorMsg?: string;
}

const NODE_PATTERN = /^(vmess|vless|ss|ssr|trojan):\/\/[A-Za-z0-9+/=_-]+.*$/i;

const ToolsView: React.FC = () => {
  const [activeSection, setActiveSection] = useState<ToolSection>("batch-test");
  const [inputText, setInputText] = useState("");
  const [testResults, setTestResults] = useState<SpeedTestResult[]>([]);
  const [testing, setTesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [exportTab, setExportTab] = useState<"domains" | "ips" | "config">("domains");
  const [exportLoading, setExportLoading] = useState({ domains: false, ips: false, config: false });
  const [exportPreview, setExportPreview] = useState<{
    domains?: { domains: string[]; total: number; preview: string[] };
    ips?: { ips: string[]; total: number; preview: string[] };
    config?: { items: { ipPort: string; config: string }[]; total: number; preview: string[] };
  }>({});

  const handlePreviewDomains = async () => {
    setExportLoading(prev => ({ ...prev, domains: true }));
    try {
      const res = await fetch("/api/export/domains");
      if (res.ok) {
        const data = await res.json();
        setExportPreview(prev => ({ ...prev, domains: data }));
      }
    } finally {
      setExportLoading(prev => ({ ...prev, domains: false }));
    }
  };

  const handleExportDomains = () => {
    if (!exportPreview.domains) return;
    const content = exportPreview.domains.domains.join("\n");
    downloadFile(content, "domains.txt", "text/plain");
  };

  const handlePreviewIps = async () => {
    setExportLoading(prev => ({ ...prev, ips: true }));
    try {
      const res = await fetch("/api/export/ips");
      if (res.ok) {
        const data = await res.json();
        setExportPreview(prev => ({ ...prev, ips: data }));
      }
    } finally {
      setExportLoading(prev => ({ ...prev, ips: false }));
    }
  };

  const handleExportIps = () => {
    if (!exportPreview.ips) return;
    const content = exportPreview.ips.ips.join("\n");
    downloadFile(content, "ips.txt", "text/plain");
  };

  const handlePreviewConfig = async () => {
    setExportLoading(prev => ({ ...prev, config: true }));
    try {
      const res = await fetch("/api/export/config");
      if (res.ok) {
        const data = await res.json();
        setExportPreview(prev => ({ ...prev, config: data }));
      }
    } finally {
      setExportLoading(prev => ({ ...prev, config: false }));
    }
  };

  const handleExportConfig = () => {
    if (!exportPreview.config) return;
    const content = exportPreview.config.items.map(item => item.config).join("\n\n");
    downloadFile(content, "config.conf", "text/plain");
  };

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setInputText(content);
    };
    reader.readAsText(file);
  };

  const parseNodes = (text: string): string[] => {
    const lines = text.split("\n").map(line => line.trim()).filter(line => line.length > 0);
    return lines;
  };

  const detectProtocol = (rawNode: string): string => {
    const lower = rawNode.toLowerCase();
    if (lower.startsWith("vmess://")) return "vmess";
    if (lower.startsWith("vless://")) return "vless";
    if (lower.startsWith("ss://")) return "ss";
    if (lower.startsWith("ssr://")) return "ssr";
    if (lower.startsWith("trojan://")) return "trojan";
    return "unknown";
  };

  const validateNode = (rawNode: string): { valid: boolean; error?: string } => {
    if (!NODE_PATTERN.test(rawNode)) {
      return { valid: false, error: "格式不正确，需以 vmess://, vless://, ss://, ssr:// 或 trojan:// 开头" };
    }
    return { valid: true };
  };

  const handleBatchTest = async () => {
    setErrorMsg(null);
    const nodes = parseNodes(inputText);
    
    if (nodes.length === 0) {
      setErrorMsg("请输入节点信息");
      return;
    }

    if (nodes.length > 100) {
      setErrorMsg(`最多只能测试100个节点，当前输入了 ${nodes.length} 个节点`);
      return;
    }

    const results: SpeedTestResult[] = nodes.map((rawNode, index) => {
      const validation = validateNode(rawNode);
      const protocolType = detectProtocol(rawNode);
      
      return {
        index: index + 1,
        rawNode,
        protocolType,
        latency: null,
        speed: null,
        alive: 0,
        status: validation.valid ? "pending" as const : "invalid" as const,
        errorMsg: validation.error,
      };
    });

    setTestResults(results);
    setTesting(true);

    const validIndices = results
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.status !== "invalid")
      .map(({ i }) => i);

    for (const i of validIndices) {
      setTestResults(prev => {
        const next = [...prev];
        next[i] = { ...next[i], status: "testing" };
        return next;
      });

      try {
        const res = await fetch("/api/nodes/batch-speed-test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rawNode: results[i].rawNode }),
        });

        if (res.ok) {
          const data = await res.json();
          setTestResults(prev => {
            const next = [...prev];
            next[i] = {
              ...next[i],
              latency: data.latency,
              speed: data.speed,
              alive: data.alive,
              status: "done",
            };
            return next;
          });
        } else {
          setTestResults(prev => {
            const next = [...prev];
            next[i] = { ...next[i], status: "error", errorMsg: "测速失败" };
            return next;
          });
        }
      } catch {
        setTestResults(prev => {
          const next = [...prev];
          next[i] = { ...next[i], status: "error", errorMsg: "网络错误" };
          return next;
        });
      }
    }

    setTesting(false);
  };

  const protocolStats = useMemo(() => {
    const stats: Record<string, number> = { vmess: 0, vless: 0, ss: 0, ssr: 0, trojan: 0, unknown: 0 };
    testResults.forEach(r => {
      if (r.protocolType in stats) {
        stats[r.protocolType]++;
      }
    });
    return stats;
  }, [testResults]);

  const aliveStats = useMemo(() => {
    let available = 0;
    let unavailable = 0;
    let unknown = 0;
    testResults.forEach(r => {
      if (r.status === "done") {
        if (r.alive === 1) available++;
        else if (r.alive === -1) unavailable++;
      } else if (r.status === "invalid" || r.status === "error") {
        unknown++;
      }
    });
    return { available, unavailable, unknown };
  }, [testResults]);

  const totalNodes = testResults.length;
  const testedNodes = testResults.filter(r => r.status === "done").length;

  const sections = [
    { key: "batch-test" as const, label: "批量测速", icon: "⚡" },
    { key: "export" as const, label: "导出", icon: "📤" },
    { key: "analysis" as const, label: "分析", icon: "📊" },
    { key: "trace" as const, label: "节点回溯", icon: "🔍" },
    { key: "settings" as const, label: "设置", icon: "⚙️" },
  ];

  return (
    <div className="tools-view">
      <div className="tools-sidebar">
        {sections.map(section => (
          <button
            key={section.key}
            className={`tools-nav-btn ${activeSection === section.key ? "active" : ""}`}
            onClick={() => setActiveSection(section.key)}
          >
            <span className="tools-nav-icon">{section.icon}</span>
            <span className="tools-nav-label">{section.label}</span>
          </button>
        ))}
      </div>

      <div className="tools-content">
        {activeSection === "batch-test" && (
          <div className="section-batch-test">
            <h2 className="section-title">批量测速</h2>
            
            <div className="batch-test-input">
              <div className="input-actions">
                <label className="btn btn-import">
                  导入文本
                  <input
                    type="file"
                    accept=".txt,.csv"
                    onChange={handleFileImport}
                    style={{ display: "none" }}
                  />
                </label>
                <span className="input-hint">支持 txt, csv 格式，最多100个节点</span>
              </div>
              {errorMsg && (
                <div className="error-message">{errorMsg}</div>
              )}
              <textarea
                className="batch-textarea"
                placeholder="粘贴节点信息，每行一个节点..."
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  setErrorMsg(null);
                }}
                rows={10}
              />
              <div className="batch-actions">
                <button
                  className="btn btn-primary"
                  onClick={handleBatchTest}
                  disabled={testing || !inputText.trim()}
                >
                  {testing ? "测速中..." : "一键测速"}
                </button>
              </div>
            </div>

            {testResults.length > 0 && (
              <>
                <div className="stats-cards-row">
                  <div className="stat-card stat-total">
                    <div className="stat-title">总节点数</div>
                    <div className="stat-value">{totalNodes}</div>
                    <div className="stat-sub">
                      已测试: {testedNodes} / {totalNodes}
                    </div>
                  </div>
                  <div className="stat-card stat-protocol">
                    <div className="stat-title">协议分布</div>
                    <div className="protocol-stats-row">
                      {Object.entries(protocolStats).map(([proto, count]) => (
                        count > 0 && (
                          <div key={proto} className={`protocol-item protocol-${proto}`}>
                            <span className="protocol-label">{proto}</span>
                            <span className="protocol-count">{count}</span>
                          </div>
                        )
                      ))}
                    </div>
                  </div>
                  <div className="stat-card stat-alive">
                    <div className="stat-title">可用性统计</div>
                    <div className="alive-stats-row">
                      <div className="alive-item available">
                        <span className="alive-label">可用</span>
                        <span className="alive-count">{aliveStats.available}</span>
                      </div>
                      <div className="alive-item unavailable">
                        <span className="alive-label">不可用</span>
                        <span className="alive-count">{aliveStats.unavailable}</span>
                      </div>
                      <div className="alive-item unknown">
                        <span className="alive-label">未知</span>
                        <span className="alive-count">{aliveStats.unknown}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="results-table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ width: 60 }}>序号</th>
                        <th style={{ width: "70%" }}>节点信息</th>
                        <th style={{ width: "30%" }}>状态</th>
                      </tr>
                    </thead>
                    <tbody>
                      {testResults.map((result) => (
                        <tr key={result.index}>
                          <td>{result.index}</td>
                          <td className="mono raw-node-cell">
                            <span className="raw-node-text">{result.rawNode}</span>
                          </td>
                          <td>
                            {result.status === "pending" && <span className="status-text pending">等待中</span>}
                            {result.status === "testing" && (
                              <span className="status-text testing">
                                <span className="spin-icon">⏳</span> 测速中...
                              </span>
                            )}
                            {result.status === "invalid" && (
                              <span className="status-text invalid">{result.errorMsg || "格式不正确"}</span>
                            )}
                            {result.status === "error" && (
                              <span className="status-text error">{result.errorMsg || "测速失败"}</span>
                            )}
                            {result.status === "done" && (
                              <div className="result-status">
                                <div className="result-item">
                                  <span className="result-label">时延:</span>
                                  <span className="result-value">
                                    {result.latency != null ? `${result.latency} ms` : "-"}
                                  </span>
                                </div>
                                <div className="result-item">
                                  <span className="result-label">速度:</span>
                                  <span className="result-value">
                                    {result.speed != null ? `${result.speed} Mbps` : "-"}
                                  </span>
                                </div>
                                <div className="result-item">
                                  <span className="result-label">状态:</span>
                                  <span className={`result-value ${result.alive === 1 ? "alive-up" : "alive-down"}`}>
                                    {result.alive === 1 ? "可用" : "不可用"}
                                  </span>
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {activeSection === "export" && (
          <div className="section-export">
            <h2 className="section-title">导出</h2>
            
            <div className="export-tabs">
              <button 
                className={`export-tab ${exportTab === "domains" ? "active" : ""}`}
                onClick={() => setExportTab("domains")}
              >
                导出域名库
              </button>
              <button 
                className={`export-tab ${exportTab === "ips" ? "active" : ""}`}
                onClick={() => setExportTab("ips")}
              >
                导出IP库
              </button>
              <button 
                className={`export-tab ${exportTab === "config" ? "active" : ""}`}
                onClick={() => setExportTab("config")}
              >
                导出破解配置
              </button>
            </div>

            {exportTab === "domains" && (
              <div className="export-section">
                <div className="export-actions">
                  <button 
                    className="btn btn-primary"
                    onClick={handlePreviewDomains}
                    disabled={exportLoading.domains}
                  >
                    {exportLoading.domains ? "加载中..." : "预览域名库"}
                  </button>
                </div>
                
                {exportPreview.domains && (
                  <>
                    <div className="export-info">
                      共 {exportPreview.domains.total} 个域名（已去重）
                    </div>
                    <textarea
                      className="export-preview"
                      value={exportPreview.domains.preview.join("\n")}
                      readOnly
                      rows={12}
                    />
                    <div className="export-actions">
                      <button 
                        className="btn btn-success"
                        onClick={handleExportDomains}
                      >
                        确定导出
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {exportTab === "ips" && (
              <div className="export-section">
                <div className="export-actions">
                  <button 
                    className="btn btn-primary"
                    onClick={handlePreviewIps}
                    disabled={exportLoading.ips}
                  >
                    {exportLoading.ips ? "加载中..." : "预览IP库"}
                  </button>
                </div>
                
                {exportPreview.ips && (
                  <>
                    <div className="export-info">
                      共 {exportPreview.ips.total} 个IP（已去重）
                    </div>
                    <textarea
                      className="export-preview"
                      value={exportPreview.ips.preview.join("\n")}
                      readOnly
                      rows={12}
                    />
                    <div className="export-actions">
                      <button 
                        className="btn btn-success"
                        onClick={handleExportIps}
                      >
                        确定导出
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {exportTab === "config" && (
              <div className="export-section">
                <div className="export-actions">
                  <button 
                    className="btn btn-primary"
                    onClick={handlePreviewConfig}
                    disabled={exportLoading.config}
                  >
                    {exportLoading.config ? "加载中..." : "预览破解配置"}
                  </button>
                </div>
                
                {exportPreview.config && (
                  <>
                    <div className="export-info">
                      共 {exportPreview.config.total} 项配置
                    </div>
                    <textarea
                      className="export-preview"
                      value={exportPreview.config.preview.join("\n\n")}
                      readOnly
                      rows={15}
                    />
                    <div className="export-actions">
                      <button 
                        className="btn btn-success"
                        onClick={handleExportConfig}
                      >
                        确定导出
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {activeSection === "analysis" && (
          <div className="section-placeholder">
            <h2 className="section-title">分析</h2>
            <p className="placeholder-text">功能开发中...</p>
          </div>
        )}

        {activeSection === "trace" && (
          <div className="section-placeholder">
            <h2 className="section-title">节点回溯</h2>
            <p className="placeholder-text">功能开发中...</p>
          </div>
        )}

        {activeSection === "settings" && (
          <div className="section-placeholder">
            <h2 className="section-title">设置</h2>
            <p className="placeholder-text">功能开发中...</p>
          </div>
        )}
      </div>
    </div>
  );
};

const HomeView: React.FC<HomeProps> = ({
  nodes,
  meta,
  loading,
  error,
  onReload,
  detailHash,
  onSelectDetail,
  onCloseDetail
}) => {
  const [selectedHashes, setSelectedHashes] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [protocolFilters, setProtocolFilters] = useState<ProtocolType[]>([]);
  const [sourceFilters, setSourceFilters] = useState<SourceType[]>([]);
  const [captureRange, setCaptureRange] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [hoverStat, setHoverStat] = useState<null | "total" | "up" | "down" | "untested">(null);
  const prevDetailRef = React.useRef<string | null>(null);
  const [detailAnimateIn, setDetailAnimateIn] = useState(false);

  useEffect(() => {
    const prev = prevDetailRef.current;
    if (!prev && detailHash) {
      setDetailAnimateIn(true);
      const t = window.setTimeout(() => setDetailAnimateIn(false), 220);
      return () => window.clearTimeout(t);
    }
    prevDetailRef.current = detailHash;
  }, [detailHash]);

  useEffect(() => {
    void onReload({
      protocolTypes: protocolFilters,
      sources: sourceFilters,
      captureRange,
      search: search.trim() || undefined,
      page,
      pageSize
    });
  }, [protocolFilters, sourceFilters, captureRange, page]);

  useEffect(() => {
    setPage(1);
  }, [protocolFilters, sourceFilters, captureRange]);

  const filteredNodes = useMemo(() => {
    // 过滤逻辑全部交由后端处理，保证与关系一致
    return nodes;
  }, [nodes]);

  const total = meta?.total ?? filteredNodes.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const aliveSummary = meta?.aliveSummary ?? { up: 0, down: 0, untested: 0 };
  const protocolSummary = meta?.protocolSummary ?? {};
  const protocolSummaryByAlive = meta?.protocolSummaryByAlive ?? {
    up: {},
    down: {},
    untested: {}
  };

  const makeProtocolTooltipItems = (summary: Record<string, number>) => {
    const keys = ["vmess", "vless", "ss", "ssr", "trojan"];
    const totalCount = Math.max(1, keys.reduce((acc, k) => acc + (summary[k] ?? 0), 0));
    return keys.map((k) => {
      const c = summary[k] ?? 0;
      return { k, c, pct: (c / totalCount) * 100 };
    });
  };

  const protocolTooltipTotal = useMemo(() => makeProtocolTooltipItems(protocolSummary), [protocolSummary]);
  const protocolTooltipUp = useMemo(() => makeProtocolTooltipItems(protocolSummaryByAlive.up), [protocolSummaryByAlive.up]);
  const protocolTooltipDown = useMemo(() => makeProtocolTooltipItems(protocolSummaryByAlive.down), [protocolSummaryByAlive.down]);
  const protocolTooltipUntested = useMemo(
    () => makeProtocolTooltipItems(protocolSummaryByAlive.untested),
    [protocolSummaryByAlive.untested]
  );

  const allSelected =
    filteredNodes.length > 0 &&
    filteredNodes.every((n) => selectedHashes.has(n.hashCode));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedHashes(new Set());
    } else {
      setSelectedHashes(new Set(filteredNodes.map((n) => n.hashCode)));
    }
  };

  const toggleRow = (hash: string) => {
    setSelectedHashes((prev) => {
      const next = new Set(prev);
      if (next.has(hash)) {
        next.delete(hash);
      } else {
        next.add(hash);
      }
      return next;
    });
  };

  const [speedTesting, setSpeedTesting] = useState<string | null>(null);
  const [speedTestResults, setSpeedTestResults] = useState<Map<string, { latency: number | null; speed: number | null; alive: number; testTime: string }>>(new Map());

  const handleSpeedTest = async (hashCode: string, rawNode: string) => {
    setSpeedTesting(hashCode);
    try {
      const res = await fetch("/api/nodes/speed-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hashCode, rawNode }),
      });
      if (!res.ok) {
        throw new Error("测速失败");
      }
      const result = await res.json();
      setSpeedTestResults(prev => {
        const next = new Map(prev);
        next.set(hashCode, {
          latency: result.latency,
          speed: result.speed,
          alive: result.alive,
          testTime: result.testTime
        });
        return next;
      });
    } catch (e) {
      console.error("测速失败:", e);
    } finally {
      setSpeedTesting(null);
    }
  };

  const getNodeDisplayData = (node: VpnNode) => {
    const testResult = speedTestResults.get(node.hashCode);
    if (testResult) {
      return {
        latency: testResult.latency,
        speed: testResult.speed,
        alive: testResult.alive,
        testTime: testResult.testTime
      };
    }
    return {
      latency: node.latency,
      speed: node.speed,
      alive: node.alive,
      testTime: node.testTime
    };
  };

  const exportNodes = async () => {
    if (selectedHashes.size === 0) return;
    const hash_codes = Array.from(selectedHashes).join(",");
    const url = `/api/export/nodes?hash_codes=${encodeURIComponent(hash_codes)}`;
    const res = await fetch(url);
    if (!res.ok) return;
    const blob = await res.blob();
    const a = document.createElement("a");
    const objUrl = window.URL.createObjectURL(blob);
    a.href = objUrl;
    a.download = "vpn_nodes.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(objUrl);
  };

  return (
    <div className="card">
      <div className="home-topbar">
        <div className="stats-row">
        <div
          className="stat-card"
          onMouseEnter={() => setHoverStat("total")}
          onMouseLeave={() => setHoverStat(null)}
        >
          <div className="stat-title">总计</div>
          <div className="stat-value">{total}</div>
          {hoverStat === "total" && (
            <div className="stat-tooltip">
              <div className="stat-tooltip-title">协议分布（当前筛选）</div>
              {protocolTooltipTotal.map((it) => (
                <div key={it.k} className="stat-tooltip-row">
                  <span>{it.k}</span>
                  <span>
                    {it.c}（{it.pct.toFixed(1)}%）
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className="stat-card stat-up"
          onMouseEnter={() => setHoverStat("up")}
          onMouseLeave={() => setHoverStat(null)}
        >
          <div className="stat-title">可用</div>
          <div className="stat-value">{aliveSummary.up}</div>
          {hoverStat === "up" && (
            <div className="stat-tooltip">
              <div className="stat-tooltip-title">协议分布（当前可用节点）</div>
              {protocolTooltipUp.map((it) => (
                <div key={it.k} className="stat-tooltip-row">
                  <span>{it.k}</span>
                  <span>
                    {it.c}（{it.pct.toFixed(1)}%）
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className="stat-card stat-down"
          onMouseEnter={() => setHoverStat("down")}
          onMouseLeave={() => setHoverStat(null)}
        >
          <div className="stat-title">失活</div>
          <div className="stat-value">{aliveSummary.down}</div>
          {hoverStat === "down" && (
            <div className="stat-tooltip">
              <div className="stat-tooltip-title">协议分布（当前失活节点）</div>
              {protocolTooltipDown.map((it) => (
                <div key={it.k} className="stat-tooltip-row">
                  <span>{it.k}</span>
                  <span>
                    {it.c}（{it.pct.toFixed(1)}%）
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className="stat-card stat-untested"
          onMouseEnter={() => setHoverStat("untested")}
          onMouseLeave={() => setHoverStat(null)}
        >
          <div className="stat-title">最近未测试</div>
          <div className="stat-value">{aliveSummary.untested}</div>
          {hoverStat === "untested" && (
            <div className="stat-tooltip">
              <div className="stat-tooltip-title">协议分布（当前待测试节点）</div>
              {protocolTooltipUntested.map((it) => (
                <div key={it.k} className="stat-tooltip-row">
                  <span>{it.k}</span>
                  <span>
                    {it.c}（{it.pct.toFixed(1)}%）
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>

        <div className="toolbar compact">
          <div className="search-wrapper">
            <button
              className="search-icon-btn"
              onClick={() =>
                onReload({
                  protocolTypes: protocolFilters,
                  sources: sourceFilters,
                  captureRange,
                  search: search.trim() || undefined,
                  page: 1,
                  pageSize
                })
              }
              title="搜索"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
            </button>
            <input
              className="search-input"
              placeholder="搜索 Hash / 原始节点 / 域名 / SNI / Host / IP / 密码 / 域名标签"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  onReload({
                    protocolTypes: protocolFilters,
                    sources: sourceFilters,
                    captureRange,
                    search: search.trim() || undefined,
                    page: 1,
                    pageSize
                  });
                }
              }}
            />
          </div>
        </div>
      </div>

      <div className="filters-row">
        <div className="filter-card">
          <div className="filter-card-title">协议类型</div>
          <div className="filter-pill-row">
            <button
              type="button"
              className={
                "filter-pill " + (protocolFilters.length === 0 ? "active" : "")
              }
              onClick={() => setProtocolFilters([])}
            >
              全部
            </button>
            {PROTOCOL_OPTIONS.map((p) => {
              const isActive = protocolFilters.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  className={"filter-pill " + (isActive ? "active" : "")}
                  onClick={() => {
                    setProtocolFilters((prev) => {
                      if (prev.includes(p)) {
                        return prev.filter((x) => x !== p);
                      }
                      return [...prev, p];
                    });
                  }}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>

        <div className="filter-card">
          <div className="filter-card-title">来源</div>
          <div className="filter-pill-row">
            <button
              type="button"
              className={
                "filter-pill " + (sourceFilters.length === 0 ? "active" : "")
              }
              onClick={() => setSourceFilters([])}
            >
              全部
            </button>
            {SOURCE_OPTIONS.map((s) => {
              const isActive = sourceFilters.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  className={"filter-pill " + (isActive ? "active" : "")}
                  onClick={() => {
                    setSourceFilters((prev) => {
                      if (prev.includes(s)) return prev.filter((x) => x !== s);
                      return [...prev, s];
                    });
                  }}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <div className="filter-card narrow">
          <div className="filter-card-title">捕获时间</div>
          <div className="filter-pill-row">
            <button
              type="button"
              className={"filter-pill " + (captureRange === null ? "active" : "")}
              onClick={() => setCaptureRange(null)}
            >
              全部
            </button>
            <button
              type="button"
              className={"filter-pill " + (captureRange === 7 ? "active" : "")}
              onClick={() => setCaptureRange(7)}
            >
              近 7 天
            </button>
            <button
              type="button"
              className={"filter-pill " + (captureRange === 30 ? "active" : "")}
              onClick={() => setCaptureRange(30)}
            >
              近 30 天
            </button>
          </div>
        </div>

        <button
          className="btn btn-export"
          disabled={selectedHashes.size === 0}
          onClick={() => exportNodes()}
        >
          导出节点
        </button>
      </div>

      <div className={"table-with-detail" + (detailHash ? " show-detail" : "")}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th style={{ width: 32 }}>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th style={{ width: 60 }}>序号</th>
                <th>原始节点信息</th>
                <th style={{ width: 120 }}>来源</th>
                {!detailHash && <th style={{ width: 170 }}>捕获时间</th>}
                {!detailHash && <th style={{ width: 170 }}>最近测试时间</th>}
                <th style={{ width: 90 }}>最近概况</th>
                <th style={{ width: 80 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="empty-tip">
                    正在加载节点数据...
                  </td>
                </tr>
              )}
              {!loading && error && (
                <tr>
                  <td colSpan={8} className="empty-tip">
                    加载失败：{error}
                  </td>
                </tr>
              )}
              {!loading && !error && filteredNodes.length === 0 && (
                <tr>
                  <td colSpan={8} className="empty-tip">
                    暂无数据，或筛选条件下没有匹配的节点。
                  </td>
                </tr>
              )}
              {!loading &&
                !error &&
                filteredNodes.map((node, index) => (
                  <tr key={node.hashCode}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedHashes.has(node.hashCode)}
                        onChange={() => toggleRow(node.hashCode)}
                      />
                    </td>
                    <td>{(page - 1) * pageSize + index + 1}</td>
                    <td className="mono raw-node-cell">
                      <span className="raw-node-text">{node.rawNode}</span>
                      <div className="raw-node-tooltip">{node.rawNode}</div>
                    </td>
                    <td>
                      <div className="source-list">
                        {(() => {
                          try {
                            const sources = JSON.parse(node.source);
                            if (Array.isArray(sources)) {
                              return sources.map((s, i) => (
                                <span key={i} className="source-badge">{s}</span>
                              ));
                            }
                            return <span className="source-badge">{node.source}</span>;
                          } catch {
                            return <span className="source-badge">{node.source}</span>;
                          }
                        })()}
                      </div>
                    </td>
                  {!detailHash && <td>{formatDate(node.captureTime)}</td>}
                  {!detailHash && <td>{formatDate(getNodeDisplayData(node).testTime)}</td>}
                    <td>
                      <div className="overview-stack">
                        <div className="overview-row">
                          <span className="overview-icon">⏱</span>
                          <span>{getNodeDisplayData(node).latency != null ? `${getNodeDisplayData(node).latency} ms` : "-"}</span>
                        </div>
                        <div className="overview-row">
                          <span className="overview-icon">⚡</span>
                          <span>{getNodeDisplayData(node).speed != null ? `${getNodeDisplayData(node).speed} Mbps` : "-"}</span>
                        </div>
                        <div className="overview-row">
                          {getNodeDisplayData(node).alive === 1 && (
                            <>
                              <span className={"status-dot up"} />
                              <span>可用</span>
                            </>
                          )}
                          {getNodeDisplayData(node).alive === -1 && (
                            <>
                              <span className={"status-dot down"} />
                              <span>失活</span>
                            </>
                          )}
                          {getNodeDisplayData(node).alive === 0 && (
                            <>
                              <span className={"status-dot untested"} />
                              <span>待测试</span>
                            </>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="action-buttons-horizontal">
                        <button 
                          className="btn-icon" 
                          onClick={() => onSelectDetail(node.hashCode)}
                          title="详情"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10"></circle>
                            <line x1="12" y1="16" x2="12" y2="12"></line>
                            <line x1="12" y1="8" x2="12.01" y2="8"></line>
                          </svg>
                        </button>
                        <button
                          className="btn-icon btn-icon-speed"
                          onClick={() => handleSpeedTest(node.hashCode, node.rawNode)}
                          disabled={speedTesting === node.hashCode}
                          title={speedTesting === node.hashCode ? "测速中..." : "测速"}
                        >
                          {speedTesting === node.hashCode ? (
                            <svg className="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <line x1="12" y1="2" x2="12" y2="6"></line>
                              <line x1="12" y1="18" x2="12" y2="22"></line>
                              <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
                              <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
                              <line x1="2" y1="12" x2="6" y2="12"></line>
                              <line x1="18" y1="12" x2="22" y2="12"></line>
                              <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
                              <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
                            </svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
                            </svg>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {detailHash && <SideDetail hashCode={detailHash} onClose={onCloseDetail} animateIn={detailAnimateIn} />}
      </div>

      <div className="pagination">
        <button className="btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
          上一页
        </button>
        <div className="pagination-mid">
          <span>
            第 {page} / {totalPages} 页（共 {total} 条）
          </span>
          <label className="pagination-jump">
            跳转到
            <input
              className="pagination-input"
              type="number"
              min={1}
              max={totalPages}
              value={page}
              onChange={(e) => {
                const v = Number(e.target.value || 1);
                setPage(Math.min(totalPages, Math.max(1, v)));
              }}
            />
            页
          </label>
        </div>
        <button
          className="btn"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
        >
          下一页
        </button>
      </div>

      <button
        className="back-to-top"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        title="回到顶部"
      >
        ↑
      </button>
    </div>
  );
};

export const App: React.FC = () => {
  const [view, setView] = useState<View>("home");
  const [detailHash, setDetailHash] = useState<string | null>(null);
  const { nodes, meta, loading, error, reload } = useNodes();
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationLevel, setNotificationLevel] = useState<string | undefined>();
  const { items: systemMessages, unread, reload: reloadMessages, markAllRead } = useSystemMessages();

  useEffect(() => {
    reloadMessages({ since: Math.floor(Date.now() / 1000) - 3600 });
    const interval = setInterval(() => {
      reloadMessages({ since: Math.floor(Date.now() / 1000) - 3600 });
    }, 3600000);
    return () => clearInterval(interval);
  }, []);

  const handleNotificationClick = () => {
    setShowNotifications(!showNotifications);
    if (!showNotifications) {
      reloadMessages({ level: notificationLevel });
    }
  };

  const handleLevelChange = (level: string | undefined) => {
    setNotificationLevel(level);
    reloadMessages({ level });
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-title">VPN 节点存活系统</div>
        <nav className="app-nav">
          <button
            className={`app-nav-button ${view === "home" ? "active" : ""}`}
            onClick={() => setView("home")}
          >
            首页
          </button>
          <button
            className={`app-nav-button ${view === "analysis" ? "active" : ""}`}
            onClick={() => setView("analysis")}
          >
            订阅链接页
          </button>
          <button
            className={`app-nav-button ${view === "tools" ? "active" : ""}`}
            onClick={() => setView("tools")}
          >
            工具页
          </button>
        </nav>
      </header>
      <main className="app-main">
        <div className="app-main-inner">
          <div className="notification-container">
            <button className="notification-bell" onClick={handleNotificationClick}>
              🔔
              {unread > 0 && <span className="notification-badge">{unread > 99 ? "99+" : unread}</span>}
            </button>
            {showNotifications && (
              <div className="notification-panel">
                <div className="notification-header">
                  <span>系统消息</span>
                  {unread > 0 && <button className="mark-read-btn" onClick={markAllRead}>全部已读</button>}
                </div>
                <div className="notification-filters">
                  <button
                    className={`filter-btn ${!notificationLevel ? "active" : ""}`}
                    onClick={() => handleLevelChange(undefined)}
                  >
                    全部
                  </button>
                  <button
                    className={`filter-btn ${notificationLevel === "error" ? "active" : ""}`}
                    onClick={() => handleLevelChange("error")}
                  >
                    错误
                  </button>
                  <button
                    className={`filter-btn ${notificationLevel === "warning" ? "active" : ""}`}
                    onClick={() => handleLevelChange("warning")}
                  >
                    警告
                  </button>
                  <button
                    className={`filter-btn ${notificationLevel === "info" ? "active" : ""}`}
                    onClick={() => handleLevelChange("info")}
                  >
                    信息
                  </button>
                </div>
                <div className="notification-list">
                  {systemMessages.length === 0 ? (
                    <div className="notification-empty">暂无消息</div>
                  ) : (
                    systemMessages.map(msg => (
                      <div key={msg.id} className={`notification-item notification-${msg.level}`}>
                        <div className="notification-item-header">
                          <span className={`notification-level notification-level-${msg.level}`}>
                            {msg.level === "error" ? "错误" : msg.level === "warning" ? "警告" : "信息"}
                          </span>
                          <span className="notification-time">
                            {new Date(msg.ts).toLocaleString("zh-CN")}
                          </span>
                        </div>
                        <div className="notification-content">{msg.content}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          {view === "home" && (
            <>
              <HomeView
                nodes={nodes}
                meta={meta}
                loading={loading}
                error={error}
                onReload={reload}
                detailHash={detailHash}
                onSelectDetail={(hash) => setDetailHash(hash)}
                onCloseDetail={() => setDetailHash(null)}
              />
            </>
          )}
          {view === "analysis" && <SubscribeView />}
          {view === "tools" && <ToolsView />}
        </div>
      </main>
    </div>
  );
};

