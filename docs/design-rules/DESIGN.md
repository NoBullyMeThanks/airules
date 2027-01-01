---
status: template # template = 空白母版 | locked = 已锁定生效
project: "<项目名称>"
mode: "<light | dark | dual>"
target: "<web | landing | desktop>"
source: "<自研定义 | 基于某社区 DESIGN.md 裁剪>"
token_source: "<代码 Token 唯一事实源路径，如 src/styles/tokens.css 或 tailwind.config.ts；未建立填 none>"
ui_components: "<基础 UI 组件目录，如 src/components/ui/；未建立填 none>"
min_viewport: "<最小验收视口宽度，如 390px；不适用填 none>"
breakpoints: "<主要响应式断点，如 640px / 1024px；不适用填 none>"
---

# 项目视觉设计系统参数表 (DESIGN.md)

> 通用审美、交互五态、异常态与可读性底线见 [01-core-ui-rules.md](./01-core-ui-rules.md)；对齐、间距分组、状态组合与反馈归属的判断见 [03-visual-judgment.md](./03-visual-judgment.md)；本文档**只声明本项目专属 Token、组件规格与验收基线**。未锁定时停机确认见 [AGENTS.md](../../AGENTS.md) 硬规则第 1 条。接入与维护遵守 3 条约定：
> 1. **裁剪至 100–200 行**：复用外部 `DESIGN.md` 时剥离原品牌名与营销文案，单色模式删去未用列；用于桌面/中后台时按 [02-desktop-app-rules.md](./02-desktop-app-rules.md) 或 `01` 紧凑档位收紧大留白与大字号；
> 2. **补齐中文回退**：无衬线栈在 `sans-serif` 前含 `"PingFang SC", "Microsoft YaHei"`（衬线栈在 `serif` 前含 `"Songti SC", "Noto Serif SC"`）；
> 3. **代码 Token 单一事实源**：建立 `token_source` 后，变量名与最终取值以代码为准，改变量须同步回写本文档。

## 1. 视觉定位

- **一句话气质**：`<例如：克制冷静的暗色工程师工作台，高密度微边框与单一低饱和蓝紫焦点>`
- **视觉关键词**：`<3–5 个词，例如：冷静 / 克制 / 精密 / 微边框 / 紧凑>`
- **表面哲学**：`<浅色画布衬纯白卡片 | 深色明度阶梯配微弱高光描边 | 暖纸感编辑排版>`

## 2. 色彩系统 (Color Tokens)

### 2.1 画布与表面阶梯

| Token | 浅色模式 (Light) | 深色模式 (Dark) | 用途 |
| :--- | :--- | :--- | :--- |
| `--color-canvas` | `<#F7F8FA>` | `<#0D0E11>` | 页面最底层画布 |
| `--color-surface-1` | `<#FFFFFF>` | `<#14161B>` | 一级卡片、侧边栏、主容器 |
| `--color-surface-2` | `<#F2F4F7>` | `<#1C1F26>` | 嵌套容器、次级面板、悬停/选中底色 |
| `--color-surface-elevated` | `<#FFFFFF>` | `<#232730>` | 弹窗、下拉菜单、浮层 |

### 2.2 文字层级与边界

| Token | 浅色模式 (Light) | 深色模式 (Dark) | 用途 |
| :--- | :--- | :--- | :--- |
| `--color-ink-primary` | `<#111827>` | `<#F3F4F6>` | 主标题、核心数据、强正文 |
| `--color-ink-secondary` | `<#4B5563>` | `<#A5AEBC>` | 常规正文、表单标签 |
| `--color-ink-muted` | `<#5B6472>` | `<#8B94A2>` | 辅助说明、占位符、时间戳（≥ 4.5:1） |
| `--color-border-subtle` | `<rgba(17,24,39,0.08)>` | `<rgba(255,255,255,0.08)>` | 结构微边框与分割线（暗色 6%–12% 白） |
| `--color-border-control` | `<rgba(17,24,39,0.14)>` | `<rgba(255,255,255,0.14)>` | 输入框、下拉与次级按钮常态细边框（浅色可辅以极轻投影或微底色差） |
| `--color-border-strong` | `<rgba(17,24,39,0.48)>` | `<rgba(255,255,255,0.36)>` | 控件悬停描边、高对比强调边界（≥ 3:1） |

### 2.3 品牌强调色与语义状态色

| Token | 浅色模式 (Light) | 深色模式 (Dark) | 用途 |
| :--- | :--- | :--- | :--- |
| `--color-primary` | `<#2563EB>` | `<#60A5FA>` | 唯一主按钮、关键选中态、核心链接 |
| `--color-primary-hover` | `<#1D4ED8>` | `<#93C5FD>` | 主按钮悬停态 |
| `--color-primary-active` | `<#1E40AF>` | `<#3B82F6>` | 主按钮按压态 |
| `--color-on-primary` | `<#FFFFFF>` | `<#0D0E11>` | 主色背景上的文字/图标色 |
| `--color-focus-ring` | `<rgba(37,99,235,0.35)>` | `<rgba(96,165,250,0.45)>` | `:focus-visible` 柔光晕（配 `--color-primary` 实色轮廓） |
| `--color-success` | `<#15803D>` | `<#4ADE80>` | 成功状态 |
| `--color-warning` | `<#B45309>` | `<#FBBF24>` | 警告状态 |
| `--color-danger` | `<#C81E1E>` | `<#F87171>` | 错误/破坏性操作 |
| `--color-info` | `<#0369A1>` | `<#38BDF8>` | 提示信息 |

## 3. 排版与字体栈 (Typography)

```css
--font-sans: "<主西文字体>", "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
--font-display: "<标题字体或同 --font-sans>", "PingFang SC", "Microsoft YaHei", sans-serif;
--font-mono: "<等宽字体>", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, "PingFang SC", "Microsoft YaHei", monospace;
```

| 层级 | 字号 / 行高 | 字重 | 字距 | 场景 |
| :--- | :--- | :--- | :--- | :--- |
| `display` | `<32px / 1.2>` | `<600>` | `<-0.02em>` | 页面主视觉标题（桌面/后台可收紧至 `20–24px`） |
| `heading-1` | `<22px / 1.3>` | `<600>` | `<-0.015em>` | 页面与模块主标题 |
| `heading-2` | `<16px / 1.4>` | `<600>` | `<0>` | 卡片、分组、弹窗标题 |
| `body` | `<14px / 1.55>` | `<400>` | `<0>` | 常规正文、表单、列表 |
| `body-sm` | `<13px / 1.5>` | `<400>` | `<0>` | 表格单元格、紧凑面板 |
| `caption` | `<12px / 1.4>` | `<500>` | `<0>` | 辅助说明、标签、时间戳、表头 |

## 4. 空间、圆角、阴影、动效与响应式参数

- **响应式验收基线**：顶部 `min_viewport` 与 `breakpoints` 是真实渲染核对的最小宽度与主要断点；不适用时填 `none`，未确定前不要锁定模板。
- **间距基准**：`<4px>` 步进（常用 `4 / 8 / 12 / 16 / 24 / 32px`；桌面/高密度区优先 `8 / 12 / 16px`）。
- **圆角阶梯**：`--radius-xs: <4px>`（徽章/标签）｜`--radius-sm: <6px>`（按钮/输入框/列表项）｜`--radius-md: <8px>`（卡片/下拉）｜`--radius-lg: <12px>`（弹窗/抽屉/主面板）。
- **阴影**：常规卡片 `<1px solid var(--color-border-subtle) + 极轻投影或纯明度差>`；浮层 `--shadow-elevated: <浅色 0 8px 24px rgba(0,0,0,0.12) | 深色 0 8px 24px rgba(0,0,0,0.45)>`（暗色辅以 `1px` 微高光描边）。
- **动效**：时长 `<Web 120–200ms | 桌面 80–150ms>`；缓动 `cubic-bezier(0.2, 0, 0, 1)` 或 `ease-out`。

## 5. 组件规格与选型

- **按钮**：`Primary`（实心 `--color-primary` + `--color-on-primary`，非必选项，设置页等即时生效视图不硬凑）、`Secondary`（表面底 + `1px` `--color-border-control`，悬停切 `--color-border-strong`）、`Ghost`（透明底、悬停 `--color-surface-2`）；高度 `<Web 36–40px | 桌面 28–32px>`。
- **输入框与卡片**：输入框与自定义下拉采用 `--radius-sm` + `1px` `--color-border-control`（浅色可辅以微投影或微底色差，避免裸露原生粗框与默认箭头）、聚焦 `--color-primary` + `--color-focus-ring`、错误 `--color-danger` + 内联说明；卡片内边距 `<Web 16–24px | 桌面 12–16px>`。
- **选中态与图标**：全局统一选中高亮语言 `<中性微底色 / 左侧细强调条 / 主色文字>`；唯一指定图标库 `<Lucide / Heroicons / Phosphor>`，统一线宽 `<1.5px>`。

## 6. 项目风格护栏 (Do's & Don'ts)

- **Do**：`<例如：始终以中性画布和微边框承载信息，主色仅落在核心 CTA 与当前选中态>`
- **Don't**：`<例如：禁止紫蓝霓虹渐变背景、禁止装饰性圆点堆砌、禁止单页引入未声明色值或第二套图标库>`
