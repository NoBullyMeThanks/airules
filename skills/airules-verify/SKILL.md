---
name: airules-verify
description: >-
  Manual-only end-to-end static and runtime verification for Web apps and
  Desktop clients (Electron / Tauri). Triggered ONLY when the user manually
  invokes /airules-verify; never auto-invoke on model initiative.
disable-model-invocation: true
---

# airules 运行时实证验收 Skill（Web / 桌面端）

**核心底线**：静态编译通过不代表功能可用，禁止凭“代码看起来没问题”宣称完工。必须先静态门禁、再真机/真实渲染验证，最后交付可核对的客观证据。

## 执行步骤

### 第 1 步：确定本次验收面与验证命令

读取项目根目录的 `AGENTS.md` 与 `package.json`（及 `src-tauri/Cargo.toml` 等），识别：
1. **静态门禁命令**：`typecheck` / `tsc --noEmit`、`lint`、`build`、单元测试命令；
2. **启动与运行入口**：Web dev server（如 `pnpm dev`）、桌面端命令（如 `tauri dev` / Electron 启动脚本）或 CLI / 后端入口；
3. **本次改动影响的核心路径**：优先读取 `AGENTS.md` 顶部项目说明区已登记的核心验证路径，再结合本次改动补充 1–5 条必须走通的路径及预期表现（含正常态、空态、错误态或边界态）；**若是 Bug 修复，先复现原问题（红）再验证修复后通过（绿）**。

### 第 2 步：运行静态门禁（快速失败）

按顺序执行项目已有的类型检查、Lint 与相关单元测试：
- 任一失败必须先定位根因并修复，**严禁**通过删除/弱化测试、加 `@ts-ignore` / `any` 或加静默 `catch {}` 强行洗绿；
- 记录实际执行的命令与退出状态。

### 第 3 步：执行运行时真实核验

根据项目形态选择对应验证方式（只验证本次改动影响面，不无谓空转）：

#### A. Web 应用 / 桌面端渲染层
- 启动开发服务或预览构建，优先使用当前环境可用的浏览器自动化工具（Playwright / Chrome DevTools MCP / Headless Chromium）打开目标页面；
- 核对以下 4 项硬指标：
  1. **零运行时错误**：浏览器 Console 无未捕获 Error、无 unhandledrejection、关键接口无意外 4xx/5xx；
  2. **核心交互走通**：真实点击/输入/提交关键流程，验证 DOM 状态、数据持久化或页面跳转与预期一致；
  3. **视觉与布局核对**：检查关键页面截图或计算布局，核对是否遵守 `DESIGN.md` 视觉 Token、有无溢出/遮挡/错位；涉及主题切换或响应式时，抽检对应视口或暗亮模式；
  4. **清理后台进程**：验证结束后关闭本次临时拉起的 dev server，不留僵尸端口。

#### B. 桌面客户端（Electron / Tauri）特有核验
除上述渲染层核验外，额外检查涉及改动的桌面能力：
1. **跨层构建与 IPC 契约**：确认主进程（Electron Main/Preload）或 Rust 后端（`cargo check` / `cargo test`）编译通过，IPC 通道名、参数与返回结构两端一致；
2. **窗口与工作台行为**：涉及布局改动时，核对窗口缩放、侧边栏折叠、滚动条归属、自定义标题栏拖拽区（drag region）与快捷键是否冲突；
3. **本地文件/权限边界**：确认错误路径、缺失文件或权限不足时有清晰 UI 反馈，而非进程崩溃或静默卡死。

#### C. 纯逻辑 / CLI / 后端 / Rust 改动核验
不涉及浏览器或桌面 UI 时，执行真实输入输出或集成测试验证：
1. 跑通对应单测/集成测试（如 `vitest` / `node --test` / `cargo test`）及改动分支的边界用例；
2. 对 CLI / HTTP 接口 / 脚本，以真实参数或临时沙箱目录执行端到端调用，核对退出码、stdout/stderr 与磁盘/状态变化。

#### D. 环境受限时的诚实降级（严禁造假）
若当前运行环境确实缺少浏览器/GUI 桌面环境（如纯无头终端容器）导致无法真实拉起界面：
- **明确声明“以下运行时项未在本环境验证”**，绝不伪造“已打开页面确认正常”；
- 尽最大可能补齐可执行的集成测试、组件测试或构建产物体检；
- 给出面向用户的 **30 秒人工核对清单**（精确到启动命令、点击步骤与关注点）。

### 第 4 步：输出证据清单

按以下紧凑格式向用户交付验收报告（只写实际观察到的事实）：

- **静态检查**：列明实际运行的命令与结果（如 `pnpm typecheck` 通过、`pnpm test` 14/14 通过）。
- **运行时证据**：列明验证路径、控制台报错数、关键状态观察结果或截图/日志要点。
- **未覆盖项 / 风险**：若存在未覆盖的真实桌面环境或手动项，直白列明。
