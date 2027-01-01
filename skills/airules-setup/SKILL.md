---
name: airules-setup
description: >-
  Install, update, verify, or uninstall the airules personal design system and
  engineering workflow kit (AGENTS.md, docs/, scripts/, .airules/skills/) in
  the current workspace. Use whenever the user asks to install, init, setup,
  update, check, or uninstall airules / personal design rules / standard
  AGENTS.md and git hooks in a project.
---

# airules 项目规范接入、升级与卸载 Skill

用确定性 CLI（`airules`）在当前项目目录完成文件同步或清理，再由 Agent 完成项目简介补全、`AGENTS.md` 智能合并与冷启动引导。

## 执行原则

1. **绝不手写规范正文**：始终通过 CLI 同步 `docs/` 与 `scripts/`，严禁凭记忆复制或改写通用规范。
2. **仅作用于当前项目**：默认所有命令只影响当前目录（Skill 随 `init`/`update` 自动同步至 `.airules/skills/airules-setup/`），不写全局目录。
3. **严禁破坏性覆盖**：绝不覆盖业务项目原有的 `AGENTS.md`、已有文件或已标记 `status: locked` 的模板文档。
4. **严守冷启动红线**：安装完成后，未经用户明确确认，**不得擅自**将 `DESIGN.md` 或 `release-and-deploy.md` 改为 `status: locked`。

## 标准执行步骤

### 第 1 步：探测 CLI 与当前项目状态

在目标项目根目录运行以下命令探测 `airules` 是否已可用：

```bash
airules --version
```

- **可用**：后续命令统一使用 `airules ...`（完整帮助见 `airules help`）。
- **不可用**：降级为 `npx --yes github:NoBullyMeThanks/airules ...`（并可提醒用户在本地母版库运行一次 `npm link` 注册短命令）。

随后检查当前目录状态（判断是否首次接入、更新或卸载）：

```bash
airules status
```

### 第 2 步：按用户意图执行确定性 CLI

- **首次接入**（`docs/` 规范套件未安装或缺失）：
  - 若当前目录是独立 Git 仓库根且未配置其他自定义 `core.hooksPath`，执行：
    ```bash
    airules init --hooks
    ```
  - 若非 Git 仓库或已有自定义 hooks，执行：
    ```bash
    airules init
    ```
- **升级已有接入项目**（用户明确要求同步/更新母版规范与 Skill）：
  ```bash
  airules update
  ```
  > `airules update` 会自动保护已锁定（`status: locked`）的 `DESIGN.md` 与 `release-and-deploy.md`。
- **卸载当前项目的 airules**（用户明确要求移除）：
  - 先运行 `airules uninstall --dry-run` 预览将被删除与受保护保留的清单，确认后再执行 `airules uninstall`。

### 第 3 步：智能收尾 `AGENTS.md`（接入/更新场景）

根据项目根目录现状二选一处理：

1. **若生成了 `AGENTS.airules.md`**（说明目标项目原本就有 `AGENTS.md`）：
   - 同时读取原 `AGENTS.md` 与 `AGENTS.airules.md`；
   - **完整保留**原 `AGENTS.md` 中所有项目专属背景、目录说明与业务约定；
   - 将 `AGENTS.airules.md` 中的「硬规则」、「按场景文档路由表（指向 `docs/...`）」与「文档维护」无损合并进 `AGENTS.md`（若有规则冲突，停下来先向用户确认）；
   - 合并完成后删除临时文件 `AGENTS.airules.md`。
2. **若新创建的 `AGENTS.md` 仍包含顶部占位注释 `<!-- 接入新项目时替换为 ... -->`**：
   - 快速查看当前项目根目录、`README.md`、`package.json` / `pyproject.toml` / `Cargo.toml` / `go.mod` 等元数据；
   - 将该占位注释替换为准确的 **1–2 句项目简介、技术栈与主要目录说明**（若当前是空目录尚无代码，可跳过并提醒用户后续补全）。

### 第 4 步：体检验收与下一步引导

运行体检确认 0 错误：

```bash
airules check
```

向用户输出简明报告，包含：
1. 同步结果（新增 / 更新 / 受保护跳过的文件数）与 `airules check` 结论；
2. Git 分支与钩子状态（若为 Git 仓库但尚无 `dev` 分支，提醒可按规范初始化 `dev` 分支）；
3. 询问用户是否需要立刻推进初始化：
   - **UI 视觉主题**：是否需要现在结合项目形态（Web / 官网 / 桌面端）初始化并锁定 `docs/design-rules/DESIGN.md`；
   - **发布配置**：可根据已探测到的构建/测试脚本，帮用户起草 `docs/workflow/release-and-deploy.md` 并在确认后锁定。
