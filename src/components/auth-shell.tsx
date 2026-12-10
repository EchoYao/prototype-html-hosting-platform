import { Brand } from "@/components/brand";
import { Eye, FolderKanban, Share2 } from "lucide-react";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-layout">
      <main className="auth-main">
        <Brand />
        <div className="auth-centre">
          <section className="auth-panel">{children}</section>
        </div>
        <p className="auth-foot">面向产品团队的 HTML 原型资产库</p>
      </main>
      <aside className="auth-showcase" aria-hidden="true">
        <div className="auth-showcase-inner">
          <div className="auth-showcase-copy">
            <span className="auth-eyebrow">产品原型工作区</span>
            <h2>集中托管、预览和分享产品原型</h2>
            <p>统一管理原型版本与访问入口，让评审、演示和协作更顺畅。</p>
          </div>
          <div className="auth-workspace-preview">
            <div className="auth-preview-head">
              <span>最近更新</span>
              <small>5 个原型</small>
            </div>
            <div className="auth-preview-row">
              <FolderKanban size={18} />
              <span><b>客户协作工作台</b><small>协作工具</small></span>
              <i><Eye size={13} />295</i>
            </div>
            <div className="auth-preview-row">
              <FolderKanban size={18} />
              <span><b>商品运营管理台</b><small>商业产品</small></span>
              <i><Share2 size={13} />已共享</i>
            </div>
            <div className="auth-preview-row">
              <FolderKanban size={18} />
              <span><b>数据分析驾驶舱</b><small>数据产品</small></span>
              <i><Eye size={13} />174</i>
            </div>
          </div>
          <div className="auth-showcase-tabs">
            <span className="is-active">最近更新</span>
            <span>团队共享</span>
            <span>公开广场</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
