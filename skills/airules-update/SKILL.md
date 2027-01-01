---
name: airules-update
description: >-
  Manual-only upgrade, migration, and check-fix workflow for projects already
  using airules. Triggered ONLY when the user manually invokes /airules-update;
  never auto-invoke on model initiative.
disable-model-invocation: true
---

# airules 已有项目升级与迁移收尾 Skill

面向**已经接入过 airules 的业务项目**：用确定性 CLI 同步最新通用规范、脚本与 Skills，再由 Agent 无损清理旧版残留、同步索引/路由并把 `airules check` 修到 0 错误。

## 执行原则

1. **绝不覆盖已锁定模板**：严禁使用 `--overwrite-locked` 覆盖已标记 `status: locked` / `disabled` 的 `DESIGN.md` 或 `release-and-deploy.md`；需要覆盖未提交的旧版通用规范/脚本时，先确认无项目私有修改，再使用 `airules update --force`（`--force` 仍自动保护已锁定模板）。
2. **仅作用于当前项目，绝不写全局目录**：所有改动限于当前项目目录，不写入 `~/.agents/skills/` 或任何全局路径，不建软链桥。
3. **保护业务私有资产**：删除旧版 `.airules/` 或更新 `docs/README.md`、`AGENTS.md` 前，先核对其中是否包含项目私有技能、私有文档或业务约定，全部无损保留。

## 标准执行步骤

### 第 1 步：探测状态并安全同步通用文件

1. 探测 CLI 可用性（不可用时降级为 `npx --yes github:NoBullyMeThanks/airules ...`）并查看当前状态：
   ```bash
   airules --version
   airules status
   ```
   - 若项目尚未接入 `airules`，提示用户改用 `/airules-setup` 执行首次接入。
2. 执行确定性同步（独立 Git 仓库根且无其他自定义 `core.hooksPath` 时加 `--hooks`）：
   ```bash
   airules update --hooks
   ```
   - 若 CLI 因“未跟踪的旧版通用规范/脚本与母版内容不一致”中止：核对冲突列表，确认均属于旧版母版文件且无项目私有定制后，再执行 `airules update --hooks --force`（仍自动保护已锁定模板）。

### 第 2 步：清理旧版退役文件与旧技能目录

根据 `airules update` 摘要提示按需清理：
1. **已退役母版文档**（如 `docs/workflow/git-workflow.md`）：检查无项目私有内容后删除；
2. **旧版技能目录 `.airules/skills/`**：检查里面是否仅含旧版 `airules-*` 技能；若无用户自写私有技能，删除 `.airules/`（若发现私有技能，停下来向用户确认是否迁移至 `.agents/skills/`）。

### 第 3 步：无损同步 `docs/README.md` 与 `AGENTS.md`

因为 CLI 会保护项目自定义索引与入口文件，由 Agent 完成无损对齐：
1. **同步 `docs/README.md`**：
   - 完整保留项目私有业务文档登记；
   - 补登记母版新增的规范文档（如 `docs/design-rules/03-visual-judgment.md`）；
   - 移除已退役文档链接，并将说明中的 `.airules/skills/` 统一为 `.agents/skills/`。
2. **同步根目录 `AGENTS.md`**：
   - 完整保留原项目简介、技术栈、命令与业务约定；
   - 将路由表中的 `.airules/skills/` 统一替换为 `.agents/skills/`；
   - 移除已退役文档路由，补齐母版新增路由行（如 `03-visual-judgment.md`）与手动 `/` 触发约定（若有冲突先停下来向用户确认）。

### 第 4 步：修复 `airules check` 剩余报错并交付验收报告

运行体检：
```bash
airules check
```
- 若存在 `FAIL`（如孤儿文档、断链或 `DESIGN.md` 对比度不达标）：
  - 文档索引/链接类报错直接按规则修复；
  - 若涉及调整已锁定 `DESIGN.md` 中的色值（如 `--color-border-strong` 对比度低于 `3.0:1`），给出最小色值调整建议，在用户确认后（或按用户当前明确指令）同步更新 `DESIGN.md` 与代码中的 `token_source`；
- 复跑 `airules check` 与 `airules status`，确认 **0 错误通过** 后，向用户输出精简升级摘要（同步了什么、清理了什么、修复了哪几条体检项）。
