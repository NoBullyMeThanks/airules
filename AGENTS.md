# AGENTS.md

<!-- 接入新项目时替换为 1–2 句项目简介、技术栈与主要目录说明 -->

本文件只保留全局硬规则与按场景路由入口；具体规范与执行步骤按路由查阅 `docs/` 与 `.airules/skills/`，不凭记忆发挥。

## 一、硬规则（任何任务都适用）

1. **动手前先对齐，模板未锁先停下**：非微调任务动文件前，先用 3 句话说明目标理解、改动范围与验收方式。遇到需求歧义，或顶部为 `status: template` 的文档（`DESIGN.md` / `release-and-deploy.md`）首次触发正式 UI 开发或发版前，**必须先停下来向用户确认**，严禁靠猜或擅自改为 `status: locked`。
2. **改动隔离，Diff 干净**：大改动或并行实验优先用 `git worktree` 或临时分支从主干隔开。开发期可随时小步提交，收尾前必须自审 `git diff`，严禁夹带无关修改、调试残留或复述显而易见逻辑的冗余注释。
3. **无实证不宣称完成**：任何代码与 UI 改动必须附带真实运行证据（类型检查/测试输出、应用启动日志、控制台 0 报错或实际界面核对）。严禁凭推理宣称“已修复”，严禁通过删改断言、加静默 fallback、`@ts-ignore` 或 `--no-verify` 绕过失败。
4. **越界操作必须确认**：未经用户明确确认，严禁推送生产、发版部署、打正式发布 Tag，或执行 `git reset --hard`、`git push --force` 等破坏性操作。

## 二、按场景路由（文档与技能）

| 触发条件 | 必读文档 / 调用技能 | 跳过 / 重点约定 |
| :--- | :--- | :--- |
| Web / 宣传页 UI 开发、重构、评审、主题初始化（`.tsx/.jsx/.vue/.svelte/.html/.css/.scss`、`DESIGN.md`） | [01-core-ui-rules.md](docs/design-rules/01-core-ui-rules.md) + [DESIGN.md](docs/design-rules/DESIGN.md) | **非桌面端不读 `02`；纯后端 / 脚本任务严禁加载** |
| 桌面端软件 / 类原生工作台（Electron / Tauri / 桌面 Web 客户端） | 上述两份 + [02-desktop-app-rules.md](docs/design-rules/02-desktop-app-rules.md) | 叠加覆盖 `01` 的宽松排版；严守主进程与渲染层边界 |
| 功能、Bug 修复或 UI 改动完成验收 | 技能 `airules-verify`（`.airules/skills/airules-verify/SKILL.md`） | 跑通静态检查 + 真机/浏览器实测，输出可核验运行证据 |
| 提交前 / 合并前自审与规则沉淀 | 技能 `airules-review`（`.airules/skills/airules-review/SKILL.md`） | Diff 去水、核查规则漂移，将高频踩坑反哺进项目 Lint/脚本 |
| 打包、签名、发版与线上止血 | [release-and-deploy.md](docs/workflow/release-and-deploy.md) | 版本唯一、发布前全量门禁与快速回退 |
| 复杂状态机 / 架构提案 / 高风险重构 | [tech-spec-template.md](docs/specs/tech-spec-template.md) | 写清状态机、契约、不变量、Non-Goals 与验收用例 |
| 配置项目自动化护栏（Hooks / Linter / CI） | [automated-guardrails.md](docs/workflow/automated-guardrails.md) | 用确定性报错替代模型自觉 |
| 查看 / 新增规范文档 | [docs/README.md](docs/README.md) | 目录索引与新增登记约定 |

## 三、文档与规则维护

- 新增文档归入 `docs/` 对应子目录（`kebab-case`）并在 [docs/README.md](docs/README.md) 登记；细节留在 `docs/`，不回写膨胀本文件。
- **反漂移原则**：同类 AI 失误反复出现两次以上时，优先沉淀为项目的 ESLint / Stylelint / 类型约束或校验脚本，而不是继续往本文档堆砌自然语言叮嘱。
- 本文件与 `docs/` 冲突时，先停下来向用户确认并修正其一。
