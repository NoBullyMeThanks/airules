# 个人设计规范母版库

面向人与 AI 编程助手的通用**前端 UI/UX 审美规范**与**工程协作 / 发布部署**母版仓库。采用「薄入口 + 按场景路由 + 模板冷启动锁定」结构，既可作为新项目的开箱规范底座，也可在本仓内持续迭代沉淀。

---

## 仓库内容与分发边界

| 路径 | 角色 | 接入新业务项目时 |
| :--- | :--- | :--- |
| [AGENTS.md](./AGENTS.md) | 项目级总入口（全局硬规则 + 按场景路由表） | **复制**到新项目根目录，并替换顶部项目简介注释 |
| [docs/](./docs/README.md) | 完整规范文档目录（含 `design-rules/` 与 `workflow/`） | **完整复制**到新项目根目录，按需锁定或删减模板模块 |
| [DESIGN模板画廊.html](./DESIGN模板画廊.html) | 离线风格选型画廊（内嵌 134 份社区 `DESIGN.md` 原文与 193 张预览图，零外部依赖） | **留在母版库本地使用**，无需复制到业务仓库 |
| `README.md`（本文件） | 母版库自身说明与新项目接入指南 | **无需复制**（业务项目保留自己的 `README.md`） |

---

## 0→1 接入新项目 Checklist

1. **复制规范底座**：将根目录 [AGENTS.md](./AGENTS.md) 与整个 [docs/](./docs/README.md) 目录复制到目标项目根目录。
2. **补全项目简介**：编辑目标项目的 `AGENTS.md`，将顶部的 `<!-- 接入新项目时替换为 ... -->` 注释改为 1–2 句项目简介、技术栈与主要目录说明。
3. **初始化分支结构**：在目标项目初始化并首次推送 `dev` 分支（`git checkout -b dev`、`git push -u origin dev`），日常开发默认停留在 `dev`，避免直接在 `main` 上提交；若在 GitHub / GitLab 为 `main` 开启禁止直推的分支保护（PR/MR 模式），发版合入 `main` 时按 [docs/workflow/git-workflow.md](./docs/workflow/git-workflow.md) 第 2 节的 PR/MR 等效流程执行。
4. **锁定视觉主题（`docs/design-rules/DESIGN.md`）**：
   - 如需从成熟风格起步，直接用浏览器打开本地 [DESIGN模板画廊.html](./DESIGN模板画廊.html)，按深浅模式、主色系与行业场景筛选，支持实景预览、色板微界面、交互组件沙盒、最多 4 套并排对比以及全文复制 / 下载 `.md`。
   - 选定风格（或自研定义）后，按 [docs/design-rules/DESIGN.md](./docs/design-rules/DESIGN.md) 顶部的外部接入协议：**剥离原品牌与营销残留、裁剪至约 100–200 行、补齐中文回退字体栈**，写入目标项目的 `docs/design-rules/DESIGN.md` 并将顶部 frontmatter 改为 `status: locked`。
   - 若项目仅单色模式，可直接删去未使用的浅色/深色列保持精简。
5. **锁定发布部署配置（`docs/workflow/release-and-deploy.md`）**：
   - 按目标项目技术栈填写第 2 节（门禁命令与版本声明文件清单）和第 4 节（线上核验方式）；
   - 在第 3 节二选一确认发布触发方式（手工先验后推 vs CI/CD 推送触发），删去不适用的一支；
   - 在第 5 节与第 7 节保留实际使用的形态模块（服务端 / 客户端 / Web 前端与静态站 / CI 自动化）与检查分组，直接删除未用块；
   - 将顶部 frontmatter 改为 `status: locked`。

---

## 本母版库自身维护约定

- 本仓库自身同样遵守 [AGENTS.md](./AGENTS.md) 的分支纪律：日常修订与规范迭代在 `dev` 分支进行，经确认后再合入 `main`。
- 新增子专题文档统一放入 `docs/` 对应子目录，并在 [docs/README.md](./docs/README.md) 中登记；不要将流程细节回写到 [AGENTS.md](./AGENTS.md)。
- 保持 [AGENTS.md](./AGENTS.md) 与 `docs/` 对本仓库专属工具（如 `DESIGN模板画廊.html`）零耦合，确保复制到任意业务项目后无需额外清理死链。
- 提交前运行 `node scripts/check-docs.mjs`，校验 Markdown 本地链接与画廊接入指令中的文档路径；校验脚本零依赖且只读。
