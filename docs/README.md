# docs/ — 文档索引与维护约定

根目录 [AGENTS.md](../AGENTS.md) 负责全局硬规则与触发路由，具体操作以本目录文档为准。

## 文档清单

| 文档 | 分类 | 内容摘要 | 状态 |
| :--- | :--- | :--- | :--- |
| [design-rules/DESIGN.md](./design-rules/DESIGN.md) | UI 规范 | 项目视觉主题、Design Token 参数表与代码 `token_source` 声明 | `status: template` |
| [design-rules/01-core-ui-rules.md](./design-rules/01-core-ui-rules.md) | UI 规范 | 通用审美克制、多页一致性、排版与交互底线、冲突裁决优先级 | 直接生效 |
| [design-rules/02-desktop-app-rules.md](./design-rules/02-desktop-app-rules.md) | UI 规范 | 桌面端去“网页套壳感”骨架、锁定视口、紧凑密度与效率交互 | 仅桌面端叠加 |
| [specs/tech-spec-template.md](./specs/tech-spec-template.md) | 技术提案 | 架构与高风险改动提案模板（状态机、契约、不变量、验收用例） | 按需复用 |
| [workflow/git-workflow.md](./workflow/git-workflow.md) | 工程协作 | 3+1 分支模型、`--no-ff`、PR/MR 等效流程与发版/热修/回滚命令 | 直接生效 |
| [workflow/release-and-deploy.md](./workflow/release-and-deploy.md) | 发布部署 | 版本号唯一红线、门禁与版本文件表、发版顺序、可选部署块与回滚口径 | `status: template` |
| [workflow/automated-guardrails.md](./workflow/automated-guardrails.md) | 工程护栏 | 用脚本、Git Hooks、Linter、Playwright 与 CI 替代模型自觉的选配清单 | 按需选配 |

> 两份 `status: template` 文档的冷启动停机约束见 [AGENTS.md](../AGENTS.md) 硬规则第 3 条；其中 `release-and-deploy.md` 的通用红线开箱即生效。

## 新增文档约定

1. 按领域归入本目录现有子目录（或新建 `kebab-case` 子目录），文件名统一 `kebab-case`（如 `api-conventions.md`、`03-xxx-rules.md`；仅 `README.md` 与 `DESIGN.md` 例外）。
2. 在上表登记链接与摘要；高频全局触发项再同步到 [AGENTS.md](../AGENTS.md) 路由表。
3. 流程细节只写在 `docs/` 内，不要回写膨胀 `AGENTS.md`。
