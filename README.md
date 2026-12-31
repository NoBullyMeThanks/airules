# 个人设计规范母版库

面向人与 AI 编程助手的通用**前端 UI/UX 审美规范**与**工程协作 / 发布部署**母版仓库，采用「薄入口 + 按场景路由 + 模板冷启动锁定 + 零依赖自动校验」结构。

## 仓库内容与分发边界

| 路径 | 角色 | 接入新业务项目时 |
| :--- | :--- | :--- |
| [AGENTS.md](./AGENTS.md) | 项目总入口（全局硬规则 + 按场景路由表） | **复制**到根目录并替换顶部简介注释 |
| [docs/](./docs/README.md) | 完整规范文档目录（`design-rules/`、`specs/`、`workflow/`） | **完整复制**，按需锁定或删减模板模块 |
| [scripts/check-docs.mjs](./scripts/check-docs.mjs) | 零依赖文档与冷启动体检脚本（自动跳过无画廊项目） | **推荐复制** |
| `scripts/git-hooks/` | 零依赖原生 Git 钩子（分支、提交说明、敏感文件、Tag 拦截） | **推荐复制**，一条命令启用 |
| [DESIGN模板画廊.html](./DESIGN模板画廊.html) | 离线风格选型画廊（134 份社区 `DESIGN.md` + 193 张预览图） | **留在母版库本地**，不复制 |
| `README.md`（本文件） | 母版库说明与接入指南 | **不复制** |

## 0→1 接入新项目 Checklist

1. **复制底座**：将 [AGENTS.md](./AGENTS.md)、[docs/](./docs/README.md) 与 `scripts/` 复制到目标项目根目录。
2. **补全入口与启钩子**：替换目标项目 `AGENTS.md` 顶部简介注释；执行 `git config core.hooksPath scripts/git-hooks` 启用本地拦截（需本机有 Node.js）。
3. **初始化 `dev` 分支**：执行 `git checkout -b dev`、`git push -u origin dev`；若远端 `main` 禁止直推，按 [git-workflow.md](./docs/workflow/git-workflow.md) 第 2 节走 PR/MR 等效流程。
4. **锁定视觉主题（[DESIGN.md](./docs/design-rules/DESIGN.md)）**：可先用浏览器打开本地 [DESIGN模板画廊.html](./DESIGN模板画廊.html) 筛选对比，再按 `DESIGN.md` 顶部协议填写或裁剪外部模板、标明 `token_source` 并改为 `status: locked`（单色模式删去未用列）。
5. **锁定发布配置（[release-and-deploy.md](./docs/workflow/release-and-deploy.md)）**：填写第 2、4 节，在第 3 节二选一触发方式，在第 5、7 节删去未用形态块，再改为 `status: locked`。
6. **一键体检与选配护栏**：运行 `node scripts/check-docs.mjs` 验收，并按 [automated-guardrails.md](./docs/workflow/automated-guardrails.md) 按技术栈选配 Linter / CI / 远端保护。

## 本母版库维护约定

- 日常修订在 `dev` 进行，确认后再合 `main`；建议本地运行 `git config core.hooksPath scripts/git-hooks` 自动触发校验。
- 新增文档放入 `docs/` 子目录并登记于 [docs/README.md](./docs/README.md)；保持 `AGENTS.md` 与 `docs/` 对 `DESIGN模板画廊.html` 零耦合。
- 提交前确保 `node scripts/check-docs.mjs` 通过（启用钩子后改动 `.md` 时自动运行）。
