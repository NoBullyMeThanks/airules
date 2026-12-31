# 自动化护栏选配清单

> 核心原则：**能用脚本、Hook、Linter、CI 或平台保护机械拦住的规则，不靠大模型自觉。** 文档只保留审美克制、架构权衡与业务决策等无法程序化的判断。

## 1. 开箱即用（零依赖，随母版 `scripts/` 复制）

- **文档体检**：运行 `node scripts/check-docs.mjs`，自动校验链接与大小写、`docs/` 命名与登记、母版零耦合、`status: locked` 占位符残留、中文字体回退及 `DESIGN.md` WCAG AA 对比度。
- **原生 Git 钩子**：执行 `git config core.hooksPath scripts/git-hooks` 启用 `pre-commit` / `commit-msg` / `pre-push`（拦截 `main` 直提交、非法分支名、敏感文件、不规范 commit、强推、漏 `--no-ff` 与非法 Tag，改 `.md` 自动跑文档体检）。
- **远端平台保护**：`main` 禁直推/强推且仅允许 **Create a merge commit**；开启 **Tag Protection** 锁定 `v*`；镜像仓库开启 **Immutable Image Tags**。

## 2. 前端 / UI 与桌面端选配护栏

| 对应规范 | 推荐工具与规则 | 校验时机 |
| :--- | :--- | :--- |
| 严禁裸写色值，必须复用 Token | Stylelint `scale-unlimited/declaration-strict-value`（强制 `var(--*)`）；Tailwind 用 ESLint 禁 arbitrary 色值（如 `bg-[#xxx]`） | `pre-commit` / CI |
| 严禁引入第二套图标库 | ESLint `no-restricted-imports` 仅放行唯一指定图标库 | `pre-commit` / CI |
| 严禁用 Emoji 充当业务图标 | ESLint 规则扫描 JSX/Vue 模板中的 `\p{Extended_Pictographic}`（显式注释可豁免） | `pre-commit` / CI |
| 严禁无替代方案的 `outline: none` | Stylelint / Tailwind Lint 要求配套 `:focus-visible` 焦点环 | `pre-commit` / CI |
| 动效时长、禁过冲、尊重减弱动效 | Stylelint/PostCSS 检查时长上限、`cubic-bezier` 的 `y1/y2 ∈ [0, 1]`、全局 `@media (prefers-reduced-motion: reduce)` | 日常检查 / CI |
| 渲染对比度、移动端防溢出与热区 | Playwright + `@axe-core/playwright` 扫双模式对比度；移动端断言 `scrollWidth <= innerWidth`、交互控件 ≥ 40/44px | 全量门禁 / CI |
| 桌面端锁视口与防误选（仅桌面端） | Playwright 断言 `scrollHeight <= innerHeight`，导航/工具栏/按钮 `userSelect === 'none'` | 全量门禁 / CI |

## 3. 版本号与发布部署选配护栏

- **版本号同步与断言**：用统一 `bump-version` / `check-version` 脚本同步修改并断言 [release-and-deploy.md](./release-and-deploy.md) 第 2.2 节所有版本文件一致且匹配 Tag。
- **路径过滤解耦**：CI 用 `paths:` 按改动目录路由对应端构建；仅改 `docs/**` 夹带版本变更或 Tag 时直接拦截。
- **原子发布脚本**：把「校验打包参数无占位符 → 上传资产 → 校验 HTTP 200 与哈希 → 覆盖 `index.html`/更新策略 → 轮询 `/health` 断言 `version === X.Y.Z`」固化为单条流水线。

## 4. AI 工具路径自动触发（可选）

固定使用支持路径规则的 AI 工具时，可加一层**极薄的转发指针**（只引用 `docs/` 原文，不复制正文）以防长对话忘查路由：

- **Cursor**：`.cursor/rules/*.mdc` 配 `globs` 按前端后缀自动挂载 `docs/design-rules/*`；
- **Claude Code**：`.claude/rules/` 用 `paths:` 挂载，根目录 `CLAUDE.md` 指向 `AGENTS.md`；
- **高危命令拦截**：通过工具 `PreToolUse` Hook 对 `git push origin main`、`git tag`、`git reset --hard` 加二次人工确认。
