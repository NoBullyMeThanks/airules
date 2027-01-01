# 自动化护栏选配清单

> 核心原则：**能用脚本、Hook、Linter、CI 或类型系统机械拦住的规则，不靠大模型自觉。** 文档只保留审美克制、架构权衡与业务决策等无法程序化的判断。

## 1. 开箱即用（零依赖，随母版 `scripts/` 复制）

- **文档与 Skill 体检**：运行 `node scripts/check-docs.mjs`（或 `airules check`），自动校验 `AGENTS.md` 结构与技能路由路径、本地链接与大小写、`docs/` 命名与登记、母版零耦合、已安装 Skills（默认 `.agents/skills/<name>/SKILL.md`）的一级目录结构/YAML frontmatter 与手动触发声明、`status: locked` 占位符残留（支持 `status: disabled` 显式关闭）、中文字体回退及 `DESIGN.md` WCAG AA 对比度。
- **原生 Git 守护钩子**：执行 `git config core.hooksPath scripts/git-hooks`（或 `airules init --hooks`）启用 `pre-commit` / `commit-msg` / `pre-push`：
  - `pre-commit`：拦截敏感密钥文件与暂存区新增行中的高置信度硬编码密钥（可用 `AIRULES_SKIP_SECRET_SCAN=1` 应急跳过）、拦截超大文件（默认 `> 2 MB`，可用 `AIRULES_MAX_FILE_MB` 临时放行）、业务项目**新增** UI 源码时拦截未锁定的 `DESIGN.md`（放行老项目既有 UI 修改与 `status: disabled` 纯非 UI 项目，空壳初始化可用 `AIRULES_ALLOW_TEMPLATE_UI=1` 临时放行）、改动规范文档或 Skills 时自动运行 `scripts/check-docs.mjs`；
  - `commit-msg`：仅校验提交信息非空，不强制 Conventional Commits 前缀；
  - `pre-push`：禁止删除或强推 `main` / `master`、禁止删改已发布的 `v<数字>*` 版本 Tag、推送 `v<数字>*` Tag 时校验 `release-and-deploy.md` 已锁定（可用 `AIRULES_ALLOW_TEMPLATE_RELEASE=1` 临时放行），并自动运行 `package.json` 中可选的 `scripts["airules:gate"]`（可用 `AIRULES_SKIP_GATE=1` 临时跳过）。

## 2. 前端 / UI 与桌面端选配护栏总览

| 对应规范 | 推荐工具与规则 | 校验时机 |
| :--- | :--- | :--- |
| 严禁裸写色值，必须复用 Token（`01` 第 1 节） | Stylelint `scale-unlimited/declaration-strict-value` + ESLint 禁 Tailwind arbitrary 色值与内联裸色值 | `pre-commit` / CI |
| 严禁引入第二套图标库（`01` 第 1 节） | ESLint `no-restricted-imports` 仅放行唯一指定图标库 | `pre-commit` / CI |
| 严禁用 Emoji 充当业务图标（`01` 第 2 节） | ESLint `no-restricted-syntax` 扫描 JSX 文本中的 `\p{Emoji_Presentation}` | `pre-commit` / CI |
| 严禁无替代方案的 `outline: none` 与弹性过冲动效（`01` 第 3 节） | Stylelint `declaration-property-value-disallowed-list` 拦截裸 `outline: none/0` 与 `cubic-bezier` 过冲曲线 | `pre-commit` / CI |
| 仓库级密钥与凭据泄露兜底 | `gitleaks` 或 `secretlint`（在开箱 `guard.mjs` 高置信度规则之外覆盖更多云商与 Token 格式） | `pre-commit` / CI |
| 桌面端渲染层跨层导入边界（`02` + `airules-review`） | ESLint `no-restricted-imports` 按渲染层目录禁止直引 `electron`、Node 内置模块或主进程源码 | `pre-commit` / CI |
| React `useEffect` 易错用法与状态派生陷阱（`airules-review`） | `react-hooks/exhaustive-deps` + `eslint-plugin-react-you-might-not-need-an-effect` | `pre-commit` / CI |
| 渲染对比度、移动端防溢出与热区（`01` 第 3 节） | Playwright + `@axe-core/playwright` 扫双模式对比度；移动端断言 `scrollWidth <= innerWidth`、触控热区 ≥ 40/44px | 验收 / CI |
| 桌面端锁视口与防误选（`02` 第 1 节，仅桌面端） | Playwright 断言 `scrollHeight <= innerHeight`，导航/工具栏/按钮 `userSelect === 'none'` | 验收 / CI |
| 状态组合与焦点保持（[03 第 3 节](../design-rules/03-visual-judgment.md)） | Playwright 模拟选中 + hover、选中 + focus、宽度切换与触摸点击；断言状态仍可区分、焦点保持或合理回退、触屏无 hover 残留 | 验收 / CI |
| 反馈归属与失败保留（[03 第 4 节](../design-rules/03-visual-judgment.md)） | 组件/集成测试：来源面板关闭后应用级 Toast 仍存在；删除失败保留原行；就地提示出现后相邻元素位置稳定 | 验收 / CI |

> 对齐、分组与留白观感需要结合真实页面判断，不能用硬编码像素断言或 Lint 强行机器化；自动化只覆盖上面可稳定判定的状态区分、焦点行为、反馈存活与失败保留。

## 3. 可直接复制的 Linter 规则片段（按需粘贴到宿主项目）

> 以下片段均从 `docs/design-rules/01-core-ui-rules.md` 与 `docs/design-rules/02-desktop-app-rules.md` 中可客观静态判定的条目提炼，可直接按项目技术栈裁剪合入 `stylelint.config.mjs` 与 `eslint.config.mjs`（ESLint 9 Flat Config）。

### 3.1 Stylelint：拦截裸写色值、粗暴 `outline: none` 与弹性过冲动效

需安装：`pnpm add -D stylelint stylelint-declaration-strict-value`

```js
// stylelint.config.mjs
export default {
  plugins: ['stylelint-declaration-strict-value'],
  rules: {
    // 1. 严禁裸写色值，必须通过 Design Token（var(--*)）引用（对应 01 第 1 节）
    'scale-unlimited/declaration-strict-value': [
      ['/color$/', 'background-color', 'border-color', 'outline-color', 'fill', 'stroke'],
      {
        ignoreValues: ['transparent', 'inherit', 'currentColor', 'none', 'initial'],
        ignoreFunctions: false, // 防止放行裸写的 rgb() / rgba() / hsl() / oklch()
        disableFix: true,
        message: '禁止裸写色值，请使用 DESIGN.md 中声明的 CSS Token（var(--color-*)）。',
      },
    ],

    // 2. 禁止无替代方案的 outline: none / 0 与弹性过冲 cubic-bezier（对应 01 第 3 节）
    'declaration-property-value-disallowed-list': [
      {
        outline: ['none', '0', '0px'],
        '/^(transition|animation)(-timing-function)?$/': [
          // 拦截 y1 或 y2 超出 [0, 1]（负数、1.x 或 >= 2 含 10/12 等多位数，放行 1 / 1.0）的弹性过冲贝塞尔曲线
          /cubic-bezier\(\s*[^,]+,\s*(?:-\d*\.?\d+|1\.0*[1-9]\d*|1\d+(?:\.\d+)?|[2-9]\d*(?:\.\d+)?)\s*,/i,
          /cubic-bezier\(\s*[^,]+,\s*[^,]+,\s*[^,]+,\s*(?:-\d*\.?\d+|1\.0*[1-9]\d*|1\d+(?:\.\d+)?|[2-9]\d*(?:\.\d+)?)\s*\)/i,
        ],
      },
      {
        message: '禁止裸写 outline: none/0（请保留 :focus-visible 焦点环）或弹性过冲 cubic-bezier 动效。',
      },
    ],
  },
};
```

> 若项目本身维护 `src/styles/tokens.css`（即 `DESIGN.md` 中的 `token_source`），可在 Stylelint `overrides` 中对该单文件关闭 `scale-unlimited/declaration-strict-value`。

### 3.2 ESLint（Flat Config）：硬编码色值逃逸、图标库单一化、禁 Emoji 图标

```js
// eslint.config.mjs（片段，合并到你的 UI 源码配置块）
export const airulesUiRules = {
  files: ['src/**/*.{ts,tsx,js,jsx}'],
  rules: {
    // 1. 严禁引入第二套图标库（示例以 lucide-react 为唯一图标库，按项目 DESIGN.md 调整）
    'no-restricted-imports': [
      'error',
      {
        paths: [
          { name: '@heroicons/react/24/outline', message: '请统一使用项目既定图标库，禁止引入第二套图标库。' },
          { name: '@heroicons/react/24/solid', message: '请统一使用项目既定图标库，禁止引入第二套图标库。' },
          { name: '@phosphor-icons/react', message: '请统一使用项目既定图标库，禁止引入第二套图标库。' },
          { name: 'react-icons', message: '请统一使用项目既定图标库，禁止引入第二套图标库。' },
          { name: '@ant-design/icons', message: '请统一使用项目既定图标库，禁止引入第二套图标库。' },
        ],
        patterns: [
          { group: ['react-icons/*'], message: '请统一使用项目既定图标库，禁止引入第二套图标库。' },
        ],
      },
    ],

    // 2. 拦截 Tailwind arbitrary 色值（如 bg-[#123456] / text-[rgb(...)]）、内联裸色值与 JSX Emoji 图标
    'no-restricted-syntax': [
      'error',
      {
        selector:
          'JSXAttribute[name.name="className"] Literal[value=/\\b(?:bg|text|border|ring|fill|stroke|outline|from|via|to)-\\[(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\\([^\\]]+\\))\\]/]',
        message: '禁止使用 Tailwind 裸色 arbitrary class，请改用 DESIGN.md 对应的语义 Token 类名。',
      },
      {
        selector:
          'JSXAttribute[name.name="style"] Property[key.name=/^(color|backgroundColor|borderColor|fill|stroke)$/] > Literal[value=/^(?:#[0-9a-fA-F]{3,8}|rgba?\\(|hsla?\\()/i]',
        message: '禁止在 inline style 中裸写色值，请改用 var(--color-*)。',
      },
      {
        selector: 'JSXText[value=/\\p{Emoji_Presentation}/u]',
        message: '严禁用系统 Emoji 充当业务图标（不会误伤 ©/®/™；如确为文案内容请加 eslint-disable-next-line 并说明原因）。',
      },
    ],
  },
};
```

### 3.3 ESLint（Flat Config）：Electron / Tauri 桌面端渲染层跨层导入边界

> **重要提醒**：ESLint Flat Config 对同一匹配文件的**同名规则不会自动合并**（后一项会直接覆盖前一项）。如果项目在重叠的 `files` 范围中同时配置了多段 `no-restricted-imports`（如 3.2 与 3.3）或 `no-restricted-syntax`，请务必把对应条目合并进同一个规则数组中。

仅桌面端项目启用，按实际目录名微调 `files` 范围（例如 Electron 的 `src/renderer/**` 或 Tauri 的前端 `src/**`）：

```js
// eslint.config.mjs（桌面端渲染层隔离片段）
export const airulesDesktopBoundaryRules = {
  files: ['src/renderer/**/*.{ts,tsx,js,jsx}'], // Tauri 项目可改为 ['src/**/*.{ts,tsx,js,jsx}']
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: 'electron',
            message: '渲染层严禁直接导入 electron，请通过 preload contextBridge 暴露受控 IPC 接口。',
          },
          {
            name: 'fs',
            message: '渲染层严禁直接调用 Node 文件系统，请经由主进程 / Tauri Command 代理并做权限校验。',
          },
          {
            name: 'child_process',
            message: '渲染层严禁直接启动子进程，请收口到主进程 / Rust 后端。',
          },
        ],
        patterns: [
          {
            group: ['node:*', 'fs/*', 'path', 'os', 'crypto'],
            message: '渲染层严禁直接依赖 Node 内置能力，请通过受控 IPC 边界访问。',
          },
          {
            // 按实际主进程目录名调整（避免写过宽的 '**/main/**' 误伤 layouts/main 等前端目录）
            group: ['**/electron/main/**', '../main/*', '../../main/*'],
            message: '渲染层严禁跨层导入主进程实现代码（仅允许导入共享的纯类型契约文件）。',
          },
        ],
      },
    ],
  },
};
```

### 3.4 ESLint（Flat Config）：React `useEffect` 易错用法防护

需安装：`pnpm add -D eslint-plugin-react-hooks eslint-plugin-react-you-might-not-need-an-effect`

```js
// eslint.config.mjs（React 状态与副作用防护片段）
import reactHooks from 'eslint-plugin-react-hooks';
import reactYouMightNotNeedAnEffect from 'eslint-plugin-react-you-might-not-need-an-effect';

export const airulesReactEffectRules = [
  {
    files: ['src/**/*.{ts,tsx,js,jsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      // 强制补齐依赖数组，防陈旧闭包与漏清理引发的竞态 Bug
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  // 直接使用插件官方推荐预设，拦截可用渲染期派生或事件处理替代的冗余 useEffect（避免不同插件版本的规则名差异）
  {
    ...reactYouMightNotNeedAnEffect.configs.recommended,
    files: ['src/**/*.{ts,tsx,js,jsx}'],
  },
];
```

## 4. 版本号、发布与最小 CI 门禁

- **推送前门禁（`airules:gate`）**：在 `package.json` 中配置一条快速门禁脚本（如 `"airules:gate": "pnpm typecheck && pnpm lint"`），启用钩子后推送 `main` / `master` 或 `v<数字>*` Tag 时自动执行。
- **密钥泄露进阶扫描（可选）**：对多云密钥或多人协作仓库，建议在 CI 或本地额外接入 `gitleaks` / `secretlint`，补齐 `guard.mjs` 高置信度规则之外的凭据格式。
- **版本号同步与断言**：多版本文件项目（如 Tauri 的 `package.json` + `tauri.conf.json` + `Cargo.toml`）建议配一条 `check-version` 脚本，在发版前断言全部版本声明一致且匹配当前 Tag。
- **原子发布脚本**：把「校验打包参数无占位符 → 构建签名 → 上传资产 → 校验 HTTP 200 与哈希 → 切换入口/更新清单」固化为单条命令或 GitHub Actions 工作流。
- **最小 GitHub Actions CI 门禁（兜底本地 `--no-verify` 绕过）**：

```yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci && node scripts/check-docs.mjs && npm run airules:gate
```

## 5. AI 工具路径自动触发（可选）

固定使用支持路径规则的 AI 工具时，可加一层**极薄的转发指针**（只引用 `docs/` 原文，不复制正文）以防长对话忘查路由：

- **Cursor**：`.cursor/rules/*.mdc` 配 `globs` 按前端后缀自动挂载 `docs/design-rules/*`；
- **Claude Code**：`.claude/rules/` 用 `paths:` 挂载，根目录 `CLAUDE.md` 指向 `AGENTS.md`；
- **高危命令拦截**：通过工具 `PreToolUse` Hook 对 `git push --force`、`git tag`、`git reset --hard` 加二次人工确认。
