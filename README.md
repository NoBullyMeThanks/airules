# airules — 个人轻量 AI 规范与零依赖工程护栏

面向个人 **Web 应用** 与 **桌面客户端（Electron / Tauri）** 开发的 AI 规范母版与工程护栏工具包。把这套母版一键接入业务项目后，会在项目内落地 4 块内容：

- **`AGENTS.md`（AI 总入口）**：写清 4 条全局硬规则与按场景路由表，让 AI 平时写代码时自动查对应规范，不靠记忆发挥。
- **[docs/](./docs/README.md)（规范与红线库）**：涵盖通用 UI 审美、[视觉判断与交互契约](./docs/design-rules/03-visual-judgment.md)（对齐 / 间距分组 / 状态组合 / 反馈归属）、桌面端规范、[DESIGN.md](./docs/design-rules/DESIGN.md) 视觉真源、技术提案模板、[release-and-deploy.md](./docs/workflow/release-and-deploy.md) 发版清单与 [automated-guardrails.md](./docs/workflow/automated-guardrails.md) 静态护栏片段。
- **`.agents/skills/`（4 个纯手动 `/` 命令）**：`/airules-setup`（新项目首次接入与卸载）、`/airules-update`（老项目升级迁移与报错自动修复）、`/airules-verify`（静态 + 真机/浏览器实证验收）、`/airules-review`（提交前 Diff 去水自审），均声明 `disable-model-invocation: true`，绝不乱自动触发。
- **`scripts/`（零依赖体检与 Git 守护钩子）**：不卡分支名与提交前缀，只拦截密钥泄露、超大文件、未锁模板新建 UI / 推发版 Tag、强推主干等真翻车场景。

> **环境与安全边界**：需 Node.js `>= 18` 与 Git（Windows 使用 Git for Windows 自带 Shell 执行钩子）。所有命令默认**仅作用于当前项目目录**，绝不写入 `~/.agents/skills/` 或任何本机全局目录，也不创建跨工具软链。

---

## 快速上手（3 步）

### 第 1 步：一次性注册 `airules` 短命令

在本母版库根目录执行一次（仅注册 CLI 命令入口，不向全局安装规范或 Skill）：

```powershell
npm link
```

> 取消全局命令入口：`npm unlink -g airules`
> 未克隆本仓库或换新电脑时，可直接免装运行：`npx --yes github:NoBullyMeThanks/airules init --hooks`

### 第 2 步：切到业务项目根目录接入

```powershell
airules init --hooks
```

- 默认直接将 4 个 Skills 写入当前项目内的 `.agents/skills/<skill-name>/SKILL.md`，**dsh / Antigravity / Codex / Cursor 等主流工具开箱识别为 `/` 命令（Codex 为 `$` 命令）**，无需传 `--skill-dir` 参数。
- 绝不覆盖项目已有文件；若目标项目已接入过 `airules`，`init` 会直接提示改用 `airules update`（不写入半吊子文件）；若新项目原本就有 `AGENTS.md`，会保留原文件并生成临时文件 `AGENTS.airules.md` 供下一步无损合并。

### 第 3 步：在 AI 对话中敲 `/airules-setup` 完成初始化收尾

接入完成后，在业务项目里手动输入 **`/airules-setup`**，AI 会带你完成冷启动（未经你确认绝不擅自锁定模板）：

1. **收尾 `AGENTS.md`**：自动替换顶部项目简介占位注释；若存在 `AGENTS.airules.md`，会完整保留原 `AGENTS.md` 内容并将规范骨架无损合并进去，随后删除临时文件。
2. **处理视觉真源（[DESIGN.md](./docs/design-rules/DESIGN.md)）**：
   - 做 UI 的项目：首次正式写 UI 前定好 Token 并改为 `status: locked`（未锁前 `pre-commit` 只拦**新增** UI 文件，修改老 UI 放行；空壳脚手架可用 `AIRULES_ALLOW_TEMPLATE_UI=1` 临时放行）。
   - 纯后端 / CLI / 脚本项目：顶部改为 `status: disabled` 彻底关闭 UI 拦截。
3. **处理发版清单（[release-and-deploy.md](./docs/workflow/release-and-deploy.md)）**：平时不用管，首次准备打 `v<数字>*` 发版 Tag 前再填写构建/签名/回退步骤并改为 `status: locked`。

---

## 日常开发怎么用

- **平时写代码（自动生效）**：直接向 AI 提需求即可。AI 读取根目录 `AGENTS.md` 后会按改动范围自动查阅 `docs/`（写前端读 UI 规范，涉及布局、状态或反馈时追加 [03-visual-judgment.md](./docs/design-rules/03-visual-judgment.md)，写桌面端叠加桌面规范，纯后端不加载 UI 文档）。
- **老项目升级（手动敲 `/airules-update`）**：同步母版最新通用规范与脚本，自动清理退役旧文件与旧 `.airules/` 目录、无损对齐 `docs/README.md` 与 `AGENTS.md`，并修复 `airules check` 报错至 0 错误。
- **写完要验收（手动敲 `/airules-verify`）**：强制 AI 按序跑通类型检查/单测 + 启动应用/浏览器实测，输出可核验的真实运行证据。
- **提交前自审（手动敲 `/airules-review`）**：让 AI 只看真实 `git diff`（含新建未跟踪文件），清理冗余注释、调试残留与越界改动，并将高频踩坑沉淀为 Lint / 脚本规则。
- **正常 `git commit` / `git push`**：commit message 非空即可，无需遵守特定分支名或前缀；如需在推主干或发版 Tag 前自动跑快速门禁，在项目 `package.json` 添加 `"airules:gate"` 脚本即可由 `pre-push` 自动执行（也可按 [automated-guardrails.md](./docs/workflow/automated-guardrails.md) 按需复制 ESLint / Stylelint 规则）。

---

## 常用 CLI 命令速查

以下命令均在**业务项目根目录**执行（默认只作用于当前目录）：

| 命令 | 用途 |
| :--- | :--- |
| `airules init --hooks` | 首次接入套件、4 个 Skills（`.agents/skills/`）并启用 Git 钩子（已接入项目会自动引导改用 `update`；可先加 `--dry-run` 预览） |
| `airules status` | 只读查看接入完整度、模板锁定状态、Skills 与 Git 钩子状态 |
| `airules update --hooks` | 同步母版最新通用规范、脚本与 Skills（自动保护未提交变更、已锁/`disabled`/已填模板、自定义 `docs/README.md` 与 `AGENTS.md`；升级后有残留或体检报错可在 AI 中敲 `/airules-update` 自动收尾） |
| `airules check` | 运行规范体检（链接、大小写、`docs/` 登记、`.agents/skills/` 一级结构与手动触发声明、占位符、WCAG AA 对比度） |
| `airules uninstall --dry-run`<br>`airules uninstall` | 安全卸载 `airules` 套件与钩子配置（仅删除 `airules-*` 技能，保留第三方技能、自定义文档与已锁模板；`.agents/` 彻底变空时自动清理） |
| `airules help [命令]` | 查看总帮助或指定子命令的全部参数与保护机制（如 `airules help uninstall`） |

> **可选参数**：不需要安装 Skills 可加 `--no-skill`；极特殊目录需求下保留可选 `--skill-dir <目录>`；`update --force` 仅忽略 Git 未提交保护与 `docs/README.md` 保护（**仍自动保护已锁模板**），重置已锁模板须显式加 `--overwrite-locked`。

> **升级提示**：母版新增规范文档时，`airules update` 会补齐新文档文件，但不会覆盖项目已有的 `docs/README.md` 与 `AGENTS.md`；在 AI 中手动敲 **`/airules-update`** 即可自动清理旧版残留、无损合并新文档链接与路由，并将体检修到 0 错误。

---

## 母版库维护者 / AI 须知

- **本仓库是分发母版源，不是业务项目**：严禁在本仓库中替换 `AGENTS.md` 顶部占位注释、填写 `<...>` 占位符，或将 `DESIGN.md` / `release-and-deploy.md` 改为 `status: locked`。
- **Skill 源文件位置**：本仓库的 4 个 Skill 源文件位于根目录 `skills/`（而非业务项目的 `.agents/skills/`）；保持 `AGENTS.md` 与 `docs/` 对母版专属路径（`bin/airules.mjs`、根目录 `skills/`）零耦合。
- **本地体检与钩子**：建议运行 `git config core.hooksPath scripts/git-hooks`；提交前确保 `npm run check`（`node scripts/check-docs.mjs`）与 `node bin/airules.mjs check` 均 0 错误通过。
- **新增规范文档**：归入 `docs/` 对应子目录并登记于 [docs/README.md](./docs/README.md)。
