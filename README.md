# 个人轻量 AI 规范与护栏工具包（airules）

面向个人 **Web 应用** 与 **桌面客户端（Electron / Tauri）** 开发的轻量 AI 规范与零依赖工程护栏母版库。通过薄入口路由、3 个执行闭环 Skill、冷启动模板门禁与只拦真翻车的 Git 钩子，让 AI 写出的界面克制统一、改动自带运行实证。

- **环境要求**：Node.js `>= 18`、Git（Windows 使用 Git for Windows 自带 Shell 执行钩子）。
- **作用域与安全保护**：所有命令默认**仅在当前执行目录生效**，不向本机全局安装规范文档或 Skill；`init` 不覆盖已有文件，`update` / `uninstall` 内置 Git 未提交修改保护，并自动保护原有 `AGENTS.md`、自定义 `docs/README.md` 以及已锁定、已关闭（`disabled`）或已填写的模板文档（需强制覆写/删除时显式加 `--force`）。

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

### 默认技能目录与手动触发说明

`airules init` 默认直接将 3 个配套 Skills 写入当前项目内的 `.agents/skills/`（严格一级目录 `<skill-name>/SKILL.md`，绝不写入 `~/.agents/skills/` 或任何全局目录，也不创建跨工具软链）：

- **主流工具开箱识别**：dsh / Antigravity / Codex / Cursor 等工具会直接将 `.agents/skills/` 下的技能识别为 `/` 命令（或 Codex `$` 命令），**日常无需传 `--skill-dir` 参数**（`--skill-dir` 仅在极特殊目录需求下作为可选参数保留；不需要 Skills 时可加 `--no-skill`）。
- **全部 3 个技能锁定手动触发**：`airules-setup`、`airules-verify`、`airules-review` 均声明 `disable-model-invocation: true`，仅在你手动输入 `/airules-setup`、`/airules-verify` 或 `/airules-review` 时执行，防止模型自行触发。

## 接入后的业务项目初始化

1. **补全入口**：替换目标项目 `AGENTS.md` 顶部简介注释（若原有 `AGENTS.md` 已存在，将生成的 `AGENTS.airules.md` 合并进 `AGENTS.md` 后删除）。
2. **锁定视觉主题（[DESIGN.md](./docs/design-rules/DESIGN.md)）**：首次做正式 UI 前，与 AI 对齐视觉参数、标明 `token_source` 并改为 `status: locked`（启用 `--hooks` 后，未锁定时**新增** UI 源码将被 `pre-commit` 拦截，已有老项目修改既有 UI 放行；纯后端/非 UI 项目可设为 `status: disabled` 关闭拦截，早期空壳脚手架可用 `AIRULES_ALLOW_TEMPLATE_UI=1` 临时放行）。
3. **选配推送门禁与静态护栏**：按 [automated-guardrails.md](./docs/workflow/automated-guardrails.md) 复制适合技术栈的 ESLint / Stylelint 规则；如需推主干或发版 Tag 前自动跑快速门禁，在项目 `package.json` 添加 `"airules:gate"` 脚本即可由 `pre-push` 自动触发。
4. **锁定发布配置（[release-and-deploy.md](./docs/workflow/release-and-deploy.md)）**：首次正式发版前，填写构建/打包/签名命令与回退清单，再改为 `status: locked`（未锁定时推送 `v<数字>*` Tag 将被 `pre-push` 拦截）。
5. **一键体检验收**：运行 `airules check`（或 `node scripts/check-docs.mjs`）确认 0 错误。

## 母版库维护者 / AI 须知

- **本仓库是分发母版源，不是业务项目**：严禁在本仓库中替换 `AGENTS.md` 顶部占位注释、填写 `<...>` 占位符，或将 `DESIGN.md` / `release-and-deploy.md` 改为 `status: locked`。
- **Skill 源文件位置**：本仓库的 3 个 Skill 源文件位于根目录 `skills/`（而非业务项目的 `.agents/skills/`）；保持 `AGENTS.md` 与 `docs/` 对母版专属路径（`bin/airules.mjs`、根目录 `skills/`）零耦合。
- **本地体检与钩子**：建议运行 `git config core.hooksPath scripts/git-hooks`；提交前确保 `npm run check`（`node scripts/check-docs.mjs`）与 `node bin/airules.mjs check` 均 0 错误通过。
- **新增规范文档**：归入 `docs/` 对应子目录并登记于 [docs/README.md](./docs/README.md)。
