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
              <div className="detail-vertical-value">{node.name}</div>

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
                <th style={{ width: 190 }}>最近概况</th>
                <th style={{ width: 90 }}>操作</th>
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
                  {!detailHash && <td>{formatDate(node.testTime)}</td>}
                    <td>
                      <div className="overview-stack">
                        <div className="overview-row">
                          <span className="overview-icon">⏱</span>
                          <span>{node.latency != null ? `${node.latency} ms` : "-"}</span>
                        </div>
                        <div className="overview-row">
                          <span className="overview-icon">⚡</span>
                          <span>{node.speed != null ? `${node.speed} Mbps` : "-"}</span>
                        </div>
                        <div className="overview-row">
                          {node.alive === 1 && (
                            <>
                              <span className={"status-dot up"} />
                              <span>可用</span>
                            </>
                          )}
                          {node.alive === -1 && (
                            <>
                              <span className={"status-dot down"} />
                              <span>失活</span>
                            </>
                          )}
                          {node.alive === 0 && (
                            <>
                              <span className={"status-dot untested"} />
                              <span>待测试</span>
                            </>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <button className="btn" onClick={() => onSelectDetail(node.hashCode)}>
                        详情
                      </button>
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
            分析页
          </button>
        </nav>
      </header>
      <main className="app-main">
        <div className="app-main-inner">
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
          {view === "analysis" && (
            <div className="analysis-placeholder">
              分析页占位：后续可以接入折线图、饼图等统计分析组件（例如按天的存活率趋势、不同来源节点占比等）。
              目前先预留入口和布局，方便后续扩展。
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

