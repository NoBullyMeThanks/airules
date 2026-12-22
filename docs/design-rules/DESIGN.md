---
status: template # 空白模板状态（不作为项目规范生效）；冷启动填写完成或替换为精简后的外部 DESIGN.md 时均改为 locked
project: "<项目名称>"
mode: "<light | dark | dual>" # 主视觉模式：浅色 / 深色 / 双模
target: "<web | landing | desktop>" # 主要端形态：常规 Web / 宣传官网 / 桌面端软件
source: "<自研定义 | 基于某社区 DESIGN.md 裁剪>"
---

# 项目视觉设计系统规范 (DESIGN.md)

> **冷启动与外部 `DESIGN.md` 接入协议**：本文件默认以 `status: template`（空白母版）提供，不作为既有规范生效。若仓库尚未建立既有 Design Token，编写首个正式界面前须填写本模板（锁定所有 `<...>` 占位符）或替换为精简后的外部 `DESIGN.md`，并将顶部 `status` 改为 `locked`；锁定后全项目严格复用，严禁单页漂移。复用外部 `DESIGN.md` 时须遵守 3 条约定：
> 1. **剥离残留并裁剪至约 100–200 行**：删去原产品品牌名、特定营销导航和大段营销文案，仅保留核心色板、表面阶梯、字体栈、间距圆角、核心组件与风格护栏；
> 2. **补齐中文回退**：在无衬线字体栈的 `sans-serif` 之前补充 `"PingFang SC", "Microsoft YaHei"`（衬线栈在 `serif` 前补充 `"Songti SC", "Noto Serif SC"`），防止 Windows 端回退宋体；
> 3. **官网模板不撑散工具密度**：用于桌面端或高密度中后台时仅继承色彩、明度阶梯、圆角与字体气质，大留白与超大字号按 [02-desktop-app-rules.md](./02-desktop-app-rules.md) 或 [01-core-ui-rules.md](./01-core-ui-rules.md) 紧凑档位收紧。

## 1. 视觉定位与氛围

- **一句话气质**：`<例如：克制冷静的暗色工程师工作台，高密度微边框与单一低饱和蓝紫焦点>`
- **视觉关键词**：`<3–5 个词，例如：冷静 / 克制 / 精密 / 微边框 / 紧凑>`
- **表面哲学**：`<浅色画布衬纯白卡片 | 深色明度阶梯配微弱高光描边 | 暖纸感编辑排版>`

## 2. 色彩系统 (Color Tokens)

> 单页品牌强调色控制在 1–2 种以内；正文与核心控件文字严格满足 WCAG AA（≥ 4.5:1），大标题/图标/输入框边界 ≥ 3:1。若项目仅单一视觉模式（`mode: "light"` 或 `"dark"`），锁定时可直接删去未用模式列以保持精简。

### 2.1 画布与表面阶梯

| Token | 浅色模式 (Light) | 深色模式 (Dark) | 用途说明 |
| :--- | :--- | :--- | :--- |
| `--color-canvas` | `<#F7F8FA>` | `<#0D0E11>` | 页面最底层画布背景 |
| `--color-surface-1` | `<#FFFFFF>` | `<#14161B>` | 一级卡片、侧边栏、主容器表面 |
| `--color-surface-2` | `<#F2F4F7>` | `<#1C1F26>` | 嵌套容器、次级面板、悬停/选中底色 |
| `--color-surface-elevated` | `<#FFFFFF>` | `<#232730>` | 弹窗、下拉菜单、浮层表面 |

### 2.2 文字层级与边界

| Token | 浅色模式 (Light) | 深色模式 (Dark) | 用途说明 |
| :--- | :--- | :--- | :--- |
| `--color-ink-primary` | `<#111827>` | `<#F3F4F6>` | 主标题、核心数据、强正文 |
| `--color-ink-secondary` | `<#4B5563>` | `<#A5AEBC>` | 常规正文、表单标签 |
| `--color-ink-muted` | `<#5B6472>` | `<#8B94A2>` | 辅助说明、占位符、次要时间戳（确保在各级表面 ≥ 4.5:1） |
| `--color-border-subtle` | `<rgba(17,24,39,0.08)>` | `<rgba(255,255,255,0.08)>` | 容器微边框、面板分割线（暗色 6%–12% 白，仅用于结构分隔） |
| `--color-border-strong` | `<rgba(17,24,39,0.48)>` | `<rgba(255,255,255,0.36)>` | 输入框边界、悬停描边、高亮分界（确保非文本对比度 ≥ 3:1） |

### 2.3 品牌强调色与语义状态色

| Token | 浅色模式 (Light) | 深色模式 (Dark) | 用途说明 |
| :--- | :--- | :--- | :--- |
| `--color-primary` | `<#2563EB>` | `<#60A5FA>` | 全局唯一主按钮、关键选中态、核心链接 |
| `--color-primary-hover` | `<#1D4ED8>` | `<#93C5FD>` | 主按钮悬停态 |
| `--color-primary-active` | `<#1E40AF>` | `<#3B82F6>` | 主按钮按压态 |
| `--color-on-primary` | `<#FFFFFF>` | `<#0D0E11>` | 主色背景上的文字/图标色 |
| `--color-focus-ring` | `<rgba(37,99,235,0.35)>` | `<rgba(96,165,250,0.45)>` | `:focus-visible` 键盘焦点柔光晕（配合实色 `--color-primary` 边框/轮廓确保焦点清晰） |
| `--color-success` | `<#15803D>` | `<#4ADE80>` | 成功状态（仅用于反馈，不作装饰） |
| `--color-warning` | `<#B45309>` | `<#FBBF24>` | 警告/注意状态 |
| `--color-danger` | `<#C81E1E>` | `<#F87171>` | 错误/破坏性操作 |
| `--color-info` | `<#0369A1>` | `<#38BDF8>` | 常规提示信息 |

## 3. 排版与字体系统 (Typography)

### 3.1 字体栈（已内置中文无衬线回退，防止 Windows 回退宋体）

```css
--font-sans: "<主西文字体>", "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
--font-display: "<标题字体或同 --font-sans>", "PingFang SC", "Microsoft YaHei", sans-serif;
--font-mono: "<等宽字体>", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, "PingFang SC", "Microsoft YaHei", monospace;
```

### 3.2 字号与层级阶梯

| 层级 | 字号 / 行高 | 字重 | 字距 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| `display` | `<32px / 1.2>` | `<600>` | `<-0.02em>` | 页面级主视觉标题（桌面/后台可收紧至 `20–24px`） |
| `heading-1` | `<22px / 1.3>` | `<600>` | `<-0.015em>` | 页面标题、模块主标题 |
| `heading-2` | `<16px / 1.4>` | `<600>` | `<0>` | 卡片标题、分组标题、弹窗标题 |
| `body` | `<14px / 1.55>` | `<400>` | `<0>` | 常规正文、表单内容、列表主文案 |
| `body-sm` | `<13px / 1.5>` | `<400>` | `<0>` | 表格单元格、紧凑面板正文 |
| `caption` | `<12px / 1.4>` | `<500>` | `<0>` | 辅助说明、标签、时间戳、表头 |

- **数字对齐**：表格数值、金额、统计指标、时间与版本号统一启用 `font-variant-numeric: tabular-nums`。
- **防溢出策略**：标题、侧栏目录项与表格单元格预设截断（`text-overflow: ellipsis` / `-webkit-line-clamp`）并配合完整提示。

## 4. 空间、圆角与阴影层次 (Spacing, Radius & Elevation)

- **间距基准**：`<4px>` 基准步进（常用：`4 / 8 / 12 / 16 / 24 / 32px`）；桌面端与高密度工具区优先 `8 / 12 / 16px`。
- **圆角阶梯**（同一产品内逐级递增，不混用异形体系）：
  - `--radius-xs`: `<4px>`（徽章、微标签、快捷键提示）
  - `--radius-sm`: `<6px>`（按钮、输入框、列表选中项）
  - `--radius-md`: `<8px>`（常规卡片、下拉菜单）
  - `--radius-lg`: `<12px>`（弹窗、抽屉、主容器面板）
- **阴影与立体层次**：
  - 常规卡片：`<1px solid var(--color-border-subtle) + 极轻投影或纯明度差>`
  - 浮层/弹窗：`--shadow-elevated: <浅色 0 8px 24px rgba(0,0,0,0.12) | 深色 0 8px 24px rgba(0,0,0,0.45)>`（暗色模式辅以 `1px` 微弱高光描边）

## 5. 核心组件形态与交互底线

- **按钮（单视图实心主按钮 ≤ 1 个）**：
  - `Primary`：实心 `--color-primary` + `--color-on-primary`，成套实现 `default / hover / active / focus-visible / disabled`。
  - `Secondary`：表面底色 + `1px` `--color-border-strong` 描边。
  - `Ghost`：透明底色，悬停显现 `--color-surface-2`。
  - 常用高度：`<常规 Web 36–40px（移动端触控热区 ≥ 44px，紧凑场景 ≥ 40px） | 桌面端紧凑 28–32px>`。
- **输入框与表单**：统一圆角 `--radius-sm`、清晰默认边界（对比度 ≥ 3:1）、聚焦切为 `--color-primary` 边框并呈现 `--color-focus-ring` 焦点光晕，错误态配 `--color-danger` 描边与内联说明。
- **卡片与面板**：严格统一内边距（`<Web 16–24px | 桌面端 12–16px>`）与圆角阶梯，不混用重阴影与粗边框。
- **导航与列表选中态**：全应用共用同一套选中高亮语言（`<底色高亮 / 左侧强调条 / 主色文字>`），悬停与选中区分清晰。
- **图标体系**：唯一指定 `<Lucide / Heroicons / Phosphor 等>`，统一线宽（如 `1.5px`），严禁用系统 Emoji 替代业务图标。
- **异常态标准**：空态（轻图标 + 一句话说明 + 必要操作）、加载态（局部骨架屏 / 按钮内嵌 Loading）、错误态（原因 + 重试入口）。

## 6. 动效节奏 (Motion)

- **过渡时长**：常规 Web `<120–200ms>`；桌面端高频操作 `<80–150ms>`。
- **缓动曲线**：`cubic-bezier(0.2, 0, 0, 1)` 或 `ease-out`；严禁弹性过冲动效，严格响应 `prefers-reduced-motion: reduce`。

## 7. 项目风格护栏 (Do's & Don'ts)

- **Do**：`<例如：始终以中性画布和微边框承载信息，主色仅落在核心 CTA 与当前选中态>`
- **Don't**：`<例如：禁止紫蓝霓虹渐变背景、禁止装饰性圆点堆砌、禁止单页引入未声明的新色值或第二套图标库>`
