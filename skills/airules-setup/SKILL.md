---
name: airules-setup
description: >-
  Manual-only setup, update, verification, or uninstall of the airules personal
  design system and engineering workflow kit (AGENTS.md, docs/, scripts/,
  .agents/skills/) in the current workspace. Triggered ONLY when the user
  manually invokes /airules-setup; never auto-invoke on model initiative.
disable-model-invocation: true
---

# airules 项目规范接入、升级与卸载 Skill

用确定性 CLI（`airules`）在当前项目目录完成文件同步或清理，再由 Agent 完成项目简介补全、`AGENTS.md` 智能合并与冷启动引导。

## 执行原则

1. **绝不手写规范正文**：始终通过 CLI 同步 `docs/`、`scripts/` 与项目内 `.agents/skills/`（包含 `airules-setup`、`airules-verify`、`airules-review`），严禁凭记忆复制或改写通用规范。
2. **仅作用于当前项目，绝不写全局目录**：所有命令只写入当前项目目录，**严禁**写入 `~/.agents/skills/` 或任何用户主目录路径，也不要为其他工具创建任何软链或目录联接桥。
3. **严禁破坏性覆盖**：绝不覆盖业务项目原有的 `AGENTS.md`、已有业务代码或已标记 `status: locked` 的模板文档。
4. **严守冷启动红线**：安装完成后，未经用户明确确认，**不得擅自**将 `DESIGN.md` 或 `release-and-deploy.md` 改为 `status: locked`。

## 标准执行步骤

### 第 1 步：探测 CLI 与当前项目状态

在目标项目根目录运行以下命令探测 `airules` 是否已可用：

```bash
airules --version
```

- **可用**：后续命令统一使用 `airules ...`（完整帮助见 `airules help`）。
- **不可用**：降级为 `npx --yes github:NoBullyMeThanks/airules ...`（并可提醒用户在本地母版库运行一次 `npm link` 注册短命令）。

随后检查当前目录状态：

```bash
airules status
```

### 第 2 步：按用户意图执行确定性 CLI

默认直接安装/同步到当前项目的 `.agents/skills/`（无需再按工具探测或指定目录）：

- **首次接入**（`docs/` 规范套件未安装或缺失）：
  - 若当前目录是独立 Git 仓库根且未配置其他自定义 `core.hooksPath`，执行：
    ```bash
    airules init --hooks
    ```
  - 若非 Git 仓库或已有自定义 hooks，执行：
    ```bash
    airules init
    ```
- **升级已有接入项目**（用户明确要求同步/更新母版规范与 Skills）：
  ```bash
  airules update
  ```
  > `airules update` 会自动保护已锁定（`status: locked`）或显式关闭（`status: disabled`）的 `DESIGN.md` 与 `release-and-deploy.md`。
  > 若母版新增了规范文档而项目的 `docs/README.md` 受保护未覆盖，体检会提示“孤儿文档”：保留原有业务文档索引，把新增文档链接合并进 `docs/README.md`，并核对 `AGENTS.md` 是否需要补入新路由；严禁为图省事用 `--force` 覆盖业务索引。
- **卸载当前项目的 airules**（用户明确要求移除）：
  - 先运行 `airules uninstall --dry-run` 预览将被删除与受保护保留的清单，确认后再执行 `airules uninstall`。

### 第 3 步：智能收尾 `AGENTS.md`（接入/更新场景）

根据项目根目录现状二选一处理：

1. **若生成了 `AGENTS.airules.md`**（说明目标项目原本就有 `AGENTS.md`）：
   - 同时读取原 `AGENTS.md` 与 `AGENTS.airules.md`；
   - **完整保留**原 `AGENTS.md` 中所有项目专属背景、目录说明与业务约定；
   - 将 `AGENTS.airules.md` 中的「硬规则」、「按场景路由」与「文档与规则维护」无损合并进 `AGENTS.md`（若有冲突先停下来向用户确认）；
   - 合并完成后删除临时文件 `AGENTS.airules.md`。
2. **若新创建的 `AGENTS.md` 仍包含顶部占位注释 `<!-- 接入新项目时替换为 ... -->`**：
   - 快速查看当前项目根目录、`README.md`、`package.json` / `src-tauri/` / `electron` 等元数据；
   - 将该占位注释替换为准确的 **1–2 句项目简介、技术栈、主要目录与本地启动/类型检查命令**（若当前是空目录尚无代码，可跳过并提醒后续补全）。

### 第 4 步：体检验收与冷启动引导

运行体检确认 0 错误：

```bash
airules check
```

向用户输出简明报告，包含：
1. 同步结果（新增 / 更新 / 受保护跳过的文件数，确认 3 个 Skills 已落盘）与 `airules check` 结论；
2. 已探测到的项目形态（Web / Electron / Tauri）及可用的启动、类型检查、Lint 命令（若 `package.json` 尚无 `airules:gate` 脚本，可询问是否需要配置一条快速推送门禁）；
3. 询问用户是否需要立刻推进初始化：
   - **UI 视觉主题**：
     - 全新 UI 项目：是否结合项目形态初始化并锁定 `docs/design-rules/DESIGN.md`；
     - 已有成熟 UI 的存量项目：引导从现有样式/Token 文件反推 `DESIGN.md` 参数并快速锁定（`pre-commit` 已仅拦新增 UI 文件，日常修改既有 UI 不卡死）；
     - 纯后端 / CLI / 脚本项目：提示可将 `docs/design-rules/DESIGN.md` 顶部改为 `status: disabled` 显式关闭 UI 拦截；
   - **运行时验证入口**：是否顺手确定 3–5 条核心交互/业务验证路径，并直接写入根目录 `AGENTS.md` 顶部的项目说明区（供后续 `airules-verify` 第 1 步优先读取复用）；
   - **发布清单**：首次准备发版前再起草并锁定 `docs/workflow/release-and-deploy.md`。
