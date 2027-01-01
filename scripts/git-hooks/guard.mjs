#!/usr/bin/env node
/**
 * 零依赖 Git 钩子守护脚本（配合 scripts/git-hooks/{pre-commit,commit-msg,pre-push} 使用）。
 *
 * 启用方式（仓库根目录执行一次）：
 *   git config core.hooksPath scripts/git-hooks
 *
 * 拦截规则：
 *   - pre-commit：禁止在 main 直接提交（放行合并冲突收尾）、校验分支命名、拦截敏感文件、改动规范文档时自动运行 scripts/check-docs.mjs
 *   - commit-msg：强制 Conventional Commits 提交信息格式（放行 Git 自动生成的 Merge/Revert）
 *   - pre-push  ：禁止强推或删除 main、合入 main 须为 --no-ff 合并节点、禁止删改已发 v* Tag、校验 vX.Y.Z 须为 main 合并节点上的附注 Tag
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

const ZERO_SHA = '0000000000000000000000000000000000000000';
const ALLOWED_BRANCH_RE = /^(main|dev|feature\/[a-z0-9][a-z0-9._/-]*|hotfix\/(v\d+\.\d+\.\d+|[a-z0-9][a-z0-9._-]*))$/;
const CONVENTIONAL_RE =
  /^(feat|fix|docs|chore|refactor|test|revert|style|perf|build|ci)(\([a-zA-Z0-9._/-]+\))?!?: .+$/;
const AUTO_MSG_RE = /^(Merge |Revert "|fixup! |squash! |amend! )/;
const VERSION_TAG_RE = /^refs\/tags\/v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const SAFE_ENV_NAMES = new Set(['.env.example', '.env.sample', '.env.template', '.env.dist']);

function fail(title, details = []) {
  console.error(`\n[git-hook] 拦截：${title}`);
  for (const line of details) console.error(`  - ${line}`);
  console.error('');
  process.exit(1);
}

function runGit(args, cwd) {
  return spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
  });
}

function getRepoContext() {
  const top = runGit(['rev-parse', '--show-toplevel'], process.cwd());
  if (top.status !== 0) fail('无法定位 Git 仓库根目录', [top.stderr.trim()]);
  const repoRoot = top.stdout.trim();

  const dirRes = runGit(['rev-parse', '--git-dir'], repoRoot);
  if (dirRes.status !== 0) fail('无法定位 .git 目录', [dirRes.stderr.trim()]);
  const rawGitDir = dirRes.stdout.trim();
  const gitDir = path.isAbsolute(rawGitDir) ? rawGitDir : path.resolve(repoRoot, rawGitDir);

  return { repoRoot, gitDir };
}

function isSensitiveFile(filePath) {
  const base = path.basename(filePath);
  const lower = base.toLowerCase();

  if (lower === '.env' || (lower.startsWith('.env.') && !SAFE_ENV_NAMES.has(lower))) {
    return '环境变量密钥文件（如需提交示例模板请命名为 .env.example）';
  }
  if (/\.(pem|key|p12|pfx)$/.test(lower)) {
    return '私钥或证书文件';
  }
  if (lower === 'id_rsa' || lower === 'id_ed25519' || lower === 'id_ecdsa' || lower === 'credentials.json') {
    return '敏感凭据或 SSH 私钥文件';
  }
  return null;
}

function handlePreCommit() {
  const { repoRoot, gitDir } = getRepoContext();

  // 1. 分支纪律检查
  const branchRes = runGit(['branch', '--show-current'], repoRoot);
  const branch = branchRes.status === 0 ? branchRes.stdout.trim() : '';
  const isMerge = fs.existsSync(path.join(gitDir, 'MERGE_HEAD'));

  if (branch === 'main' && !isMerge) {
    fail('严禁在 main 分支直接提交', [
      '日常开发请切回 dev，大型重构切出 feature/<name>，线上热修/回滚切出 hotfix/vX.Y.Z。',
      '若确需将变更合入 main，请在用户确认后使用 git merge --no-ff。',
    ]);
  }

  if (branch === 'hotfix') {
    fail('禁止复用长期 hotfix 分支', ['请使用带版本号的临时分支 hotfix/vX.Y.Z（用完即删）。']);
  }

  if (branch && /[<>() ]/.test(branch)) {
    fail(`分支名 "${branch}" 包含非法占位字符`, ['请替换为真实分支名，不要保留 <name> 或 (Z+1) 占位符。']);
  }

  if (branch && !ALLOWED_BRANCH_RE.test(branch)) {
    fail(`分支名 "${branch}" 不符合仓库分支模型`, [
      '允许的分支格式：dev、feature/<name>、hotfix/vX.Y.Z（独立静态页豁免可用 hotfix/<desc>）。',
    ]);
  }

  // 2. 暂存区敏感文件检查（使用 -z 避免中文路径被转义）
  const stagedAddedRes = runGit(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], repoRoot);
  const stagedAdded = stagedAddedRes.status === 0 ? stagedAddedRes.stdout.split('\0').filter(Boolean) : [];
  const sensitiveHits = [];
  for (const file of stagedAdded) {
    const reason = isSensitiveFile(file);
    if (reason) sensitiveHits.push(`${file}（${reason}）`);
  }
  if (sensitiveHits.length > 0) {
    fail('暂存区包含疑似敏感文件，已中止提交', [
      ...sensitiveHits,
      '请先执行 git restore --staged <文件> 移出暂存区，并将其加入 .gitignore。',
    ]);
  }

  // 3. 规范文档改动时自动执行 scripts/check-docs.mjs（脚本缺失时显式拦截，杜绝静默放行）
  const checkDocsPath = path.resolve(SCRIPT_DIR, '..', 'check-docs.mjs');
  const isMotherRepo = fs.existsSync(path.join(repoRoot, 'DESIGN模板画廊.html'));
  const stagedAllRes = runGit(['diff', '--cached', '--name-only', '--diff-filter=ACMRD', '-z'], repoRoot);
  const stagedAll = stagedAllRes.status === 0 ? stagedAllRes.stdout.split('\0').filter(Boolean) : [];
  const touchedDocFiles = stagedAll.filter((file) => {
    const normalized = file.replaceAll('\\', '/');
    if (
      normalized === 'AGENTS.md' ||
      normalized === 'docs/README.md' ||
      normalized === 'scripts/check-docs.mjs' ||
      normalized === 'DESIGN模板画廊.html'
    ) {
      return true;
    }
    if (isMotherRepo) {
      return normalized === 'README.md' || normalized.startsWith('docs/');
    }
    return (
      normalized.startsWith('docs/design-rules/') ||
      normalized.startsWith('docs/specs/') ||
      normalized.startsWith('docs/workflow/')
    );
  });

  if (touchedDocFiles.length > 0) {
    if (!fs.existsSync(checkDocsPath)) {
      fail('规范文档体检脚本 scripts/check-docs.mjs 缺失，无法校验本次文档改动', [
        `本次涉及规范文件：${touchedDocFiles.join(', ')}`,
        '请先从 Git 恢复 scripts/check-docs.mjs，或运行 `airules update` 补齐后再提交。',
        '若本项目已决定卸载 airules 钩子，请运行 `airules uninstall` 或 `git config --local --unset core.hooksPath`。',
      ]);
    }

    const check = spawnSync(process.execPath, [checkDocsPath, '--root', repoRoot], {
      cwd: repoRoot,
      stdio: 'inherit',
      windowsHide: true,
    });
    if (check.status !== 0) {
      fail('文档校验未通过，请按上方每条 FAIL 的「原因」与「建议」修复后再提交');
    }
  }
}

function handleCommitMsg(msgFile) {
  if (!msgFile || !fs.existsSync(msgFile)) {
    fail('未找到提交信息文件');
  }

  const raw = fs.readFileSync(msgFile, 'utf8');
  const firstLine = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0 && !line.startsWith('#'));

  if (!firstLine) {
    fail('提交信息不能为空');
  }

  if (AUTO_MSG_RE.test(firstLine)) return;
  if (CONVENTIONAL_RE.test(firstLine)) return;

  fail(`提交信息不符合 Conventional Commits 规范："${firstLine}"`, [
    '格式：<type>(可选scope): <描述>',
    '允许的 type：feat | fix | docs | chore | refactor | test | revert | style | perf | build | ci',
    '示例：feat(ui): 补充空态引导组件 / docs: 更新发版检查清单 / chore(release): v1.2.0',
  ]);
}

function getParentCount(commitSha, repoRoot) {
  const res = runGit(['rev-list', '--parents', '-n', '1', commitSha], repoRoot);
  if (res.status !== 0) return -1;
  const parts = res.stdout.trim().split(/\s+/).filter(Boolean);
  return Math.max(0, parts.length - 1);
}

function handlePrePush() {
  const { repoRoot } = getRepoContext();
  const stdin = fs.readFileSync(0, 'utf8');
  const lines = stdin
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const hasLocalMain = runGit(['show-ref', '--verify', '--quiet', 'refs/heads/main'], repoRoot).status === 0;

  for (const line of lines) {
    const [localRef, localSha, remoteRef, remoteSha] = line.split(/\s+/);
    if (!remoteRef) continue;

    // 1. 禁止删除 main 分支
    if (remoteRef === 'refs/heads/main' && localSha === ZERO_SHA) {
      fail('严禁删除远端 main 分支');
    }

    // 2. 禁止删除已发布的版本 Tag
    if (remoteRef.startsWith('refs/tags/v') && localSha === ZERO_SHA) {
      fail(`严禁删除已发布的版本 Tag：${remoteRef}`, ['已上线故障请发布新的补丁版本号，不要删除旧 Tag。']);
    }

    // 3. 保护推送到 main 的历史与合并节点
    if (remoteRef === 'refs/heads/main' && localSha !== ZERO_SHA && remoteSha !== ZERO_SHA) {
      const ffCheck = runGit(['merge-base', '--is-ancestor', remoteSha, localSha], repoRoot);
      if (ffCheck.status !== 0) {
        fail('严禁对已推送的 main 执行 force-push 或重写历史', ['已上线回滚请使用 git revert，不要 reset/force-push。']);
      }

      const parents = getParentCount(localSha, repoRoot);
      if (parents < 2) {
        fail('推送到 main 的最新提交不是合并节点（缺少 --no-ff）', [
          '合入 main 必须使用 git merge --no-ff 保留合并节点，以便追溯与 git revert -m 1 整次回滚。',
        ]);
      }
    }

    // 4. 校验版本 Tag（不可移动、语义化格式、附注 Tag、位于 main 合并节点）
    if (remoteRef.startsWith('refs/tags/v') && localSha !== ZERO_SHA) {
      if (remoteSha !== ZERO_SHA) {
        fail(`严禁移动或覆盖已发布的版本 Tag：${remoteRef}`, ['请递增新的补丁号发版。']);
      }

      if (!VERSION_TAG_RE.test(remoteRef)) {
        fail(`版本 Tag 格式不规范：${remoteRef}`, ['必须使用 SemVer 格式，例如 v1.0.0。']);
      }

      const typeRes = runGit(['cat-file', '-t', localSha], repoRoot);
      const objType = typeRes.status === 0 ? typeRes.stdout.trim() : '';
      if (objType !== 'tag') {
        fail(`检测到轻量 Tag：${remoteRef}`, ['发版必须使用附注 Tag：git tag -a vX.Y.Z -m "release: ..."。']);
      }

      const targetRes = runGit(['rev-list', '-n', '1', localSha], repoRoot);
      const targetCommit = targetRes.status === 0 ? targetRes.stdout.trim() : '';
      if (targetCommit) {
        const parents = getParentCount(targetCommit, repoRoot);
        if (parents === 1) {
          fail(`版本 Tag ${remoteRef} 未指向合并提交`, ['Tag 必须打在 main 的 --no-ff 合并节点上，不要打在普通提交上。']);
        }
        if (hasLocalMain) {
          const onMain = runGit(['merge-base', '--is-ancestor', targetCommit, 'refs/heads/main'], repoRoot);
          if (onMain.status !== 0) {
            fail(`版本 Tag ${remoteRef} 不在 main 分支历史中`, ['请切到 main 的合并节点上重新打 Tag，不要打在 dev 上。']);
          }
        }
      }
    }
  }
}

const [, , hookName, ...rest] = process.argv;

switch (hookName) {
  case 'pre-commit':
    handlePreCommit();
    break;
  case 'commit-msg':
    handleCommitMsg(rest[0]);
    break;
  case 'pre-push':
    handlePrePush();
    break;
  default:
    fail(`未知的钩子类型："${hookName ?? ''}"`);
}
