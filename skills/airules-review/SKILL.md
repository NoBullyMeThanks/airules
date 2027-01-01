---
name: airules-review
description: >-
  Manual-only git diff audit to strip AI slop, verify design and desktop
  boundary compliance, check verification evidence, and turn recurring
  mistakes into deterministic lint or script rules. Triggered ONLY when the
  user manually invokes /airules-review; never auto-invoke on model
  initiative.
disable-model-invocation: true
---

# airules 合并/收尾前去水自审与规则沉淀 Skill

**核心目标**：像挑剔的同行一样只看真实 `git diff`（含新建未跟踪文件）和运行证据，把 AI 惯性制造的废话、越界改动与隐藏风险在合并、推送或任务收尾前清干净，并将重复踩坑沉淀成确定性护栏。

## 执行步骤

### 第 1 步：读取真实变更面（严禁凭记忆审查）

执行命令获取当前完整变更（含未跟踪新文件）：

```bash
git status --short
git diff --stat
```

- 视改动位置查看 `git diff --cached`（已暂存）或 `git diff`（工作区）；
- **检查未跟踪新建文件**：凡 `git status --short` 中以 `??` 标记的新文件，`git diff` 不会显示，必须逐一通读完整内容（或临时 `git add -N` 纳入 diff 核查）；
- 如有多提交分支，先自动探测主干分支名（按 `git show-ref --verify --quiet refs/heads/main` 优先选 `main`，否则 `master`），再执行 `git diff <base>...HEAD`。

### 第 2 步：Diff 去水（Unslop）四项核查

逐文件扫描改动，凡命中以下任一项优先当场清理或向用户指出：
1. **范围漂移**：夹带了与当前任务无关的格式化、重命名、顺手改旧代码，或遗留 `console.log` / 调试开关 / 临时文件；
2. **冗余注释与样板废话**：删除解释“这段代码在做什么”的显而易见注释（仅保留解释“为什么这么做”、非显而易见不变量或外部兼容坑的注释）；
3. **掩盖问题的危险写法**：新增空 `catch {}` 吞错、宽泛 `any` / `@ts-ignore`、**无说明理由的 `eslint-disable`**（正当豁免须同行注明原因）、无根据的静默 fallback 默认值，或删减/放宽既有测试断言；
4. **过度抽象**：为只用一次的逻辑造出无意义包装层、配置开关或兼容死代码。

### 第 3 步：Web / 桌面端规则合规核查

- **若涉及 UI 源码**：对照 `docs/design-rules/01-core-ui-rules.md`、`DESIGN.md` 与 `docs/design-rules/03-visual-judgment.md`；除脱离 Design Token 的硬编码色值/间距、排版层级与空态/加载态/错误态外，重点检查对齐对象与轴线、间距分组、同时状态（选中 + hover / focus / disabled 等）区分、反馈归属与失败后保留数据；
- **若涉及桌面客户端**：叠加对照 `docs/design-rules/02-desktop-app-rules.md`，重点检查渲染层是否越界引入主进程/Node 敏感能力、IPC 协议是否泄漏底层异常、窗口密度与原生交互习惯是否走样；
- **前端状态陷阱**：检查是否滥用 `useEffect` 同步本可直接派生的状态、是否漏清理事件监听/定时器/IPC 订阅。

### 第 4 步：证据复核与独立视角

1. 确认本轮改动已按 `airules-verify` 的影响面分级完成静态检查与运行时核验；页面/表单/共享组件/全局样式改动必须覆盖受影响消费者与相应状态，不能用局部组件截图或单测代替真实页面/窗口；若证据范围不足，先补验再放行；
2. 若当前工具环境支持派生独立上下文的子 Agent（优先使用不同模型家族），将 `git diff` 指针与验证输出交给子 Agent 做一次“专挑漏洞与弱证据”的对抗复核。

### 第 5 步：反漂移沉淀（踩坑转化）

审查收尾时按以下精简结构汇报：
- **必须修复（Blocker）**：会引发故障、越界或违背硬规则的问题（精确到 `文件:行号` 与改法）；
- **已清理 / 建议瘦身（Unslop）**：已去掉或建议删减的冗余代码与注释；
- **护栏升级建议（仅限高频重复问题）**：如果本次暴露的问题在项目里已反复出现过，直接给出一条可落地的 ESLint / Stylelint / `guard.mjs` / TypeScript 配置建议，而不是建议往 `AGENTS.md` 多写一句话。
