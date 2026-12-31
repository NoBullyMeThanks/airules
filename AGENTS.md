# AGENTS.md

<!-- 接入新项目时替换为 1–2 句项目简介、技术栈与主要目录说明 -->

本文件只保留全局硬规则与按场景路由入口；具体流程按路由去 `docs/` 查，不凭记忆执行。

## 一、硬规则（任何任务都适用）

1. **先查分支，严禁直改 `main`**：动文件前运行 `git branch --show-current`。日常开发在 `dev`，紧急热修/回滚在 `hotfix/*`，大重构按需从 `dev` 切 `feature/*`（合回即删）；完成后切回 `dev` 待命。
2. **严禁未经确认发版**：未获用户明确说「合并上线 / 发版」，不得合入 `main`、打 Tag 或推送 `origin main`。
3. **模板未锁先停下**：遇到顶部为 `status: template` 的文档（`DESIGN.md` / `release-and-deploy.md`），首次执行对应正式 UI 开发或首次发版前**必须先向用户确认初始化**，严禁静默跳过或擅自改为 `locked`。
4. **质量门禁**：日常提交前至少跑类型检查 / Lint；合入 `main` 前必过全量门禁（命令见 [release-and-deploy.md](docs/workflow/release-and-deploy.md)，纯文档无构建脚本仓库除外）。
5. **严禁破坏性回滚**：不得对已推送的 `main` 执行 `git reset --hard` 或 `git push --force`，线上代码回滚一律用 `git revert`。

## 二、按场景文档路由

| 触发条件 | 必读文档 | 跳过 / 重点约定 |
| :--- | :--- | :--- |
| Web / 宣传页 UI 开发、重构、评审、主题初始化（`.tsx/.jsx/.vue/.svelte/.html/.css/.scss`、`DESIGN.md`） | [01-core-ui-rules.md](docs/design-rules/01-core-ui-rules.md) + [DESIGN.md](docs/design-rules/DESIGN.md) | **非桌面端不读 `02`；纯后端 / 非 UI 任务严禁加载** |
| 桌面端软件 / 类原生工作台（Electron / Tauri / 桌面 Web 客户端） | 上述两份 + [02-desktop-app-rules.md](docs/design-rules/02-desktop-app-rules.md) | 叠加覆盖 `01` 与官网模板的宽松排版 |
| 日常 `dev` / `feature/*` 提交 | 无需读长手册（按需查 [git-workflow.md](docs/workflow/git-workflow.md)） | Conventional Commits，先 `git status` 再精确 `git add <文件>` |
| 合并 `main`、发版、热修、回滚 | [git-workflow.md](docs/workflow/git-workflow.md) + [release-and-deploy.md](docs/workflow/release-and-deploy.md) | `--no-ff`、`git revert -m 1`、版本号唯一与线上核验 |
| 线上故障止血 | [git-workflow.md](docs/workflow/git-workflow.md) 场景 3 + [release-and-deploy.md](docs/workflow/release-and-deploy.md) 第 6 节 | 先切回旧构建止血，再 revert 代码 |
| 编写技术方案 / 架构提案 / 高风险设计 | [tech-spec-template.md](docs/specs/tech-spec-template.md) | 明确状态机、契约、不变量、Non-Goals 与验收用例 |
| 配置项目自动化护栏（Hooks / Linter / CI） | [automated-guardrails.md](docs/workflow/automated-guardrails.md) | 用确定性工具替代模型自觉 |
| 查看 / 新增文档 | [docs/README.md](docs/README.md) | 目录索引与新增登记约定 |

## 三、文档维护

- 新增文档归入 `docs/` 对应子目录（`kebab-case`）并在 [docs/README.md](docs/README.md) 登记；细节留在 `docs/`，不回写膨胀本文件。
- 本文件与 `docs/` 冲突时，先停下来向用户确认并修正其一。
