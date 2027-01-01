# docs/ — 文档索引与维护约定

根目录 [AGENTS.md](../AGENTS.md) 负责全局硬规则与按场景路由；具体审美规范、技术提案与发布/护栏细则以本目录文档为准，执行类闭环（接入、升级、实证验收、去水自审）由 `.agents/skills/` 下的 4 个配套 Skill 承接（`airules-setup`、`airules-update`、`airules-verify`、`airules-review`）。

## 文档清单

| 文档 | 分类 | 内容摘要 | 状态 |
| :--- | :--- | :--- | :--- |
| [design-rules/DESIGN.md](./design-rules/DESIGN.md) | UI 规范 | 项目视觉主题、Design Token 参数表与代码 `token_source` 声明 | `status: template` |
| [design-rules/01-core-ui-rules.md](./design-rules/01-core-ui-rules.md) | UI 规范 | 通用审美克制、多页一致性、排版与交互底线、冲突裁决优先级 | 直接生效 |
| [design-rules/02-desktop-app-rules.md](./design-rules/02-desktop-app-rules.md) | UI 规范 | 桌面端去“网页套壳感”骨架、锁定视口、紧凑密度与效率交互 | 仅桌面端叠加 |
| [design-rules/03-visual-judgment.md](./design-rules/03-visual-judgment.md) | UI 规范 | 对齐、间距分组、状态组合、反馈归属的视觉判断与交互契约 | 直接生效 |
| [specs/tech-spec-template.md](./specs/tech-spec-template.md) | 技术提案 | 架构与高风险改动提案模板（状态机、契约、不变量、验收用例） | 按需复用 |
| [workflow/release-and-deploy.md](./workflow/release-and-deploy.md) | 发布部署 | 个人 Web / Electron / Tauri 版本号唯一、打包签名、发布门禁与快速回退清单 | `status: template` |
| [workflow/automated-guardrails.md](./workflow/automated-guardrails.md) | 工程护栏 | 开箱 Git 钩子说明与可直接复制的 ESLint / Stylelint / CI 规则片段 | 按需选配 |

> 两份 `status: template` 文档的冷启动停机约束见 [AGENTS.md](../AGENTS.md) 硬规则第 1 条；其中 `release-and-deploy.md` 的通用红线开箱即生效。

## 新增文档约定

1. 按领域归入本目录现有子目录（或新建 `kebab-case` 子目录），文件名统一 `kebab-case`（如 `api-conventions.md`、`03-xxx-rules.md`；仅 `README.md` 与 `DESIGN.md` 例外）。
2. 在上表登记链接与摘要；高频全局触发项再同步到 [AGENTS.md](../AGENTS.md) 路由表。
3. 流程细节只写在 `docs/` 内，不要回写膨胀 `AGENTS.md`；重复出现两次以上的 AI 失误，优先沉淀为 [workflow/automated-guardrails.md](./workflow/automated-guardrails.md) 中的静态规则或脚本。
