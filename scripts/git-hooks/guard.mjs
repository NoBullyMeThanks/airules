#!/usr/bin/env node
/**
 * 零依赖个人开发 Git 守护脚本（配合 scripts/git-hooks/{pre-commit,commit-msg,pre-push} 使用）。
 *
 * 启用方式（仓库根目录执行一次）：
 *   git config core.hooksPath scripts/git-hooks
 *
 * 守护底线（零流程仪式，只拦真翻车）：
 *   - pre-commit：拦截敏感密钥文件与新增行中的高置信度硬编码密钥、拦截超大文件（默认 >2MB）、新增 UI 源码时拦截未锁定的 DESIGN.md（status: disabled 放行）、规范文档或 Skill 改动时自动运行 scripts/check-docs.mjs
 *   - commit-msg：仅校验提交信息非空（不再强制 Conventional Commits）
 *   - pre-push  ：禁止删除或强推 main/master、禁止删改已发布 v<数字>* Tag、推送 v<数字>* Tag 时校验 release-and-deploy.md 已锁定、按需执行 package.json 中的 airules:gate
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

const ZERO_SHA = '0000000000000000000000000000000000000000';
const PROTECTED_BRANCH_REFS = new Set(['refs/heads/main', 'refs/heads/master']);
const SAFE_ENV_NAMES = new Set(['.env.example', '.env.sample', '.env.template', '.env.dist']);
const UI_SOURCE_RE = /\.(tsx|jsx|vue|svelte|css|scss|less|html)$/i;
const UI_NON_PROD_RE = /\.(?:test|spec|stories)\.[^./]+$/i;
const RELEASE_TAG_RE = /^refs\/tags\/v\d/;
const SECRET_CONTENT_RULES = [
  { name: 'API Secret Key (sk-)', regex: /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{20,}/ },
  {
    name: 'GitHub Personal Access Token',
    regex: /(?<![A-Za-z0-9_])(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,})/,
  },
  { name: 'AWS Access Key ID (AKIA)', regex: /(?<![A-Za-z0-9_])AKIA[0-9A-Z]{16}\b/ },
  {
    name: 'Private Key Block',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  },
];

const parsedMaxMb = Number.parseFloat(process.env.AIRULES_MAX_FILE_MB ?? '2');
const MAX_FILE_MB = Number.isFinite(parsedMaxMb) && parsedMaxMb > 0 ? parsedMaxMb : 2;
const MAX_FILE_BYTES = Math.floor(MAX_FILE_MB * 1024 * 1024);

function fail(title, details = []) {
  console.error(`\n[git-hook] 拦截：${title}`);
  for (const line of details) console.error(`  - ${line}`);
  console.error('');
  process.exit(1);
}

function runGit(args, cwd, extraOptions = {}) {
  return spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    ...extraOptions,
  });
}

function getRepoContext() {
  const top = runGit(['rev-parse', '--show-toplevel'], process.cwd());
  if (top.status !== 0) fail('无法定位 Git 仓库根目录', [top.stderr.trim()]);
  const repoRoot = top.stdout.trim();
  const isMotherRepo = fs.existsSync(path.join(repoRoot, 'bin', 'airules.mjs'));
  return { repoRoot, isMotherRepo };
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
  if (
    lower === 'id_rsa' ||
    lower === 'id_ed25519' ||
    lower === 'id_ecdsa' ||
    lower === 'credentials.json'
  ) {
    return '敏感凭据或 SSH 私钥文件';
  }
  return null;
}

function getStagedBlobSize(normalizedPath, repoRoot) {
  const res = runGit(['cat-file', '-s', `:${normalizedPath}`], repoRoot);
  if (res.status !== 0) return null;
  const size = Number.parseInt(res.stdout.trim(), 10);
  return Number.isFinite(size) ? size : null;
}

function readTemplateStatus(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    const head = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).slice(0, 25).join('\n');
    const match = head.match(/^status:\s*([a-z]+)\b/mi);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

function isUiSourceFile(normalizedPath) {
  if (
    normalizedPath.startsWith('docs/') ||
    normalizedPath.startsWith('.agents/') ||
    /(?:^|\/)__(?:snapshots|fixtures)__\//.test(normalizedPath) ||
    UI_NON_PROD_RE.test(normalizedPath)
  ) {
    return false;
  }
  return UI_SOURCE_RE.test(normalizedPath);
}

/** 扫描暂存区文本新增行中的高置信度硬编码密钥（仅报文件名、行号与规则名，绝不打印明文）。 */
function scanStagedSecrets(repoRoot, isMotherRepo) {
  if (process.env.AIRULES_SKIP_SECRET_SCAN === '1') return [];

  const diffRes = runGit(
    ['-c', 'core.quotepath=false', 'diff', '--cached', '--unified=0', '--no-color', '--diff-filter=ACMR'],
    repoRoot,
    { maxBuffer: 20 * 1024 * 1024 }
  );
  if (diffRes.status !== 0 || !diffRes.stdout) return [];

  const hits = [];
  let currentFile = null;
  let currentLine = 0;
  let skipFile = false;

  for (const rawLine of diffRes.stdout.split(/\r?\n/)) {
    if (rawLine.startsWith('diff --git ')) {
      currentFile = null;
      currentLine = 0;
      skipFile = false;
      continue;
    }
    if (rawLine.startsWith('Binary files ') || rawLine.startsWith('GIT binary patch')) {
      skipFile = true;
      continue;
    }
    if (rawLine.startsWith('+++ ')) {
      if (rawLine === '+++ /dev/null') {
        skipFile = true;
        continue;
      }
      const normalized = rawLine
        .slice(4)
        .replace(/^b\//, '')
        .replaceAll('\\', '/');
      currentFile = normalized;
      skipFile =
        isMotherRepo &&
        (normalized === 'scripts/git-hooks/guard.mjs' || normalized.startsWith('docs/'));
      continue;
    }
    if (skipFile || !currentFile) continue;

    if (rawLine.startsWith('@@ ')) {
      const hunk = rawLine.match(/\+(\d+)(?:,\d+)?\s@@/);
      currentLine = hunk ? Number.parseInt(hunk[1], 10) : 0;
      continue;
    }
    if (rawLine.startsWith('+') && !rawLine.startsWith('+++')) {
      const contentLine = rawLine.slice(1);
      for (const rule of SECRET_CONTENT_RULES) {
        if (rule.regex.test(contentLine)) {
          hits.push(`${currentFile}:${currentLine || '?'}（命中规则：${rule.name}）`);
        }
      }
      currentLine += 1;
    }
  }

  return hits;
}

function detectPackageManager(repoRoot) {
  if (fs.existsSync(path.join(repoRoot, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(repoRoot, 'yarn.lock'))) return 'yarn';
  if (
    fs.existsSync(path.join(repoRoot, 'bun.lock')) ||
    fs.existsSync(path.join(repoRoot, 'bun.lockb'))
  ) {
    return 'bun';
  }
  return 'npm';
}

function runOptionalProjectGate(repoRoot) {
  if (process.env.AIRULES_SKIP_GATE === '1') return;

  const pkgPath = path.join(repoRoot, 'package.json');
  if (!fs.existsSync(pkgPath)) return;

  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  } catch {
    return;
  }

  if (!pkg?.scripts || typeof pkg.scripts['airules:gate'] !== 'string') return;

  const pm = detectPackageManager(repoRoot);
  const cmd = process.platform === 'win32' ? `${pm}.cmd` : pm;
  console.log(`\n[git-hook] 运行项目发布门禁：${pm} run airules:gate`);
  const res = spawnSync(cmd, ['run', 'airules:gate'], {
    cwd: repoRoot,
    stdio: 'inherit',
    windowsHide: true,
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    fail('项目门禁 airules:gate 未通过，已中止推送', [
      '请先修复上方报错并补充验证后再推送。',
      '若确需临时跳过（仅限非正式备份），可显式设置 AIRULES_SKIP_GATE=1。',
    ]);
  }
}

function handlePreCommit() {
  const { repoRoot, isMotherRepo } = getRepoContext();

  // 1. 暂存区敏感文件与大文件体积检查（使用 -z 避免中文路径被转义）
  const stagedAddedRes = runGit(
    ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'],
    repoRoot
  );
  const stagedAdded =
    stagedAddedRes.status === 0 ? stagedAddedRes.stdout.split('\0').filter(Boolean) : [];

  const sensitiveHits = [];
  const oversizedHits = [];

  for (const file of stagedAdded) {
    const normalized = file.replaceAll('\\', '/');

    const reason = isSensitiveFile(file);
    if (reason) sensitiveHits.push(`${normalized}（${reason}）`);

    const size = getStagedBlobSize(normalized, repoRoot);
    if (size !== null && size > MAX_FILE_BYTES) {
      const mb = (size / (1024 * 1024)).toFixed(2);
      oversizedHits.push(`${normalized}（${mb} MB > 阈值 ${MAX_FILE_MB} MB）`);
    }
  }

  if (sensitiveHits.length > 0) {
    fail('暂存区包含疑似敏感文件，已中止提交', [
      ...sensitiveHits,
      '请先执行 git restore --staged <文件> 移出暂存区，并将其加入 .gitignore。',
    ]);
  }

  if (oversizedHits.length > 0) {
    fail('暂存区包含超大文件，避免污染仓库与 AI 上下文', [
      ...oversizedHits,
      '请将大体积静态资源/画廊/构建产物移出仓库或改为外部托管。',
      `如确需提交该二进制资源，可临时设置 AIRULES_MAX_FILE_MB=20 放行。`,
    ]);
  }

  // 1b. 暂存区文本新增行的高置信度密钥扫描（仅报位置与规则，不打印密钥明文）
  const secretContentHits = scanStagedSecrets(repoRoot, isMotherRepo);
  if (secretContentHits.length > 0) {
    fail('暂存区新增内容疑似包含硬编码密钥，已中止提交', [
      ...secretContentHits,
      '请改为通过环境变量或本地未跟踪配置文件读取，切勿将真实密钥写入仓库。',
      '如确为测试假数据且无法改写格式，可临时设置 AIRULES_SKIP_SECRET_SCAN=1 放行。',
    ]);
  }

  // 2. 业务项目新增 UI 源码时拦截未锁定的 DESIGN.md（放行存量老项目修改与 status: disabled 纯非 UI 项目）
  const stagedNewRes = runGit(['diff', '--cached', '--name-only', '--diff-filter=A', '-z'], repoRoot);
  const addedUiFiles =
    stagedNewRes.status === 0
      ? stagedNewRes.stdout
          .split('\0')
          .filter(Boolean)
          .map((file) => file.replaceAll('\\', '/'))
          .filter(isUiSourceFile)
      : [];

  if (
    !isMotherRepo &&
    addedUiFiles.length > 0 &&
    process.env.AIRULES_ALLOW_TEMPLATE_UI !== '1'
  ) {
    const designDocPath = path.join(repoRoot, 'docs', 'design-rules', 'DESIGN.md');
    const designStatus = readTemplateStatus(designDocPath);
    if (designStatus === 'template') {
      fail('检测到新增 UI 源码文件，但 docs/design-rules/DESIGN.md 仍为未锁定模板（status: template）', [
        `本次新增 UI 文件（最多展示 5 个）：${addedUiFiles.slice(0, 5).join(', ')}`,
        '请先与用户确认视觉主题并初始化 docs/design-rules/DESIGN.md，确认后再将 status 改为 locked。',
        '若为纯后端/非 UI 项目，可将 DESIGN.md 顶部改为 status: disabled；早期空壳脚手架可临时使用 AIRULES_ALLOW_TEMPLATE_UI=1 放行。',
      ]);
    }
  }

  // 3. 规范文档或 Skill 改动时自动执行 scripts/check-docs.mjs
  const checkDocsPath = path.resolve(SCRIPT_DIR, '..', 'check-docs.mjs');
  const stagedAllRes = runGit(
    ['diff', '--cached', '--name-only', '--diff-filter=ACMRD', '-z'],
    repoRoot
  );
  const stagedAll =
    stagedAllRes.status === 0 ? stagedAllRes.stdout.split('\0').filter(Boolean) : [];

  const touchedDocFiles = stagedAll.filter((file) => {
    const normalized = file.replaceAll('\\', '/');
    if (
      normalized === 'AGENTS.md' ||
      normalized === 'docs/README.md' ||
      normalized === 'scripts/check-docs.mjs' ||
      normalized.startsWith('skills/') ||
      normalized.startsWith('.agents/skills/') ||
      /(?:^|\/)skills\/[^/]+\/SKILL\.md$/i.test(normalized)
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
      fail('规范文档体检脚本 scripts/check-docs.mjs 缺失，无法校验本次规范改动', [
        `本次涉及规范文件：${touchedDocFiles.join(', ')}`,
        '请先恢复 scripts/check-docs.mjs 或运行 `airules update` 补齐后再提交。',
        '若本项目已决定卸载 airules 钩子，请运行 `airules uninstall` 或 `git config --local --unset core.hooksPath`。',
      ]);
    }

    const check = spawnSync(process.execPath, [checkDocsPath, '--root', repoRoot], {
      cwd: repoRoot,
      stdio: 'inherit',
      windowsHide: true,
    });
    if (check.status !== 0) {
      fail('规范体检未通过，请按上方 FAIL 的「原因」与「建议」修复后再提交');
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
    fail('提交信息不能为空', ['请简明写清本次改动目的，无需拘泥格式前缀。']);
  }
}

function handlePrePush() {
  const { repoRoot, isMotherRepo } = getRepoContext();
  const stdin = fs.readFileSync(0, 'utf8');
  const lines = stdin
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let shouldRunGate = false;

  for (const line of lines) {
    const [localRef, localSha, remoteRef, remoteSha] = line.split(/\s+/);
    if (!remoteRef) continue;

    // 1. 禁止删除主干分支
    if (PROTECTED_BRANCH_REFS.has(remoteRef) && localSha === ZERO_SHA) {
      fail(`严禁删除远端主干分支：${remoteRef}`);
    }

    // 2. 禁止强推重写主干历史
    if (
      PROTECTED_BRANCH_REFS.has(remoteRef) &&
      localSha !== ZERO_SHA &&
      remoteSha !== ZERO_SHA
    ) {
      const ffCheck = runGit(['merge-base', '--is-ancestor', remoteSha, localSha], repoRoot);
      if (ffCheck.status !== 0) {
        fail(`严禁对已推送的 ${remoteRef} 执行 force-push 或重写历史`, [
          '如需回退线上改动，请使用 git revert 生成新的回滚提交。',
        ]);
      }
      shouldRunGate = true;
    }

    if (PROTECTED_BRANCH_REFS.has(remoteRef) && localSha !== ZERO_SHA && remoteSha === ZERO_SHA) {
      shouldRunGate = true;
    }

    // 3. 保护已发布版本 Tag（仅匹配 v<数字> 开头，避免误伤 vendor-* 等非版本标签），并在推送新版本 Tag 时校验发版文档锁定状态
    if (RELEASE_TAG_RE.test(remoteRef)) {
      if (localSha === ZERO_SHA) {
        fail(`严禁删除已发布的版本 Tag：${remoteRef}`, [
          '线上发现问题请直接递增新版本号发版，不要删除旧 Tag。',
        ]);
      }
      if (remoteSha !== ZERO_SHA) {
        fail(`严禁移动或覆盖已发布的版本 Tag：${remoteRef}`, ['请使用新的版本号重新打 Tag。']);
      }

      if (!isMotherRepo && process.env.AIRULES_ALLOW_TEMPLATE_RELEASE !== '1') {
        const releaseDocPath = path.join(repoRoot, 'docs', 'workflow', 'release-and-deploy.md');
        if (readTemplateStatus(releaseDocPath) === 'template') {
          fail(
            `准备推送发版标签 ${remoteRef}，但 docs/workflow/release-and-deploy.md 仍为 status: template`,
            [
              '首次正式发版前请先与用户确认打包/部署/回退清单，并将 status 改为 locked。',
              '如确需跳过，可显式设置 AIRULES_ALLOW_TEMPLATE_RELEASE=1。',
            ]
          );
        }
      }
      shouldRunGate = true;
    }
  }

  if (shouldRunGate) {
    runOptionalProjectGate(repoRoot);
  }
}

const [, , hookName] = process.argv;

switch (hookName) {
  case 'pre-commit':
    handlePreCommit();
    break;
  case 'commit-msg':
    handleCommitMsg(process.argv[3]);
    break;
  case 'pre-push':
    handlePrePush();
    break;
  default:
    fail(`未知的钩子类型："${hookName ?? ''}"`);
}
