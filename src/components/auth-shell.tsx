"use client";

import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { Eye, FolderKanban, Share2, UsersRound } from "lucide-react";

type ShowcaseTab = "recent" | "shared" | "public";

type ShowcaseRow = {
  name: string;
  category: string;
  meta: { kind: "view" | "share" | "member"; label: string };
};

const showcaseTabs: Array<{ id: ShowcaseTab; label: string; count: string; description: string; rows: ShowcaseRow[] }> = [
  {
    id: "recent",
    label: "最近更新",
    count: "5 个原型",
    description: "统一管理原型版本与访问入口，让评审、演示和协作更顺畅。",
    rows: [
      { name: "客户协作工作台", category: "协作工具", meta: { kind: "view", label: "295" } },
      { name: "商品运营管理台", category: "商业产品", meta: { kind: "share", label: "已共享" } },
      { name: "数据分析驾驶舱", category: "数据产品", meta: { kind: "view", label: "174" } },
    ],
  },
  {
    id: "shared",
    label: "团队共享",
    count: "3 个协作组",
    description: "按团队共享原型，成员与协作进度一目了然。",
    rows: [
      { name: "客服工作台", category: "协作工具", meta: { kind: "member", label: "12 人" } },
      { name: "商品运营管理台", category: "商业产品", meta: { kind: "member", label: "8 人" } },
      { name: "数据分析驾驶舱", category: "数据产品", meta: { kind: "member", label: "5 人" } },
    ],
  },
  {
    id: "public",
    label: "公开广场",
    count: "128 次访问",
    description: "公开分享原型，用链接即可演示并收集反馈。",
    rows: [
      { name: "客户协作工作台", category: "协作工具", meta: { kind: "view", label: "295" } },
      { name: "具身智能中台", category: "产品中心", meta: { kind: "view", label: "86" } },
      { name: "数据分析驾驶舱", category: "数据产品", meta: { kind: "view", label: "174" } },
    ],
  },
];

function RowMeta({ meta }: { meta: ShowcaseRow["meta"] }) {
  const icon = meta.kind === "view" ? <Eye size={13} /> : meta.kind === "share" ? <Share2 size={13} /> : <UsersRound size={13} />;
  return <i className={meta.kind === "share" ? "is-share" : ""}>{icon}{meta.label}</i>;
}

function SignalIcon() {
  return (
    <svg className="auth-preview-signal" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="4.75" cy="8" r="2.25" fill="currentColor" />
      <path d="M8.5 4.75a4.6 4.6 0 0 1 0 6.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M11.25 2.5a8.2 8.2 0 0 1 0 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.5" />
    </svg>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("recent");
  const [paused, setPaused] = useState(false);
  const tab = showcaseTabs.find((item) => item.id === activeTab) ?? showcaseTabs[0];

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => {
      setActiveTab((current) => {
        const index = showcaseTabs.findIndex((item) => item.id === current);
        return showcaseTabs[(index + 1) % showcaseTabs.length].id;
      });
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [activeTab, paused]);

  function moveTab(event: React.KeyboardEvent<HTMLButtonElement>, id: ShowcaseTab) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = showcaseTabs.findIndex((item) => item.id === id);
    const offset = event.key === "ArrowRight" ? 1 : showcaseTabs.length - 1;
    const next = showcaseTabs[(index + offset) % showcaseTabs.length];
    setActiveTab(next.id);
    document.getElementById(`showcase-tab-${next.id}`)?.focus();
  }

  return (
    <div className="auth-layout">
      <main className="auth-main">
        <Brand />
        <div className="auth-centre">
          <section className="auth-panel">{children}</section>
        </div>
        <p className="auth-foot">面向产品团队的 HTML 原型资产库</p>
      </main>
      <aside
        className="auth-showcase"
        aria-label="产品预览"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
      >
        <div className="auth-showcase-inner">
          <div className="auth-showcase-copy">
            <span className="auth-eyebrow">产品原型工作区</span>
            <h2>集中托管、预览和分享产品原型</h2>
            <p key={activeTab} className="auth-showcase-desc">{tab.description}</p>
          </div>
          <div
            className="auth-workspace-preview"
            id="auth-showcase-panel"
            role="tabpanel"
            aria-labelledby={`showcase-tab-${activeTab}`}
          >
            <div className="auth-preview-head">
              <span className="auth-preview-title"><SignalIcon /><b>{tab.label}</b></span>
              <small>{tab.count}</small>
            </div>
            <div className="auth-preview-body">
              {tab.rows.map((row, index) => (
                <div
                  className="auth-preview-row"
                  key={`${activeTab}-${row.name}`}
                  style={{ "--row-index": index } as React.CSSProperties}
                >
                  <span className="auth-preview-icon"><FolderKanban size={14} /></span>
                  <span className="auth-preview-text"><b>{row.name}</b><small>{row.category}</small></span>
                  <RowMeta meta={row.meta} />
                </div>
              ))}
            </div>
          </div>
          <div className="auth-showcase-tabs" role="tablist" aria-label="预览内容">
            {showcaseTabs.map((item) => (
              <button
                key={item.id}
                id={`showcase-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={activeTab === item.id}
                aria-controls="auth-showcase-panel"
                tabIndex={activeTab === item.id ? 0 : -1}
                className={activeTab === item.id ? "is-active" : ""}
                onClick={() => setActiveTab(item.id)}
                onKeyDown={(event) => moveTab(event, item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
