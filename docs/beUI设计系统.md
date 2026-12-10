# beUI 设计系统接入说明

本文说明本项目的界面为什么没有 `beui` 依赖、令牌从哪来，以及如何与 `harbor/` 示例站保持一致。

## 结论

**beUI Pro 不是 npm 包，`@harbor/` 也没有安装它。** Harbor 示例站使用的是站点自带的 beUI Pro 主题，由 Tailwind v4 编译成一份静态 CSS，随源码一起提交。因此本项目同样不需要 `npm install beui`，而是把同一套设计令牌作为本地 CSS 资产接入。

## Harbor 是怎么配置的

| 项 | 事实 |
| --- | --- |
| `harbor/package.json` | 运行依赖只有 `next`、`react`、`react-dom`、`lucide-react`、`motion`；没有任何 `beui` 包 |
| Tailwind 依赖 | `tailwindcss@4.3.3`、`@tailwindcss/turbopack@4.3.3` 仅作为 devDependency 存在 |
| 构建管线 | 没有 `postcss.config.*`，`globals.css` 里也没有 `@import "tailwindcss"`，Tailwind 实际未参与构建 |
| 样式来源 | `harbor/src/app/globals.css`（61 行压缩后的编译产物）：`:root` 设计令牌 + preflight + 工具类 |
| 原始素材 | `harbor/docs/research/…/original-compiled.css` 保存了从案例站抓取的编译 CSS |

也就是说，Harbor 的做法是 **vendor 一份编译后的 beUI CSS**，而不是把组件库装进 `node_modules`。

## 本项目的接入方式

```
src/app/layout.tsx
├─ globals.css        既有业务样式（5k+ 行，保持不动）
├─ beui-tokens.css    beUI 令牌层（本项目从 Harbor 编译产物中提取）
└─ harbor-theme.css   在 globals.css 之上的组件皮肤
```

- **`src/app/beui-tokens.css`**：等价于 Harbor `globals.css` 里的 `:root` 令牌层。包含语义色板、字号/字重、圆角、间距、容器宽度、动效、暗色主题，以及自托管 Inter 字体（字体文件在 `public/fonts/`）。
- **`src/app/harbor-theme.css`**：不改写业务组件，只在既有 `globals.css` 之上重绘侧栏、页面标题、卡片、表格、弹窗、登录页等；并把项目原有的变量名（`--text-strong`、`--divider`、`--radius-card` 等）映射到 beUI 令牌。
- 没有整份引入 Harbor 的编译 CSS：它包含 Tailwind preflight 与全量工具类，会重置本项目既有样式；只取令牌层即可获得一致的色板、字号与圆角。

## 关键令牌

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--background` / `--surface` | `#fff` / `#f8f8f7` | 页面底色 / 卡片、侧栏底色 |
| `--foreground` | `#333` | 正文与标题 |
| `--muted` / `--muted-foreground` | `#f1f1f0` / `#777` | 次级底色 / 说明文字 |
| `--border` / `--border-strong` | `#e8e8e6` / `#d4d4d1` | 描边 / hover 描边 |
| `--primary` / `--primary-soft` | `#0077e6` / `#e6f1fd` | 主操作 / 选中态 |
| `--success` / `--success-soft` | `#15b042` / `#caface` | 成功状态 |
| `--warning` / `--warning-soft` | `#c27a06` / `#fdf1d8` | 警告状态 |
| `--destructive` / `--destructive-soft` | `#e5484d` / `#fdecec` | 危险操作 |
| `--radius-md` | `6px` | 菜单项、标签内小元素 |
| `--radius-lg` | `10px` | 按钮、输入框、导航项、分段控件 |
| `--radius-xl` | `14px` | 卡片、表格容器、弹窗、下拉面板 |
| `--radius-2xl` | `16px` | 登录页展板等大容器 |
| `--text-label` | `13px/16px` | 控件标签、表格表头 |
| `--text-title` | `16px/20px` | 卡片标题 |
| `--spacing` | `0.25rem` | 4px 基准间距 |
| `--container-7xl` | `80rem` | beUI 容器令牌；当前内容区不设宽度上限，铺满可用区域 |

## 使用规则

- 颜色只用语义令牌，不在组件里写十六进制值；需要新颜色时先补令牌。
- 内容区铺满可用宽度（仅保留 24px 内边距），卡片网格按 `minmax(280px, 1fr)` 自动增列。
- 控件统一 32px 高、`var(--radius-lg)`；卡片统一 `var(--radius-xl)`。
- 字体优先 `var(--font-inter)`，中文回退到苹方/微软雅黑；正文保留 14/22 的中文行高，控件与表格使用 12–13px。
- 暗色主题令牌已按 beUI 定义在 `:root[data-theme="dark"]`，当前项目默认浅色，接入切换时无需再补色板。

## 如何升级

1. 从 Harbor 重新取 `src/app/globals.css` 中的 `:root` / `:root[data-theme=dark]` 段落。
2. 更新 `src/app/beui-tokens.css` 中对应的令牌值，保持令牌名不变。
3. 若 beUI 调整了圆角/字号规则，同步检查 `harbor-theme.css` 里引用 `var(--radius-*)` 的组件，不要改回硬编码像素。