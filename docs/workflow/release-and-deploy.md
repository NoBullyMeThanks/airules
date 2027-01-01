---
status: template   # template = 通用母版（通用红线开箱生效，项目配置待填） | locked = 已按本项目技术栈锁定
project: "<项目名称>"
---

# 版本号、打包签名与发布回退清单

> 本文档第 1、5 节通用红线开箱生效；未锁定为 `status: locked` 前的停机确认要求见 [AGENTS.md](../../AGENTS.md) 硬规则第 1 条（启用 Git 钩子后，推送 `v*` Tag 时若本文件仍为 `status: template` 将被 `pre-push` 拦截）。首次正式发版前填完第 2、3 节，在第 4、6 节删去未用形态块，最后改为 `status: locked`。

## 1. 通用红线

- **版本号唯一**：全仓库共用一套 SemVer `X.Y.Z`（如 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml` 同步更新，不出现漂移版本）。
- **产物与版本 Tag 不可变**：已发布的构建产物、安装包、容器镜像与 `vX.Y.Z` Tag 一经发出即冻结，**严禁删除或覆盖旧 Tag**；发现线上缺陷直接递增补丁号 `X.Y.(Z+1)` 重发或回退产物。
- **未确认不发版**：未经用户明确确认，严禁推送生产部署、上传公开 Release 或打正式发布 Tag（见 [AGENTS.md](../../AGENTS.md) 硬规则第 4 条）。
- **仅改文档 / 独立静态文案**：不升版本号、不打 `v*` Tag。

## 2. 门禁、版本文件与线上核验（接入时填写）

### 2.1 发布前全量门禁

| 阶段 | 命令 | 说明 |
| :--- | :--- | :--- |
| 推送前快速门禁（可选 `airules:gate`） | `<例如：pnpm run airules:gate>` | 在 `package.json` 的 `scripts` 中定义（如 `"airules:gate": "pnpm typecheck && pnpm lint"`），`pre-push` 自动触发 |
| 发版前全量门禁 | `<例如：pnpm run release:gate>` | 在 `package.json` 的 `scripts` 中定义（如 `"release:gate": "pnpm typecheck && pnpm test && pnpm build"`），由包管理器处理 `&&` 短路，切勿在 PowerShell 5.1 中用 `;` 拼接（前序失败不会中止） |

### 2.2 版本声明文件清单

| 位置 | 取值 | 作用 |
| :--- | :--- | :--- |
| `<例如：package.json>` | `X.Y.Z` | 仓库与前端构建版本 |
| `<例如：src-tauri/tauri.conf.json / src-tauri/Cargo.toml>` | `X.Y.Z` | Tauri 桌面端打包版本（非 Tauri 可删） |
| `<例如：apps/desktop/package.json>` | `X.Y.Z` | Electron 打包版本（非 Electron 可删） |
| Git Tag | `vX.Y.Z` | 正式发版标记 |

### 2.3 发版后核验方式

- 以**线上/真实安装包运行时返回的版本号与可下载性**为准，不以本地构建日志作为依据。
- **核验方式**：`<例如：访问线上页面核对版本角标与控制台 0 报错；校验安装包与 latest.yml / latest.json 公网 HTTP 200 与 SHA256>`

## 3. 个人标准发版顺序

1. **对齐版本号并过全量门禁**：同步更新第 2.2 节全部版本文件，运行全量门禁并完成 `airules-verify` 核心路径实证；
2. **确认工作区干净**：运行 `git status` 确认无未提交改动与调试残留，提交版本变更；
3. **获得用户明确确认后发版**：
   - **本地打包 / 手工部署**：先构建、签名、上传并完成第 2.3 节核验，确认正常后推送主干并打/推 `vX.Y.Z` Tag；
   - **CI / GitHub Actions 触发**：推送主干并打/推 `vX.Y.Z` Tag 触发构建发布，流水线完成后立即执行第 2.3 节核验。

## 4. 按形态可选模块（接入时保留适用项，直接删去未用块）

### 4.1 [可选] Web 应用 / 静态站（Vercel / Cloudflare / 自建 Nginx）

- **构建命令**：`<例如：pnpm build>`
- **发布入口**：`<例如：Vercel 自动部署 / wrangler pages deploy dist / rsync dist>`
- **静态资源上传红线（自建对象存储 / CDN）**：先上传带内容哈希的新静态资源，最后覆盖入口 `index.html` 并按需刷新缓存；**保留上一版本旧哈希文件**，防止在途用户白屏并保留秒级回退能力。

### 4.2 [可选] Electron 桌面客户端打包与签名

- **打包命令（显式指向真实更新源，禁止占位 URL；macOS 与 Windows 须在对应平台或 CI 矩阵分别构建）**：
  ```powershell
  # 建议在 package.json 的 scripts 中组合 build 与 electron-builder，终端直接调用脚本（避免 PowerShell 5.1 的 && 兼容问题）
  <例如：pnpm run dist:win>
  ```
- **代码签名与公证核对**：
  - **macOS**：确认 `APPLE_ID` / `APPLE_APP_SPECIFIC_PASSWORD` / `APPLE_TEAM_ID` / `CSC_LINK` 等环境变量已就绪，产物通过 `codesign --verify` 与 Apple 公证（Notarization），避免 Gatekeeper 拦截；
  - **Windows**：确认证书有效且时间戳服务器可达，避免 SmartScreen 阻断（若暂不签名，在 Release 说明中明确标注）。
- **自动更新顺序红线**：**先上传安装包、差量包与 `latest.yml` / `latest-mac.yml` 并验证公网可下载，再切换线上更新指针或公开 Release**。

### 4.3 [可选] Tauri 桌面客户端打包与签名

- **打包命令**：
  ```powershell
  <例如：pnpm tauri build>
  ```
- **签名与 Updater 核对**：
  - 确认 `TAURI_SIGNING_PRIVATE_KEY`（与口令）仅通过本机安全环境变量或 CI Secret 注入，**严禁提交私钥到仓库**；
  - 若启用 `tauri-plugin-updater`，核对生成的 `.sig` 签名文件与 `latest.json` 中的版本号、下载 URL 和签名一致，且安装包可公网 HTTP 200 下载后再发布 `latest.json`。
- **平台产物核对**：核对目标平台安装包（`.msi` / `.exe` / `.dmg` / `.app.tar.gz` / `.AppImage`）能在干净环境正常安装启动。

## 5. 快速回退与线上止血

- **止血优先于修代码**：线上异常先恢复可用版本，再排查根因。
- **Web 应用 / 静态站**：在托管平台一键回滚到上一稳定 Deployment，或将保留的旧版 `index.html` 覆回并刷新 CDN。
- **Electron / Tauri 桌面端**：客户端自动更新通常只升不降，二选一：① 立刻将更新清单（`latest.yml` / `latest.json`）切回上一稳定版本阻止新用户升级；② 修复后直接递增补丁号 `X.Y.(Z+1)` 覆盖故障版本（推荐）。
- **代码层回退**：使用 `git revert COMMIT_SHA` 生成新的回滚提交（**严禁**对已推送主干执行 `git reset --hard` + `git push --force`），回退完成后重新执行第 2.3 节核验。

## 6. 发版前自检清单（接入时删去未用分组）

- **通用**：[ ] 所有版本文件一致 ｜ [ ] 全量门禁与 `airules-verify` 通过 ｜ [ ] 工作区干净且获用户明确确认 ｜ [ ] 未覆盖旧 Tag / 旧产物
- **Web（如适用）**：[ ] 线上入口与关键资源 HTTP 200 ｜ [ ] 真实浏览器控制台 0 报错且版本号匹配
- **Electron / Tauri（如适用）**：[ ] 安装包与签名/公证校验通过 ｜ [ ] 更新清单与安装包公网可下载且版本一致 ｜ [ ] 真机安装启动无崩溃
