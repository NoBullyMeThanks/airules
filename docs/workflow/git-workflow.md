# Git 分支与发布工作流

> 门禁命令、版本文件清单、端到端发布顺序与发版检查清单见 [release-and-deploy.md](./release-and-deploy.md)。分支禁直提交、提交格式与附注 Tag 规则已由 `scripts/git-hooks/` 自动拦截。

## 1. 分支模型

| 分支 | 角色 | 规则 |
| :--- | :--- | :--- |
| `main` | 线上稳定版（受保护） | 永远与线上一致；只接收过全量门禁的 `--no-ff` 合并；正式发版打附注 Tag |
| `dev` | 日常开发 | 默认开发与待命分支 |
| `feature/<name>` | 可选功能 / 实验分支 | 从 `dev` 切出，合回 `dev` 后即删；**严禁直合 `main`** |
| `hotfix/vX.Y.Z` | 临时热修 / 回滚 | 从当前线上 Tag（无 Tag 时从 `origin/main`）切出，用完即删；**不复用长期 `hotfix`** |

- **免改版本豁免**：纯文档或独立静态页更新（口径见 [release-and-deploy.md](./release-and-deploy.md) 第 1.2 节）跳过改版本号与打 Tag，合并信息改用常规前缀（`docs:` / `fix:`）；独立静态页热修可用 `hotfix/<desc>`。
- **动文件前先查分支**：运行 `git branch --show-current`，若在 `main` 先切走。

## 2. 合并与操作纪律

- **合并策略**：合入 `main` 统一 `--no-ff`（若提示 `Already up to date` 立即停下确认，不得继续打 Tag）；`main → dev` 仅落后时允许快进；**严禁对共享分支 `dev` 执行 rebase**；合并前先 `git fetch origin` / `git pull`。
- **暂存与 Shell**：PowerShell 5.1 逐行执行命令，不用 `&&`；提交前先 `git status`，默认按路径精确暂存 `git add <文件>`（仅确认整树无杂文件时才用 `git add -A`）。
- **提交与 Tag**：遵循 Conventional Commits（发版合并 `chore(release): vX.Y.Z`、热修 `fix: 热修 vX.Y.Z`、回滚 `revert: 回滚 vX.Y.Z`），一次提交只做一件事；附注 Tag（`-a`）打在 `main` 合并节点，严禁删改复用。
- **远端 `main` 禁直推（PR/MR 模式）等效流程**：将下文第 5 步本地合并与推送替换为：推送源分支（`dev` / `hotfix/*`）→ 提指向 `main` 的 PR/MR → 仅选 **Create a merge commit**（禁 Squash/Rebase）→ 合入后本地 `git checkout main`、`git pull origin main`，再在合并节点打并推送附注 Tag（或通过平台 Release 创建）。

## 3. 场景 1：日常开发与上线（dev → main）

```powershell
# 1. 同步 dev
git checkout dev
git pull origin dev

# 2. 开发、跑日常检查、精确暂存并推送
git status
git add <本次改动的文件路径>
git commit -m "feat(scope): 功能描述"
git push origin dev

# 3. 预合 main（origin/main 领先 dev 时执行）
git fetch origin
git merge origin/main
# 有冲突：解决后分别执行 git add <已解决冲突的文件>、git commit

# 4. 统一版本号为 X.Y.Z 并跑全量门禁（免改版本跳过改号与本提交；若第 3 步有合并仍须 push dev）
git status
git add <版本声明文件路径>
git commit -m "chore: 发布版本号升级至 X.Y.Z"
git push origin dev

# 5. 合并 main、按 release-and-deploy.md 第 3 节部署核验、推送并打 Tag（需用户明确确认）
git checkout main
git pull origin main
git merge --no-ff dev -m "chore(release): vX.Y.Z"
git push origin main
git tag -a vX.Y.Z -m "release: vX.Y.Z 发版说明"
git push origin vX.Y.Z

# 6. 回到 dev 待命
git checkout dev
```

### 3.1 可选：`feature/*` 隔离大重构或并行功能

```powershell
git checkout dev
git pull origin dev
git checkout -b feature/feat-name
# ... 开发、日常检查、提交 ...

git checkout dev
git pull origin dev
git merge --no-ff feature/feat-name -m "feat(scope): 合并 feature/feat-name"
git push origin dev
git branch -d feature/feat-name
```

## 4. 场景 2：线上紧急修 Bug（hotfix/* → main & dev）

> **严禁基于 `dev` 修线上 Bug**；**必须先同步 `dev`，确认无误后再删 `hotfix` 分支**。以下假设当前线上为 `v1.0.3`、下一补丁为 `v1.0.4`，执行时替换为真实版本号。

```powershell
# 1. 对齐最新 main 与远端 Tag，并从当前线上 Tag 切出（无 Tag 改为 origin/main）
git checkout main
git pull origin main
git fetch origin --tags
git checkout -b hotfix/v1.0.4 v1.0.3

# 2. 修复、跑日常检查并提交
git status
git add <本次修复的文件路径>
git commit -m "fix(scope): 修复线上 xxx 问题"
git push origin hotfix/v1.0.4

# 3. 统一版本号为 1.0.4 并跑全量门禁
git status
git add <版本声明文件路径>
git commit -m "chore: 发布版本号升级至 1.0.4"
git push origin hotfix/v1.0.4

# 4. 合并 main、按 release-and-deploy.md 第 3 节部署核验、推送并打 Tag（需用户明确确认）
git checkout main
git pull origin main
git merge --no-ff hotfix/v1.0.4 -m "fix: 热修 v1.0.4"
git push origin main
git tag -a v1.0.4 -m "hotfix: 修复 xxx 问题"
git push origin v1.0.4

# 5. 先同步 dev，再删临时分支
git checkout dev
git pull origin dev
git merge main -m "chore: 同步 hotfix 至 dev"
# 有冲突：解决后分别执行 git add <已解决冲突的文件>、git commit
git push origin dev

git branch -d hotfix/v1.0.4
git push origin --delete hotfix/v1.0.4
```

## 5. 场景 3：线上故障紧急回滚（revert → 安全回退）

> 以下假设故障版本为 `v1.0.3`，回滚后的新补丁号为 `v1.0.4`。

### 5.1 第一阶段：先止血，再改代码

先按 [release-and-deploy.md](./release-and-deploy.md) 第 6 节将线上切回上一个已冻结的可用构建/镜像，不要等代码回滚重构建。

### 5.2 第二阶段：代码层非破坏性回退

```powershell
# 1. 对齐 main 与 Tag，从故障版本切出临时分支
git checkout main
git pull origin main
git fetch origin --tags
git checkout -b hotfix/v1.0.4 v1.0.3

# 2. 非破坏性撤销（生成普通反向提交 R；-m 1 表示以 main 侧第一父提交为保留基准）
git revert -m 1 v1.0.3
# 若 Tag 未指向合并提交改用 git revert -m 1 <merge-commit>；回滚单提交改用 git revert <commit>
# 有冲突：解决后分别执行 git add <已解决冲突的文件>、git revert --continue

# 3. 统一版本号为 1.0.4、跑全量门禁并推送
git status
git add <版本声明文件路径>
git commit -m "chore: 发布版本号升级至 1.0.4"
git push origin hotfix/v1.0.4

# 4. 合并 main、按 release-and-deploy.md 第 3 节发布核验并打 Tag（需用户明确确认）
git checkout main
git pull origin main
git merge --no-ff hotfix/v1.0.4 -m "revert: 回滚 v1.0.3"
git push origin main
git tag -a v1.0.4 -m "revert: 回滚 v1.0.3 故障改动"
git push origin v1.0.4
```

> **⚠ 停下来先向用户确认功能取舍！** 直接把 `main` 合回 `dev` 会抹掉 `dev` 中 `v1.0.3` 的功能代码。

**路径 A：保留功能，修完重发（默认推荐）**

- 不要把 `main` 同步回 `dev`；仍在 `main` 上清理临时分支后切回 `dev` 修复：

```powershell
git branch -d hotfix/v1.0.4
git push origin --delete hotfix/v1.0.4
git checkout dev
```

- **下次重发前必做 `revert-of-revert`**（否则旧功能会因曾合入 `main` 而静默丢失）：从 `origin/main` 切分支撤销单提交 `R` 并合回 `dev`，再按场景 1 发 `v1.0.5`：

```powershell
git fetch origin
git log --no-merges --oneline v1.0.3..v1.0.4  # 定位普通提交 R（不是 v1.0.4 合并提交）
git checkout -b feature/reapply-v1.0.3 origin/main
git revert <R>                                 # 普通提交不加 -m 1；版本号冲突保留 1.0.4 后 git add <冲突文件>、git revert --continue

git checkout dev
git pull origin dev
git merge --no-ff feature/reapply-v1.0.3 -m "chore: 撤销 v1.0.4 回滚以重新上线功能"
git branch -d feature/reapply-v1.0.3
```

**路径 B：确定彻底放弃该功能**

```powershell
git checkout dev
git pull origin dev
git merge main -m "chore: 同步回滚至 dev"
git push origin dev
git branch -d hotfix/v1.0.4
git push origin --delete hotfix/v1.0.4
```

---

发版前版本号、门禁、构建部署与线上核验清单统一见 [release-and-deploy.md](./release-and-deploy.md) 第 7 节。
