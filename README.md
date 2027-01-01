# 个人设计规范母版库（airules）

面向人与 AI 编程助手的通用**前端 UI/UX 审美规范**与**工程协作 / 发布部署**母版仓库，采用「薄入口 + 按场景路由 + 零依赖 CLI + 配套 Skill + 模板冷启动锁定 + 自动体检」结构。

> 所有命令默认**仅在当前执行目录生效**，不向本机全局安装规范文档或 Skill；`init` 不覆盖已有文件，`update` / `uninstall` 内置 Git 未提交修改保护，并自动保护原有 `AGENTS.md`、自定义 `docs/README.md` 以及已锁定或已填写的模板文档（需强制覆写/删除时显式加 `--force`）。

## 仓库内容与分发边界

| 路径 | 角色 | 接入业务项目时 |
| :--- | :--- | :--- |
| [AGENTS.md](./AGENTS.md) | 项目总入口（全局硬规则 + 按场景路由表） | **复制**到根目录并替换顶部简介（目标已有时生成 `AGENTS.airules.md` 供无损合并） |
| [docs/](./docs/README.md) | 完整规范文档目录（`design-rules/`、`specs/`、`workflow/`） | **完整复制**到 `docs/`，按需锁定或删减模板模块 |
| [scripts/check-docs.mjs](./scripts/check-docs.mjs) | 零依赖文档与冷启动体检脚本（校验 `AGENTS.md` 与 `docs/`） | **随 `init` 自动复制** |
| `scripts/git-hooks/` | 零依赖原生 Git 钩子（分支、提交说明、敏感文件、Tag 拦截） | **随 `init --hooks` 自动复制并启用** |
| [skills/airules-setup/SKILL.md](./skills/airules-setup/SKILL.md) | 配套 Agent Skill（让 AI 按流程执行更新、体检、卸载与 `AGENTS.md` 合并） | **随 `init` 自动复制**到 `.airules/skills/airules-setup/`（可用 `--no-skill` 跳过或 `--skill-dir` 指定路径） |
| [bin/airules.mjs](./bin/airules.mjs) + [package.json](./package.json) | 零依赖 CLI（`init` / `update` / `uninstall` / `status` / `check` / `help`） | **留在母版库本地**，不复制到业务项目 |
| [DESIGN模板画廊.html](./DESIGN模板画廊.html) | 离线风格选型画廊（134 份社区 `DESIGN.md` + 193 张预览图） | **留在母版库本地**，不复制 |
| `README.md`（本文件） | 母版库说明与使用指南 | **不复制** |

## 注册 `airules` 短命令入口

在本母版库根目录运行一次即可在任意项目终端使用 `airules <命令>`（仅注册命令入口，不会向全局安装规范或 Skill）：

```powershell
npm link
```

> 取消全局命令入口：`npm unlink -g airules`
> 未克隆本仓库或换新电脑时，也可直接在目标项目运行：`npx --yes github:NoBullyMeThanks/airules init --hooks`

## 常用命令（默认作用于当前目录）

切到需要接入的项目根目录后执行：

```powershell
# 1. 一键接入规范文档、校验脚本、Git 钩子与配套 Skill（可先加 --dry-run 预览）
airules init --hooks

# 2. 查看接入状态、模板锁定情况、Skill 与 Git 钩子状态
airules status

# 3. 母版库更新后，随时同步最新通用规范、脚本与 Skill（自动保护已锁定的模板与 AGENTS.md）
airules update

# 4. 运行规范文档体检
airules check

# 5. 从当前项目卸载 airules（删除套件文件、.airules/、空目录与钩子配置；默认保护已锁定模板与自定义 AGENTS.md）
airules uninstall --dry-run
airules uninstall

# 6. 查看总帮助或指定子命令详情
airules help
airules help uninstall
```

> **兼容其他 AI 工具 Skill 目录**：若所用 AI 工具仅扫描 `.agents/skills` 等其他目录，可在 `init` / `update` / `status` / `uninstall` 时加 `--skill-dir .agents/skills`；不需要安装 Skill 时加 `--no-skill`。

## 接入后的业务项目初始化

1. **补全入口**：替换目标项目 `AGENTS.md` 顶部简介注释（若原有 `AGENTS.md` 已存在，将生成的 `AGENTS.airules.md` 合并进 `AGENTS.md` 后删除）。
2. **初始化 `dev` 分支**：执行 `git checkout -b dev`、`git push -u origin dev`；若远端 `main` 禁止直推，按 [git-workflow.md](./docs/workflow/git-workflow.md) 第 2 节走 PR/MR 等效流程。
3. **锁定视觉主题（[DESIGN.md](./docs/design-rules/DESIGN.md)）**：首次做 UI 前，用浏览器打开母版库本地 [DESIGN模板画廊.html](./DESIGN模板画廊.html) 筛选对比并复制接入指令，按协议裁剪、标明 `token_source` 并改为 `status: locked`。
4. **锁定发布配置（[release-and-deploy.md](./docs/workflow/release-and-deploy.md)）**：首次发版前，填写第 2、4 节，在第 3 节二选一触发方式，在第 5、7 节删去未用形态块，再改为 `status: locked`。
5. **一键体检与选配护栏**：运行 `airules check`（或 `node scripts/check-docs.mjs`）验收，并按 [automated-guardrails.md](./docs/workflow/automated-guardrails.md) 按技术栈选配 Linter / CI / 远端保护。

## 本母版库维护约定

- 日常修订在 `dev` 进行，确认后再合 `main`；建议本地运行 `git config core.hooksPath scripts/git-hooks` 自动触发校验。
- 新增文档放入 `docs/` 子目录并登记于 [docs/README.md](./docs/README.md)；保持 `AGENTS.md` 与 `docs/` 对母版库专属文件（`DESIGN模板画廊.html`、`bin/airules.mjs`、`skills/`）零耦合。
- 提交前确保 `airules check`（或 `npm run check`）通过（启用钩子后改动规范文档时自动运行）。
