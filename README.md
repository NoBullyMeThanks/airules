# 个人轻量 AI 规范与护栏工具包（airules）

面向个人 **Web 应用** 与 **桌面客户端（Electron / Tauri）** 开发的轻量 AI 规范与工程护栏母版库。砍掉团队级 GitFlow 仪式，聚焦「**薄入口路由 + 个人审美品味 + 确定性 CLI 分发 + 3 个执行闭环 Skill + 模板冷启动锁定 + 零仪式真翻车拦截钩子**」。

> 所有命令默认**仅在当前执行目录生效**，不向本机全局安装规范文档或 Skill；`init` 不覆盖已有文件，`update` / `uninstall` 内置 Git 未提交修改保护，并自动保护原有 `AGENTS.md`、自定义 `docs/README.md` 以及已锁定或已填写的模板文档（需强制覆写/删除时显式加 `--force`）。

## 仓库内容与分发边界

| 路径 | 角色 | 接入业务项目时 |
| :--- | :--- | :--- |
| [AGENTS.md](./AGENTS.md) | 项目总入口（4 条全局硬规则 + 文档/技能按场景路由表） | **复制**到根目录并替换顶部简介（目标已有时生成 `AGENTS.airules.md` 供无损合并） |
| [docs/](./docs/README.md) | 规范文档目录（`design-rules/`、`specs/`、`workflow/`） | **完整复制**到 `docs/`，按需锁定模板与选配静态护栏 |
| [scripts/check-docs.mjs](./scripts/check-docs.mjs) | 零依赖文档与 Skill 体检脚本（结构、链接、命名、Skill frontmatter、占位符、WCAG AA） | **随 `init` 自动复制** |
| `scripts/git-hooks/` | 零依赖个人守护钩子（敏感文件、>2 MB 大文件、未锁 `DESIGN.md` 拦 UI、禁强推主干、禁删改 `v*` Tag、推 Tag 校验 `release-and-deploy.md`、可选 `airules:gate`；**不强卡分支名与提交前缀**） | **随 `init --hooks` 自动复制并启用** |
| [skills/airules-setup/SKILL.md](./skills/airules-setup/SKILL.md) | 接入 / 升级 / 卸载 / `AGENTS.md` 无损合并与冷启动引导 Skill | **随 `init` 自动复制**到 `.airules/skills/airules-setup/` |
| [skills/airules-verify/SKILL.md](./skills/airules-verify/SKILL.md) | Web / 桌面端静态门禁 + 真机/浏览器运行时实证验收 Skill | **随 `init` 自动复制**到 `.airules/skills/airules-verify/` |
| [skills/airules-review/SKILL.md](./skills/airules-review/SKILL.md) | 提交前 Diff 去水自审（Unslop）、边界合规与规则沉淀 Skill | **随 `init` 自动复制**到 `.airules/skills/airules-review/` |
| [bin/airules.mjs](./bin/airules.mjs) + [package.json](./package.json) | 零依赖 CLI（`init` / `update` / `uninstall` / `status` / `check` / `help`） | **留在母版库本地**，不复制到业务项目 |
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
# 1. 一键接入规范文档、校验脚本、Git 钩子与 3 个配套 Skills（可先加 --dry-run 预览）
airules init --hooks

# 2. 查看接入状态、模板锁定情况、3 个 Skills 与 Git 钩子状态
airules status

# 3. 母版库更新后，随时同步最新通用规范、脚本与 Skills（自动保护已锁定模板、自定义索引与 AGENTS.md）
airules update

# 4. 运行规范文档与 Skill 体检
airules check

# 5. 从当前项目安全卸载 airules（清理套件文件、3 个 Skills、空目录与钩子配置；默认保护已锁定模板与自定义 AGENTS.md）
airules uninstall --dry-run
airules uninstall

# 6. 查看总帮助或指定子命令详情
airules help
airules help uninstall
```

> **兼容其他 AI 工具 Skill 目录**：若所用 AI 工具仅扫描 `.agents/skills` 等其他目录，可在 `init` / `update` / `status` / `uninstall` 时加 `--skill-dir .agents/skills`；不需要安装 Skills 时加 `--no-skill`。

## 接入后的业务项目初始化

1. **补全入口**：替换目标项目 `AGENTS.md` 顶部简介注释（若原有 `AGENTS.md` 已存在，将生成的 `AGENTS.airules.md` 合并进 `AGENTS.md` 后删除）。
2. **锁定视觉主题（[DESIGN.md](./docs/design-rules/DESIGN.md)）**：首次做正式 UI 前，与 AI 对齐视觉参数、标明 `token_source` 并改为 `status: locked`（启用 `--hooks` 后，未锁定时提交 UI 源码将被 `pre-commit` 自动提醒拦截，早期空壳脚手架可用 `AIRULES_ALLOW_TEMPLATE_UI=1` 临时放行）。
3. **选配推送门禁与静态护栏**：按 [automated-guardrails.md](./docs/workflow/automated-guardrails.md) 复制适合技术栈的 ESLint / Stylelint 规则；如需推主干或发版 Tag 前自动跑快速门禁，在项目 `package.json` 添加 `"airules:gate"` 脚本即可由 `pre-push` 自动触发。
4. **锁定发布配置（[release-and-deploy.md](./docs/workflow/release-and-deploy.md)）**：首次正式发版前，填写构建/打包/签名命令与回退清单，再改为 `status: locked`（未锁定时推送 `v*` Tag 将被 `pre-push` 拦截）。
5. **一键体检验收**：运行 `airules check`（或 `node scripts/check-docs.mjs`）确认 0 错误。

## 本母版库维护约定

- 建议在母版库本地运行 `git config core.hooksPath scripts/git-hooks`，改动规范文档或 `skills/` 时自动触发体检。
- 新增文档放入 `docs/` 子目录并登记于 [docs/README.md](./docs/README.md)；保持 `AGENTS.md` 与 `docs/` 对母版库专属路径（`bin/airules.mjs`、根目录 `skills/`）零耦合。
- 提交前确保 `npm run check`（即 `node scripts/check-docs.mjs`）与 `node bin/airules.mjs check` 均 0 错误通过。
