#!/usr/bin/env node
/**
 * airules — 零依赖规范母版 CLI（仅保留在母版库中，不复制到业务项目）。
 *
 * 所有命令默认仅作用于当前工作目录 .（或传入的目标目录），不向本机全局写入规范或 Skill。
 * 在母版库执行一次 `npm link` 即可在任意项目使用短命令（取消：`npm unlink -g airules`）。
 *
 * 命令：
 *   airules init [dir] [--hooks] [--no-skill] [--skill-dir <dir>] [--dry-run] [--no-check]
 *   airules update [dir] [--hooks] [--no-skill] [--skill-dir <dir>] [--overwrite-locked] [--force] [--dry-run] [--no-check]
 *   airules uninstall [dir] [--skill-dir <dir>] [--remove-locked] [--remove-agents] [--force] [--keep-hooks] [--keep-skill] [--dry-run]
 *   airules status [dir] [--skill-dir <dir>]
 *   airules check [dir]
 *   airules help [command]
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const BIN_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOTHER_ROOT = path.resolve(BIN_DIR, '..');
const COPY_DIRS = ['docs', 'scripts'];
const HOOKS_PATH_VALUE = 'scripts/git-hooks';
const DEFAULT_SKILL_BASE_REL = '.agents/skills';
const LEGACY_SKILL_DIR_REL = '.airules/skills';
const REQUIRED_SKILLS = ['airules-setup', 'airules-update', 'airules-verify', 'airules-review'];
const LEGACY_MANAGED_FILES = ['docs/workflow/git-workflow.md'];
const PENDING_AGENTS_FILE = 'AGENTS.airules.md';
const EXECUTABLE_FILES = new Set([
  'scripts/git-hooks/pre-commit',
  'scripts/git-hooks/commit-msg',
  'scripts/git-hooks/pre-push',
]);
const PROTECTED_TEMPLATES = new Set([
  'docs/design-rules/DESIGN.md',
  'docs/workflow/release-and-deploy.md',
]);
const CUSTOM_INDEX_FILE = 'docs/README.md';

function exitWithError(title, details = [], fixes = []) {
  console.error(`\n[airules] 错误：${title}`);
  if (details.length > 0) {
    console.error('  问题详情：');
    for (const line of details) console.error(`    - ${line}`);
  }
  if (fixes.length > 0) {
    console.error('  建议处理：');
    for (const line of fixes) console.error(`    - ${line}`);
  }
  console.error('');
  process.exit(1);
}

/** 按本次实际生效的 Skills 目录渲染 AGENTS.md 内容（母版中统一写作 .agents/skills/）。 */
function renderAgentsContent(skillBaseDisplay) {
  const source = fs.readFileSync(path.join(MOTHER_ROOT, 'AGENTS.md'), 'utf8');
  const base = skillBaseDisplay.replace(/\/+$/, '');
  if (!base || base === DEFAULT_SKILL_BASE_REL) return Buffer.from(source, 'utf8');
  return Buffer.from(source.replaceAll(`${DEFAULT_SKILL_BASE_REL}/`, `${base}/`), 'utf8');
}

/** 提取 AGENTS.md 中引用的技能父目录（如 .agents/skills）。 */
function extractAgentsSkillBases(content) {
  const bases = new Set();
  for (const match of content.matchAll(/([A-Za-z0-9_./-]*skills)\/[a-z0-9-]+\/SKILL\.md/g)) {
    bases.add(match[1].replace(/^\.\//, ''));
  }
  return [...bases];
}

function isAgentsIntegrated(content) {
  return (
    content.includes('docs/design-rules/01-core-ui-rules.md') ||
    content.includes('docs/workflow/release-and-deploy.md')
  );
}

function readPkgVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(MOTHER_ROOT, 'package.json'), 'utf8'));
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function isMotherRepoDir(dirPath) {
  return fs.existsSync(path.join(dirPath, 'bin', 'airules.mjs'));
}

function listMotherSkills() {
  const skillsRoot = path.join(MOTHER_ROOT, 'skills');
  if (!fs.existsSync(skillsRoot)) return [];
  return fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function findLegacyManagedFiles(targetRoot) {
  return LEGACY_MANAGED_FILES.filter((relPosix) => pathExistsIncludingSymlink(path.join(targetRoot, relPosix)));
}

const COMMAND_HELP = {
  init: `用法：
  airules init [dir] [选项]

说明：
  将 AGENTS.md、docs/、scripts/ 与配套 Skills（默认 ${DEFAULT_SKILL_BASE_REL}/，含 ${REQUIRED_SKILLS.join(' / ')}）接入目标项目目录（默认当前目录 .）。

安全保护：
  - 绝不覆盖目标目录中已存在的任何文件（已有文件会跳过并在摘要中列出）
  - 若目标项目原本就有 AGENTS.md 且未接入路由，会保留原文件并额外生成 ${PENDING_AGENTS_FILE} 供无损合并
  - 若目标仓库已配置自定义 core.hooksPath，加 --hooks 也不会覆盖原有钩子路径

选项：
  --hooks             若目标是独立 Git 仓库根且未配置自定义 core.hooksPath，自动启用 ${HOOKS_PATH_VALUE}
  --no-skill          不安装配套 Skills（${DEFAULT_SKILL_BASE_REL}/）
  --skill-dir <dir>   可选：自定义 Skills 安装父目录（默认 ${DEFAULT_SKILL_BASE_REL}；生成的 AGENTS.md 路由会同步改写为该目录）
  --dry-run           仅预览将新增/跳过的文件与钩子操作，不写入磁盘或修改 Git 配置
  --no-check          跳过接入后的自动文档体检
  -h, --help          显示本命令帮助

示例：
  airules init --hooks
  airules init ./my-app --dry-run`,

  update: `用法：
  airules update [dir] [选项]

说明：
  从母版库同步最新通用规范文档、脚本与配套 Skills 到目标目录（默认当前目录 .）。

安全保护（防止不可逆覆盖）：
  - Git 未提交保护：若待覆盖的文件存在未提交的本地修改，默认中止并列出冲突文件（需先 git commit 或加 --force）
  - 模板保护：自动跳过已标记 status: locked 或已开始填写（project 不再是占位符）的 DESIGN.md / release-and-deploy.md
  - 索引保护：若目标项目的 docs/README.md 已被自定义（如登记了业务文档），默认跳过不覆盖
  - 入口保护：绝不覆盖目标项目已有的 AGENTS.md

选项：
  --hooks              若未配置自定义 core.hooksPath，自动启用 ${HOOKS_PATH_VALUE}
  --no-skill           不同步更新配套 Skills
  --skill-dir <dir>    自定义 Skills 父目录（默认 ${DEFAULT_SKILL_BASE_REL}）
  --overwrite-locked   显式允许覆盖已锁定或已填写的模板文档（DESIGN.md / release-and-deploy.md）
  --force              忽略 Git 未提交保护与 docs/README.md 定制保护，强制同步通用规范与脚本（仍自动保护已锁定/已填写模板；重置模板须显式加 --overwrite-locked）
  --dry-run            仅预览变更与受保护文件清单，不写入磁盘或修改 Git 配置
  --no-check           跳过更新后的自动文档体检
  -h, --help           显示本命令帮助

示例：
  airules update --dry-run
  airules update
  airules update --force`,

  uninstall: `用法：
  airules uninstall [dir] [选项]

说明：
  卸载目标项目目录（默认当前目录 .）中由 airules 安装的内容，并自动清理删完后变空的子目录。

安全保护（防止不可逆误删）：
  - 只处理母版套件对应路径，绝不删除业务项目自己在 docs/、scripts/ 中新增的文档或脚本
  - Git 未提交保护：若待删除文件存在未提交的本地修改，默认中止并列出冲突文件（需先 git commit 或加 --force）
  - 模板保护：默认保留已标记 status: locked 或已开始填写的 DESIGN.md / release-and-deploy.md
  - 索引与入口保护：默认保留已自定义的 docs/README.md 与 AGENTS.md，并提示原因与后续处理方式
  - 钩子保护：仅当本地 core.hooksPath 恰好为 ${HOOKS_PATH_VALUE} 时才取消配置，自定义钩子不动

选项：
  --skill-dir <dir>   指定待清理的 Skills 父目录（默认 ${DEFAULT_SKILL_BASE_REL}）
  --remove-locked     同时删除已锁定或已填写的 DESIGN.md / release-and-deploy.md
  --remove-agents     强制删除目标目录中的 AGENTS.md（即使已自定义/合并）
  --force             忽略 Git 未提交保护，并一并删除自定义 docs/README.md、已锁定/草稿模板与 AGENTS.md（谨慎使用）
  --keep-hooks        保留 Git 仓库的 core.hooksPath 配置不取消
  --keep-skill        保留配套 Skills 目录
  --dry-run           仅预览将删除、受保护保留及冲突文件清单，不修改磁盘或 Git 配置
  -h, --help          显示本命令帮助

示例：
  airules uninstall --dry-run
  airules uninstall
  airules uninstall --remove-locked --remove-agents
  airules uninstall --force`,

  status: `用法：
  airules status [dir] [选项]

说明：
  只读查看目标目录（默认当前目录 .）的接入与配置总览，不修改任何文件：
  - 规范套件文件齐全度（缺失项与母版差异项）
  - AGENTS.md 接入状态与待合并提醒
  - DESIGN.md 与 release-and-deploy.md 的模板锁定状态
  - 配套 Skills 安装与更新状态
  - Git 当前分支与 core.hooksPath 钩子状态

选项：
  --skill-dir <dir>   指定检查的 Skills 父目录（默认 ${DEFAULT_SKILL_BASE_REL}）
  -h, --help          显示本命令帮助

示例：
  airules status`,

  check: `用法：
  airules check [dir]

说明：
  运行目标目录（默认当前目录 .）的规范文档质量体检（scripts/check-docs.mjs），校验：
  - AGENTS.md、docs/ 与 docs/README.md 结构及核心路由是否齐全
  - Markdown 本地链接与图片是否存在且大小写与磁盘一致
  - skills/*/SKILL.md（母版）或 AGENTS.md 路由实际引用的 <skill-dir>/*/SKILL.md 存在性与 YAML frontmatter 完整性
  - docs/ 目录与文件命名规范（kebab-case）及 docs/README.md 登记完整性（防孤儿文档）
  - status: locked 模板是否残留 <...> 占位符
  - DESIGN.md 中文字体回退链与 WCAG AA 色彩对比度自动计算

示例：
  airules check
  airules check ./my-app`,
};

function printHelp(subcommand = null) {
  if (subcommand && COMMAND_HELP[subcommand]) {
    console.log(`airules v${readPkgVersion()} — ${subcommand}\n\n${COMMAND_HELP[subcommand]}`);
    return;
  }

  console.log(`airules v${readPkgVersion()} — 零依赖设计规范与工程工作流母版 CLI

用法：
  airules <命令> [目标目录，默认当前目录 .] [选项]

说明：
  所有命令默认仅在当前目录生效，不向本机全局安装规范文件或 Skill。
  在母版库执行一次 \`npm link\` 即可在任意项目使用短命令（取消全局命令：\`npm unlink -g airules\`）。
  update / uninstall 内置防误删与防覆写保护（Git 未提交变更、已锁定/已编辑模板、自定义 docs/README.md 与 AGENTS.md）。

命令：
  init [dir]       接入 AGENTS.md、docs/、scripts/ 与配套 Skills（默认 ${DEFAULT_SKILL_BASE_REL}/），不覆盖已有文件
  update [dir]     同步母版库最新通用规范、脚本与 Skills（自动保护未提交变更、锁定模板与自定义文档）
  uninstall [dir]  安全卸载当前项目中的 airules 套件、Skills 与 Git 钩子配置（保护业务文件与已定制内容）
  status [dir]     查看目标项目的接入状态、模板锁定情况、Skills 与 Git 钩子状态（只读）
  check [dir]      运行规范文档与 Skill 质量体检（链接、命名、登记、Skill 格式、占位符、WCAG 对比度）
  help [命令]      显示总帮助或指定子命令的详细用法与保护机制

常用示例：
  airules init --hooks
  airules status
  airules update --dry-run
  airules check
  airules uninstall --dry-run
  airules help update
  airules help uninstall`);
}

function toPosix(filePath) {
  return filePath.split(path.sep).join('/');
}

function isSubPathOrSame(parentDir, candidateDir) {
  const rel = path.relative(parentDir, candidateDir);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function formatDisplayPath(targetRoot, absPath) {
  if (isSubPathOrSame(targetRoot, absPath)) {
    return toPosix(path.relative(targetRoot, absPath));
  }
  return toPosix(absPath);
}

function collectFiles(baseDir, currentDir = baseDir) {
  const results = [];
  if (!fs.existsSync(currentDir)) return results;

  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(baseDir, fullPath));
    } else if (entry.isFile()) {
      results.push(toPosix(path.relative(baseDir, fullPath)));
    }
  }
  return results;
}

function readFrontmatter(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if (!match) return {};
    const result = {};
    for (const rawLine of match[1].split(/\r?\n/)) {
      const kv = rawLine.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
      if (!kv) continue;
      let val = kv[2].trim();
      if (val.startsWith('"') || val.startsWith("'")) {
        const quote = val[0];
        const endQuote = val.indexOf(quote, 1);
        val = endQuote !== -1 ? val.slice(1, endQuote) : val.slice(1);
      } else {
        val = val.replace(/\s+#.*$/, '').trim();
      }
      result[kv[1]] = val;
    }
    return result;
  } catch {
    return null;
  }
}

function readFrontmatterStatus(filePath) {
  if (!fs.existsSync(filePath)) return 'missing';
  const fm = readFrontmatter(filePath);
  if (!fm) return 'unknown';
  return fm.status || 'none';
}

/** 判断模板文档是否已锁定或已被用户开始填写（避免误覆盖/误删草稿）。 */
function getTemplateProtectionReason(destPath, { forUninstall = false } = {}) {
  const fm = readFrontmatter(destPath);
  if (!fm) return null;
  if (fm.status === 'locked') {
    return '已锁定生效（status: locked）';
  }
  if (fm.status === 'disabled' && !forUninstall) {
    return '已显式关闭（status: disabled，纯非 UI 项目）';
  }
  if (fm.project && fm.project !== '<项目名称>') {
    return `已填写项目名称（project: "${fm.project}"），疑似尚未锁定的草稿`;
  }
  return null;
}

/** pathA 可为源文件路径或期望内容 Buffer。 */
function filesEqual(pathA, pathB) {
  try {
    const expected = Buffer.isBuffer(pathA) ? pathA : fs.readFileSync(pathA);
    return expected.equals(fs.readFileSync(pathB));
  } catch {
    return false;
  }
}

function pathExistsIncludingSymlink(targetPath) {
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch {
    return false;
  }
}

/** 安全删除文件、目录或软链/目录联接（绝不顺着软链删源目录）。 */
function removePathSafely(targetPath) {
  const stat = fs.lstatSync(targetPath);
  if (stat.isSymbolicLink()) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      fs.rmdirSync(targetPath);
    }
  } else {
    fs.rmSync(targetPath, { recursive: true, force: true });
  }
}

/** 向上清理变空的目录，但不越过 stopAtRoot（也不会删除 stopAtRoot 本身）。 */
function pruneEmptyParentDirs(startDir, stopAtRoot, dryRun) {
  const removedDirs = [];
  let current = path.resolve(startDir);
  const boundary = path.resolve(stopAtRoot);

  while (current !== boundary && isSubPathOrSame(boundary, current)) {
    if (!fs.existsSync(current)) {
      current = path.dirname(current);
      continue;
    }
    let entries;
    try {
      entries = fs.readdirSync(current);
    } catch {
      break;
    }
    if (entries.length > 0) break;
    if (!dryRun) {
      try {
        fs.rmdirSync(current);
      } catch {
        break;
      }
    }
    removedDirs.push(toPosix(path.relative(boundary, current)));
    current = path.dirname(current);
  }
  return removedDirs;
}

/** 自底向上清理目标子树中的所有空目录（不删除 stopAtRoot 本身）。 */
function pruneEmptyTree(rootDir, stopAtRoot, dryRun) {
  const removedDirs = [];
  if (!fs.existsSync(rootDir)) return removedDirs;

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return false;
    }

    let remaining = 0;
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory() && !entry.isSymbolicLink()) {
        const subRemoved = walk(fullPath);
        if (!subRemoved) remaining += 1;
      } else {
        remaining += 1;
      }
    }

    if (remaining === 0 && path.resolve(dir) !== path.resolve(stopAtRoot)) {
      if (!dryRun) {
        try {
          fs.rmdirSync(dir);
        } catch {
          return false;
        }
      }
      removedDirs.push(toPosix(path.relative(stopAtRoot, dir)));
      return true;
    }
    return false;
  }

  walk(rootDir);
  return removedDirs;
}

function writeFileWithDir(srcPath, destPath, relPosix, dryRun) {
  if (dryRun) return;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  if (Buffer.isBuffer(srcPath)) {
    fs.writeFileSync(destPath, srcPath);
  } else {
    fs.copyFileSync(srcPath, destPath);
  }
  if (process.platform !== 'win32' && EXECUTABLE_FILES.has(relPosix)) {
    fs.chmodSync(destPath, 0o755);
  }
}

function runGit(args, cwd) {
  return spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
  });
}

/**
 * 读取目标目录在 Git 中的未提交文件状态（相对 targetRoot 的 posix 路径 -> porcelain XY 码）。
 * 非 Git 仓库时返回 null。
 */
function readGitDirtyMap(targetRoot) {
  const topRes = runGit(['rev-parse', '--show-toplevel'], targetRoot);
  if (topRes.status !== 0) return null;
  const repoRoot = path.resolve(topRes.stdout.trim());

  const statusRes = runGit(['status', '--porcelain=v1', '-uall', '-z'], repoRoot);
  if (statusRes.status !== 0) return null;

  const map = new Map();
  const tokens = statusRes.stdout.split('\0');
  for (let i = 0; i < tokens.length; i += 1) {
    const entry = tokens[i];
    if (!entry || entry.length < 4) continue;
    const xy = entry.slice(0, 2);
    const repoRelPath = entry.slice(3);
    if (xy[0] === 'R' || xy[0] === 'C') {
      i += 1; // 跳过 rename/copy 的源路径
    }
    const absPath = path.resolve(repoRoot, repoRelPath);
    if (!isSubPathOrSame(targetRoot, absPath)) continue;
    const relFromTarget = toPosix(path.relative(targetRoot, absPath));
    map.set(relFromTarget, xy);
  }
  return map;
}

/** 判断某个即将被覆盖/删除的目标文件是否存在可能不可逆丢失的未提交本地改动。 */
function describeDirtyRisk(dirtyMap, relPosix, srcPath, destPath) {
  if (!dirtyMap) return null;
  const xy = dirtyMap.get(relPosix);
  if (!xy) return null;

  const matchesMother =
    srcPath && (Buffer.isBuffer(srcPath) || fs.existsSync(srcPath)) && filesEqual(srcPath, destPath);
  if (xy === '??') {
    if (matchesMother) return null; // 刚 init 且未改过的未跟踪文件，删/更均可逆
    return `${relPosix}（未跟踪文件且内容与母版不一致）`;
  }
  if (xy === 'A ' && matchesMother) {
    return null; // 刚 init 并暂存、未做任何自定义修改
  }
  return `${relPosix}（Git 状态 "${xy}"，含未提交的本地修改）`;
}

function assertMotherIntegrity({ requireSkill }) {
  const missing = [];
  if (!isMotherRepoDir(MOTHER_ROOT)) {
    missing.push('bin/airules.mjs');
  }
  if (!fs.existsSync(path.join(MOTHER_ROOT, 'AGENTS.md'))) {
    missing.push('AGENTS.md');
  }
  for (const dirRel of COPY_DIRS) {
    if (!fs.existsSync(path.join(MOTHER_ROOT, dirRel))) {
      missing.push(`${dirRel}/`);
    }
  }
  if (requireSkill) {
    const motherSkills = listMotherSkills();
    const expectedSkills = [...new Set([...REQUIRED_SKILLS, ...motherSkills])];
    for (const skillName of expectedSkills) {
      if (!fs.existsSync(path.join(MOTHER_ROOT, 'skills', skillName, 'SKILL.md'))) {
        missing.push(`skills/${skillName}/SKILL.md`);
      }
    }
  }

  if (missing.length > 0) {
    exitWithError(
      'airules 母版库自身不完整，无法继续执行',
      missing.map((m) => `母版库缺少：${path.join(MOTHER_ROOT, m)}`),
      [
        `请检查母版库目录 ${MOTHER_ROOT} 是否被误删文件`,
        '可在母版库根目录运行 `git status` / `git checkout -- <缺失路径>` 恢复后再重试',
      ],
    );
  }
}

function resolveTargetDir(rawDir, { forbidMother = false } = {}) {
  const targetRoot = path.resolve(rawDir || process.cwd());
  if (!fs.existsSync(targetRoot) || !fs.statSync(targetRoot).isDirectory()) {
    exitWithError(
      '目标目录不存在或不是文件夹',
      [`传入路径：${targetRoot}`],
      ['请确认目录路径拼写正确，或先创建该目录后再执行命令'],
    );
  }
  if (forbidMother && (isSubPathOrSame(MOTHER_ROOT, targetRoot) || isMotherRepoDir(targetRoot))) {
    exitWithError(
      '禁止对 airules 母版库自身或其子目录执行该操作',
      [`目标目录：${targetRoot}`, `母版库根：${MOTHER_ROOT}`],
      ['请先 `cd` 到需要接入/更新/卸载的业务项目目录后再执行'],
    );
  }
  return targetRoot;
}

function resolveSkillBase(targetRoot, customSkillDir) {
  const skillBaseAbs = customSkillDir
    ? path.resolve(targetRoot, customSkillDir)
    : path.join(targetRoot, '.agents', 'skills');

  if (isSubPathOrSame(MOTHER_ROOT, skillBaseAbs) || isSubPathOrSame(skillBaseAbs, MOTHER_ROOT)) {
    exitWithError(
      'Skills 目标路径落在了 airules 母版库目录内，已拒绝操作',
      [`计算出的 Skills 路径：${skillBaseAbs}`, `母版库目录：${MOTHER_ROOT}`],
      ['请修正 `--skill-dir` 参数，确保它指向业务项目内的目录（例如 `--skill-dir .agents/skills`）'],
    );
  }

  return {
    skillBaseAbs,
    displaySkillBase: formatDisplayPath(targetRoot, skillBaseAbs),
    isInsideTarget: isSubPathOrSame(targetRoot, skillBaseAbs),
  };
}

function parseSyncArgs(args, isUpdate) {
  const cmdName = isUpdate ? 'update' : 'init';
  const opts = {
    target: null,
    hooks: false,
    update: isUpdate,
    noSkill: false,
    skillDir: null,
    overwriteLocked: false,
    force: false,
    dryRun: false,
    noCheck: false,
  };

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--hooks') {
      opts.hooks = true;
    } else if (arg === '--no-skill') {
      opts.noSkill = true;
    } else if (arg === '--skill-dir') {
      if (!args[i + 1]) {
        exitWithError(
          '`--skill-dir` 缺少目录参数',
          [`命令：airules ${cmdName}`],
          [`示例：airules ${cmdName} --skill-dir .agents/skills`],
        );
      }
      opts.skillDir = args[i + 1];
      i += 1;
    } else if (arg === '--overwrite-locked') {
      opts.overwriteLocked = true;
    } else if (arg === '--force') {
      opts.force = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--no-check') {
      opts.noCheck = true;
    } else if (arg === '-h' || arg === '--help') {
      printHelp(cmdName);
      process.exit(0);
    } else if (arg.startsWith('-')) {
      exitWithError(
        `${cmdName} 不支持选项 "${arg}"`,
        [`未知参数：${arg}`],
        [`运行 \`airules help ${cmdName}\` 查看该命令支持的全部选项`],
      );
    } else if (!opts.target) {
      opts.target = arg;
    } else {
      exitWithError(
        `传入了多余的位置参数 "${arg}"`,
        [`已指定目标目录：${opts.target}`, `多余参数：${arg}`],
        [`运行 \`airules help ${cmdName}\` 查看正确用法`],
      );
    }
  }

  return opts;
}

function runCheckDocs(targetRoot) {
  const localCheck = path.join(targetRoot, 'scripts', 'check-docs.mjs');
  const motherCheck = path.join(MOTHER_ROOT, 'scripts', 'check-docs.mjs');
  let checkScript = null;
  if (fs.existsSync(localCheck)) {
    checkScript = localCheck;
  } else if (fs.existsSync(motherCheck)) {
    if (path.resolve(targetRoot) !== MOTHER_ROOT && fs.existsSync(path.join(targetRoot, 'AGENTS.md'))) {
      console.warn(
        `[airules] 提示：目标项目缺少 scripts/check-docs.mjs，已临时使用母版库校验脚本；如需补齐请运行 \`airules update\`。\n`,
      );
    }
    checkScript = motherCheck;
  }

  if (!checkScript) {
    exitWithError(
      '未找到文档体检脚本 check-docs.mjs',
      [`项目内路径不存在：${localCheck}`, `母版库路径不存在：${motherCheck}`],
      ['请检查母版库 scripts/check-docs.mjs 是否完整，或在目标项目运行 `airules update` 补齐'],
    );
  }

  const res = spawnSync(process.execPath, [checkScript, '--root', targetRoot], {
    cwd: targetRoot,
    stdio: 'inherit',
    windowsHide: true,
  });
  return res.status ?? 1;
}

function handleSync(args, { isUpdate }) {
  const opts = parseSyncArgs(args, isUpdate);
  const targetRoot = resolveTargetDir(opts.target, { forbidMother: true });
  assertMotherIntegrity({ requireSkill: !opts.noSkill });

  if (!isUpdate) {
    const destAgentsPath = path.join(targetRoot, 'AGENTS.md');
    const hasIntegratedAgents =
      fs.existsSync(destAgentsPath) && isAgentsIntegrated(fs.readFileSync(destAgentsPath, 'utf8'));
    const hasDocsIndex = fs.existsSync(path.join(targetRoot, CUSTOM_INDEX_FILE));
    const hasCheckScript = fs.existsSync(path.join(targetRoot, 'scripts', 'check-docs.mjs'));

    if (hasIntegratedAgents || (hasDocsIndex && hasCheckScript)) {
      console.log(`[airules] 检测到目标项目已接入 airules（未修改任何文件）：${targetRoot}\n`);
      console.log('建议改用升级流程：');
      console.log('  1. 同步最新通用规范、脚本与 Skills：airules update --hooks');
      console.log('  2. 若升级后存在旧版残留或体检报错，在 AI 对话中输入 /airules-update 自动完成收尾');
      console.log('  3. 只读查看当前接入状态：airules status');
      return;
    }
  }

  const dirtyMap = isUpdate ? readGitDirtyMap(targetRoot) : null;
  const plannedWrites = [];
  const dirtyConflicts = [];

  const report = {
    created: [],
    updated: [],
    protectedTemplates: [],
    protectedCustom: [],
    skipped: [],
    unchanged: [],
  };

  // 1. 规划 docs/ 与 scripts/ 同步
  for (const dirRel of COPY_DIRS) {
    const srcBase = path.join(MOTHER_ROOT, dirRel);
    for (const innerRel of collectFiles(srcBase)) {
      const relPosix = `${dirRel}/${innerRel}`;
      const srcPath = path.join(MOTHER_ROOT, relPosix);
      const destPath = path.join(targetRoot, relPosix);

      if (!fs.existsSync(destPath)) {
        plannedWrites.push({ srcPath, destPath, relPosix, kind: 'create' });
        continue;
      }

      if (filesEqual(srcPath, destPath)) {
        report.unchanged.push(relPosix);
        continue;
      }

      if (!opts.update) {
        report.skipped.push(relPosix);
        continue;
      }

      if (PROTECTED_TEMPLATES.has(relPosix)) {
        const protectReason = getTemplateProtectionReason(destPath);
        if (protectReason && !opts.overwriteLocked) {
          report.protectedTemplates.push(`${relPosix}（${protectReason}）`);
          continue;
        }
      }

      if (relPosix === CUSTOM_INDEX_FILE && !opts.force) {
        report.protectedCustom.push(
          `${relPosix}（含项目自定义索引内容，防止覆盖你登记的业务文档；如需以母版覆写请加 --force）`,
        );
        continue;
      }

      const dirtyRisk = describeDirtyRisk(dirtyMap, relPosix, srcPath, destPath);
      if (dirtyRisk && !opts.force) {
        dirtyConflicts.push(dirtyRisk);
        continue;
      }

      plannedWrites.push({ srcPath, destPath, relPosix, kind: 'update' });
    }
  }

  // 2. 规划全部配套 Skills 同步（默认 .agents/skills/<skill>/）
  if (!opts.noSkill) {
    const { skillBaseAbs } = resolveSkillBase(targetRoot, opts.skillDir);
    for (const skillName of listMotherSkills()) {
      const srcSkillDir = path.join(MOTHER_ROOT, 'skills', skillName);
      const destSkillDir = path.join(skillBaseAbs, skillName);
      for (const innerRel of collectFiles(srcSkillDir)) {
        const srcPath = path.join(srcSkillDir, innerRel);
        const destPath = path.join(destSkillDir, innerRel);
        const label = formatDisplayPath(targetRoot, destPath);

        if (!fs.existsSync(destPath)) {
          plannedWrites.push({ srcPath, destPath, relPosix: label, kind: 'create' });
          continue;
        }

        if (filesEqual(srcPath, destPath)) {
          report.unchanged.push(label);
          continue;
        }

        if (!opts.update) {
          report.skipped.push(label);
          continue;
        }

        const dirtyRisk = describeDirtyRisk(dirtyMap, label, srcPath, destPath);
        if (dirtyRisk && !opts.force) {
          dirtyConflicts.push(dirtyRisk);
          continue;
        }

        plannedWrites.push({ srcPath, destPath, relPosix: label, kind: 'update' });
      }
    }
  }

  // 3. 规划根目录 AGENTS.md（已有时不覆盖）；路由中的技能路径按本次实际 Skills 目录改写
  const { displaySkillBase: effectiveSkillBase } = resolveSkillBase(targetRoot, opts.skillDir);
  const srcAgents = renderAgentsContent(effectiveSkillBase);
  const destAgents = path.join(targetRoot, 'AGENTS.md');
  const pendingAgentsRel = PENDING_AGENTS_FILE;
  const pendingAgentsPath = path.join(targetRoot, pendingAgentsRel);
  let agentsOutcome = 'created';
  let staleSkillBases = [];

  if (!fs.existsSync(destAgents)) {
    plannedWrites.push({ srcPath: srcAgents, destPath: destAgents, relPosix: 'AGENTS.md', kind: 'create' });
    agentsOutcome = 'created';
  } else {
    const existingAgents = fs.readFileSync(destAgents, 'utf8');
    if (isAgentsIntegrated(existingAgents)) {
      agentsOutcome = 'already-integrated';
      report.unchanged.push('AGENTS.md');
      if (!opts.noSkill) {
        staleSkillBases = extractAgentsSkillBases(existingAgents).filter((base) => base !== effectiveSkillBase);
      }
    } else {
      agentsOutcome = 'needs-merge';
      if (!fs.existsSync(pendingAgentsPath)) {
        plannedWrites.push({
          srcPath: srcAgents,
          destPath: pendingAgentsPath,
          relPosix: pendingAgentsRel,
          kind: 'create',
        });
      } else if (filesEqual(srcAgents, pendingAgentsPath)) {
        report.unchanged.push(pendingAgentsRel);
      } else if (opts.update) {
        const dirtyRisk = describeDirtyRisk(dirtyMap, pendingAgentsRel, srcAgents, pendingAgentsPath);
        if (dirtyRisk && !opts.force) {
          dirtyConflicts.push(dirtyRisk);
        } else {
          plannedWrites.push({
            srcPath: srcAgents,
            destPath: pendingAgentsPath,
            relPosix: pendingAgentsRel,
            kind: 'update',
          });
        }
      } else {
        report.skipped.push(pendingAgentsRel);
      }
    }
  }

  // 若存在未提交变更冲突，在写入任何文件之前原子中止（避免写一半）
  if (dirtyConflicts.length > 0 && !opts.dryRun) {
    exitWithError(
      '检测到待覆盖文件存在未提交的本地修改，已中止更新以防不可逆丢失',
      dirtyConflicts,
      [
        '先运行 `git status` / `git diff` 确认改动，并 `git commit` 提交后再运行 `airules update`',
        '若确定要覆盖上述未提交的通用规范/脚本，可加 `--force` 参数重试（仍会自动保护已锁定/已填写的 DESIGN.md 与 release-and-deploy.md）',
      ],
    );
  }

  // 执行写入
  for (const item of plannedWrites) {
    writeFileWithDir(item.srcPath, item.destPath, item.relPosix, opts.dryRun);
    if (item.kind === 'create') {
      report.created.push(item.relPosix);
    } else {
      report.updated.push(item.relPosix);
    }
  }

  // 4. 可选启用 Git Hooks（仅当目标目录为独立 Git 仓库根且不覆盖自定义 hooksPath）
  let hooksMessage = null;
  if (opts.hooks) {
    const topRes = runGit(['rev-parse', '--show-toplevel'], targetRoot);
    if (topRes.status !== 0) {
      hooksMessage = '未检测到 Git 仓库，已跳过 core.hooksPath 配置（初始化 git init 后可手动启用）。';
    } else if (path.resolve(topRes.stdout.trim()) !== targetRoot) {
      hooksMessage = `目标目录属于上层 Git 仓库（${topRes.stdout.trim()}）的子目录，为安全起见未自动修改 core.hooksPath。`;
    } else {
      const currentRes = runGit(['config', '--local', '--get', 'core.hooksPath'], targetRoot);
      const currentHooksPath = currentRes.status === 0 ? currentRes.stdout.trim() : '';

      if (!currentHooksPath || currentHooksPath === HOOKS_PATH_VALUE) {
        if (!opts.dryRun) {
          const setRes = runGit(['config', '--local', 'core.hooksPath', HOOKS_PATH_VALUE], targetRoot);
          hooksMessage =
            setRes.status === 0
              ? `已启用 Git 钩子：core.hooksPath = ${HOOKS_PATH_VALUE}`
              : `启用 Git 钩子失败：${setRes.stderr.trim()}`;
        } else {
          hooksMessage = `[dry-run] 将执行：git config --local core.hooksPath ${HOOKS_PATH_VALUE}`;
        }
      } else {
        hooksMessage = `目标仓库已配置自定义 core.hooksPath="${currentHooksPath}"，未覆盖；如需切换请手动执行 git config core.hooksPath ${HOOKS_PATH_VALUE}`;
      }
    }
  }

  // 5. 输出摘要
  const modeTag = opts.dryRun ? '[预览模式 --dry-run] ' : '';
  const actionLabel = isUpdate ? '更新' : '接入';
  console.log(`${modeTag}airules ${actionLabel}目标：${targetRoot}\n`);

  if (dirtyConflicts.length > 0 && opts.dryRun) {
    console.log(`未提交修改冲突（正式执行将被拦截，需先 git commit 或加 --force）（${dirtyConflicts.length}）：`);
    for (const item of dirtyConflicts) console.log(`  - ${item}`);
  }

  const createdTitle = isUpdate
    ? '新增/补回缺失文件（若为项目主动删减的模块，可按需再移除）'
    : '新增文件';

  const sections = [
    [createdTitle, report.created],
    ['更新文件', report.updated],
    ['受保护跳过（模板已锁定或已填写草稿；如需重置模板请显式加 --overwrite-locked）', report.protectedTemplates],
    ['受保护跳过（项目自定义文件）', report.protectedCustom],
    ['已存在跳过（如需同步通用更新请运行 airules update）', report.skipped],
  ];

  for (const [title, list] of sections) {
    if (list.length === 0) continue;
    console.log(`${title}（${list.length}）：`);
    for (const item of list) console.log(`  - ${item}`);
  }

  if (report.unchanged.length > 0) {
    console.log(`内容一致无需变更：${report.unchanged.length} 个文件`);
  }

  const legacyPresent = isUpdate ? findLegacyManagedFiles(targetRoot) : [];
  if (legacyPresent.length > 0) {
    console.log(`已退役的旧版母版文件（${legacyPresent.length}，不会自动删除）：`);
    for (const item of legacyPresent) console.log(`  - ${item}`);
    console.log('  → 建议手动删除上述已退役文件，并同步清理 docs/README.md（及 AGENTS.md）中的旧链接。');
  }

  const legacySkillDirAbs = path.join(targetRoot, LEGACY_SKILL_DIR_REL);
  const hasLegacySkillDir =
    effectiveSkillBase !== LEGACY_SKILL_DIR_REL && pathExistsIncludingSymlink(legacySkillDirAbs);
  if (hasLegacySkillDir) {
    console.log(
      `提示：检测到目标项目残留旧版技能目录 ${LEGACY_SKILL_DIR_REL}/（未自动删改）；默认技能目录现已统一为 ${DEFAULT_SKILL_BASE_REL}/，确认无需保留后可自行清理。`,
    );
  }

  console.log('');
  if (agentsOutcome === 'needs-merge') {
    console.log('AGENTS.md 处理：目标项目已存在 AGENTS.md，未覆盖原文件。');
    console.log(`  → 已生成 ${pendingAgentsRel}，请将其中的硬规则与路由表合并进现有 AGENTS.md 后删除 ${pendingAgentsRel}。`);
  } else if (agentsOutcome === 'already-integrated') {
    console.log('AGENTS.md 处理：目标项目 AGENTS.md 已包含 airules 规范路由，已保留原文件。');
    if (staleSkillBases.length > 0) {
      console.log(
        `  ⚠ AGENTS.md 路由仍指向技能目录 ${staleSkillBases.join(', ')}，与本次 Skills 目录 ${effectiveSkillBase} 不一致。`,
      );
      console.log(
        `  → 请同步修改 AGENTS.md 中的技能路径为 ${effectiveSkillBase}/，或重新运行并加 --skill-dir ${staleSkillBases[0]} 沿用原目录。`,
      );
    }
  } else {
    console.log('AGENTS.md 处理：已创建 AGENTS.md，请替换顶部简介注释为本项目说明。');
  }

  if (hooksMessage) {
    console.log(`Git 钩子：${hooksMessage}`);
  }

  // 6. 自动运行目标项目体检
  let checkStatus = 0;
  if (!opts.dryRun && !opts.noCheck) {
    console.log('\n正在运行目标项目文档体检...');
    checkStatus = runCheckDocs(targetRoot);
    if (checkStatus !== 0) process.exitCode = checkStatus;
  }

  // 7. 按项目真实状态输出精简后续步骤（已锁定/已启用的项不再重复提醒）
  const nextSteps = [];
  const needsUpgradeFollowup =
    checkStatus !== 0 ||
    legacyPresent.length > 0 ||
    hasLegacySkillDir ||
    staleSkillBases.length > 0 ||
    (isUpdate && report.protectedCustom.length > 0 && report.created.some((f) => f.startsWith('docs/')));

  if (isUpdate && needsUpgradeFollowup) {
    nextSteps.push('在 AI 对话中手动输入 /airules-update，自动清理旧版残留、同步索引/路由并修复体检报错');
  } else if (!isUpdate) {
    nextSteps.push(
      agentsOutcome === 'needs-merge'
        ? `在 AI 对话中手动输入 /airules-setup，自动无损合并 ${pendingAgentsRel} 并完成冷启动引导`
        : '在 AI 对话中手动输入 /airules-setup，补全项目简介并完成冷启动引导',
    );
  }

  const topRes = runGit(['rev-parse', '--show-toplevel'], targetRoot);
  if (topRes.status === 0 && path.resolve(topRes.stdout.trim()) === targetRoot) {
    const hooksRes = runGit(['config', '--local', '--get', 'core.hooksPath'], targetRoot);
    const currentHooksPath = hooksRes.status === 0 ? hooksRes.stdout.trim() : '';
    if (!currentHooksPath && !(opts.hooks && !opts.dryRun)) {
      nextSteps.push(`启用 Git 钩子：git config core.hooksPath ${HOOKS_PATH_VALUE}`);
    }
  }

  const designStatus = readFrontmatterStatus(path.join(targetRoot, 'docs/design-rules/DESIGN.md'));
  if (designStatus === 'template') {
    nextSteps.push('首次 UI 开发前锁定 docs/design-rules/DESIGN.md（status: locked；纯后端可改为 status: disabled）');
  }

  const releaseStatus = readFrontmatterStatus(path.join(targetRoot, 'docs/workflow/release-and-deploy.md'));
  if (releaseStatus === 'template') {
    nextSteps.push('首次发版前锁定 docs/workflow/release-and-deploy.md（status: locked）');
  }

  if (nextSteps.length > 0) {
    console.log('\n后续步骤：');
    nextSteps.forEach((step, idx) => {
      console.log(`  ${idx + 1}. ${step}`);
    });
  } else {
    console.log('\n状态就绪：模板、钩子与体检均已到位，无需额外操作。');
  }
}

function handleUninstall(args) {
  const opts = {
    target: null,
    skillDir: null,
    removeLocked: false,
    removeAgents: false,
    force: false,
    keepHooks: false,
    keepSkill: false,
    dryRun: false,
  };

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--skill-dir') {
      if (!args[i + 1]) {
        exitWithError(
          '`--skill-dir` 缺少目录参数',
          ['命令：airules uninstall'],
          ['示例：airules uninstall --skill-dir .agents/skills'],
        );
      }
      opts.skillDir = args[i + 1];
      i += 1;
    } else if (arg === '--remove-locked') {
      opts.removeLocked = true;
    } else if (arg === '--remove-agents') {
      opts.removeAgents = true;
    } else if (arg === '--force') {
      opts.force = true;
    } else if (arg === '--keep-hooks') {
      opts.keepHooks = true;
    } else if (arg === '--keep-skill') {
      opts.keepSkill = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '-h' || arg === '--help') {
      printHelp('uninstall');
      return;
    } else if (arg.startsWith('-')) {
      exitWithError(
        `uninstall 不支持选项 "${arg}"`,
        [`未知参数：${arg}`],
        ['运行 `airules help uninstall` 查看该命令支持的全部选项'],
      );
    } else if (!opts.target) {
      opts.target = arg;
    } else {
      exitWithError(
        `传入了多余的位置参数 "${arg}"`,
        [`已指定目标目录：${opts.target}`, `多余参数：${arg}`],
        ['运行 `airules help uninstall` 查看正确用法'],
      );
    }
  }

  const targetRoot = resolveTargetDir(opts.target, { forbidMother: true });
  const dirtyMap = readGitDirtyMap(targetRoot);
  const dirtyConflicts = [];
  const plannedDeletes = [];

  const report = {
    removed: [],
    protectedTemplates: [],
    protectedCustom: [],
    keptCustomAgents: false,
    removedDirs: [],
  };

  // 1. 规划删除 docs/ 与 scripts/ 中属于母版套件的文件
  for (const dirRel of COPY_DIRS) {
    const srcBase = path.join(MOTHER_ROOT, dirRel);
    if (!fs.existsSync(srcBase)) continue;

    for (const innerRel of collectFiles(srcBase)) {
      const relPosix = `${dirRel}/${innerRel}`;
      const srcPath = path.join(MOTHER_ROOT, relPosix);
      const destPath = path.join(targetRoot, relPosix);
      if (!pathExistsIncludingSymlink(destPath)) continue;

      if (PROTECTED_TEMPLATES.has(relPosix)) {
        const protectReason = getTemplateProtectionReason(destPath, { forUninstall: true });
        if (protectReason && !opts.removeLocked && !opts.force) {
          report.protectedTemplates.push(`${relPosix}（${protectReason}）`);
          continue;
        }
      }

      if (relPosix === CUSTOM_INDEX_FILE && !filesEqual(srcPath, destPath) && !opts.force) {
        report.protectedCustom.push(
          `${relPosix}（含项目自定义索引内容，防止误删你的业务文档目录；如需强制删除请加 --force）`,
        );
        continue;
      }

      const dirtyRisk = describeDirtyRisk(dirtyMap, relPosix, srcPath, destPath);
      if (dirtyRisk && !opts.force) {
        dirtyConflicts.push(dirtyRisk);
        continue;
      }

      plannedDeletes.push({ absPath: destPath, label: relPosix });
    }
  }

  // 1b. 兼容清理历史版本曾分发的已退役文档（如 docs/workflow/git-workflow.md）
  for (const legacyRel of LEGACY_MANAGED_FILES) {
    const destPath = path.join(targetRoot, legacyRel);
    if (!pathExistsIncludingSymlink(destPath)) continue;
    const dirtyRisk = describeDirtyRisk(dirtyMap, legacyRel, null, destPath);
    if (dirtyRisk && !opts.force) {
      dirtyConflicts.push(dirtyRisk);
      continue;
    }
    plannedDeletes.push({ absPath: destPath, label: legacyRel });
  }

  // 2. 规划清理待合并临时文件与 AGENTS.md
  const pendingAgentsPath = path.join(targetRoot, PENDING_AGENTS_FILE);
  if (pathExistsIncludingSymlink(pendingAgentsPath)) {
    plannedDeletes.push({ absPath: pendingAgentsPath, label: PENDING_AGENTS_FILE });
  }

  const destAgents = path.join(targetRoot, 'AGENTS.md');
  if (pathExistsIncludingSymlink(destAgents)) {
    const { displaySkillBase: uninstallSkillBase } = resolveSkillBase(targetRoot, opts.skillDir);
    const renderedAgents = renderAgentsContent(uninstallSkillBase);
    const defaultAgents = path.join(MOTHER_ROOT, 'AGENTS.md');
    const agentsUnmodified = filesEqual(renderedAgents, destAgents) || filesEqual(defaultAgents, destAgents);
    const srcAgents = filesEqual(renderedAgents, destAgents) ? renderedAgents : defaultAgents;
    if (opts.removeAgents || opts.force || agentsUnmodified) {
      const dirtyRisk = describeDirtyRisk(dirtyMap, 'AGENTS.md', srcAgents, destAgents);
      if (dirtyRisk && !opts.force) {
        dirtyConflicts.push(dirtyRisk);
      } else {
        plannedDeletes.push({ absPath: destAgents, label: 'AGENTS.md' });
      }
    } else {
      report.keptCustomAgents = true;
    }
  }

  // 3. 规划清理全部配套 Skills 目录（默认 .agents/skills/<skill>/）
  const { skillBaseAbs, isInsideTarget } = resolveSkillBase(targetRoot, opts.skillDir);
  if (!opts.keepSkill) {
    const managedSkills = [...new Set([...listMotherSkills(), ...REQUIRED_SKILLS])];
    for (const skillName of managedSkills) {
      const destSkillDir = path.join(skillBaseAbs, skillName);
      if (!pathExistsIncludingSymlink(destSkillDir)) continue;

      const srcSkillDir = path.join(MOTHER_ROOT, 'skills', skillName);
      const displaySkillDir = formatDisplayPath(targetRoot, destSkillDir);
      const localSkillFiles = fs.lstatSync(destSkillDir).isSymbolicLink() ? [] : collectFiles(destSkillDir);
      let skillDirty = false;
      for (const innerRel of localSkillFiles) {
        const destFile = path.join(destSkillDir, innerRel);
        const srcFile = path.join(srcSkillDir, innerRel);
        const relFromTarget = formatDisplayPath(targetRoot, destFile);
        const dirtyRisk = describeDirtyRisk(dirtyMap, relFromTarget, srcFile, destFile);
        if (dirtyRisk && !opts.force) {
          dirtyConflicts.push(dirtyRisk);
          skillDirty = true;
        }
      }
      if (!skillDirty) {
        plannedDeletes.push({ absPath: destSkillDir, label: `${displaySkillDir}/` });
      }
    }
  }

  // 若存在未提交变更冲突，在删除任何文件之前原子中止
  if (dirtyConflicts.length > 0 && !opts.dryRun) {
    exitWithError(
      '检测到待删除文件存在未提交的本地修改，已中止卸载以防不可逆丢失',
      dirtyConflicts,
      [
        '先运行 `git status` / `git diff` 确认改动，并 `git commit` 备份后再运行 `airules uninstall`',
        '若确定不再需要这些本地修改，请加 `--force` 参数重试（先加 `--dry-run` 预览更稳妥）',
      ],
    );
  }

  // 执行删除
  for (const item of plannedDeletes) {
    if (!opts.dryRun) {
      removePathSafely(item.absPath);
    }
    report.removed.push(item.label);
  }

  // 4. 清理变空的目录
  if (!opts.dryRun) {
    for (const dirRel of [...COPY_DIRS, '.agents']) {
      const dirAbs = path.join(targetRoot, dirRel);
      if (fs.existsSync(dirAbs)) {
        report.removedDirs.push(...pruneEmptyTree(dirAbs, targetRoot, false));
      }
    }
    if (opts.skillDir && isInsideTarget && fs.existsSync(skillBaseAbs)) {
      report.removedDirs.push(...pruneEmptyParentDirs(skillBaseAbs, targetRoot, false));
    }
  }

  // 5. 取消指向 scripts/git-hooks 的 Git core.hooksPath 配置
  let hooksMessage = null;
  if (!opts.keepHooks) {
    const topRes = runGit(['rev-parse', '--show-toplevel'], targetRoot);
    if (topRes.status === 0 && path.resolve(topRes.stdout.trim()) === targetRoot) {
      const currentRes = runGit(['config', '--local', '--get', 'core.hooksPath'], targetRoot);
      const currentHooksPath = currentRes.status === 0 ? currentRes.stdout.trim() : '';
      if (currentHooksPath === HOOKS_PATH_VALUE) {
        if (!opts.dryRun) {
          const unsetRes = runGit(['config', '--local', '--unset', 'core.hooksPath'], targetRoot);
          hooksMessage =
            unsetRes.status === 0
              ? `已取消 Git 钩子配置（原值：${HOOKS_PATH_VALUE}）`
              : `取消 Git 钩子配置失败：${unsetRes.stderr.trim()}`;
        } else {
          hooksMessage = `[dry-run] 将执行：git config --local --unset core.hooksPath（当前值：${HOOKS_PATH_VALUE}）`;
        }
      } else if (currentHooksPath) {
        hooksMessage = `保留自定义 core.hooksPath="${currentHooksPath}"（非 airules 钩子，未改动）`;
      }
    }
  }

  // 6. 输出摘要
  const modeTag = opts.dryRun ? '[预览模式 --dry-run] ' : '';
  console.log(`${modeTag}airules 卸载目标：${targetRoot}\n`);

  if (
    dirtyConflicts.length === 0 &&
    report.removed.length === 0 &&
    report.protectedTemplates.length === 0 &&
    report.protectedCustom.length === 0 &&
    !report.keptCustomAgents &&
    !hooksMessage
  ) {
    console.log('目标目录未检测到已安装的 airules 文件或钩子配置，无需卸载。');
    return;
  }

  if (dirtyConflicts.length > 0 && opts.dryRun) {
    console.log(`未提交修改冲突（正式执行将被拦截，需先 git commit 或加 --force）（${dirtyConflicts.length}）：`);
    for (const item of dirtyConflicts) console.log(`  - ${item}`);
  }

  if (report.removed.length > 0) {
    const verb = opts.dryRun ? '将删除' : '已删除';
    console.log(`${verb}（${report.removed.length}）：`);
    for (const item of report.removed) console.log(`  - ${item}`);
  }

  if (report.removedDirs.length > 0) {
    const uniqueDirs = [...new Set(report.removedDirs)];
    console.log(`已清理空目录（${uniqueDirs.length}）：`);
    for (const d of uniqueDirs) console.log(`  - ${d}/`);
  }

  if (report.protectedTemplates.length > 0) {
    console.log(`受保护保留（模板已锁定或已填写草稿；如需一并删除请加 --remove-locked 或 --force）（${report.protectedTemplates.length}）：`);
    for (const item of report.protectedTemplates) console.log(`  - ${item}`);
  }

  if (report.protectedCustom.length > 0) {
    console.log(`受保护保留（项目自定义文件）（${report.protectedCustom.length}）：`);
    for (const item of report.protectedCustom) console.log(`  - ${item}`);
  }

  if (report.keptCustomAgents) {
    console.log(
      'AGENTS.md 处理：检测到已自定义或合并过，已保留原文件（请手动移除其中的 airules 路由段，或加 --remove-agents / --force 删除）。',
    );
  }

  if (hooksMessage) {
    console.log(`Git 钩子：${hooksMessage}`);
  }

  console.log('\n提示：如需取消本机 `airules` 短命令入口，请运行 `npm unlink -g airules`。');
}

function handleCheck(args) {
  let target = null;
  for (const arg of args) {
    if (arg === '-h' || arg === '--help') {
      printHelp('check');
      return;
    }
    if (arg.startsWith('-')) {
      exitWithError(
        `check 不支持选项 "${arg}"`,
        [`未知参数：${arg}`],
        ['运行 `airules help check` 查看正确用法'],
      );
    }
    if (!target) {
      target = arg;
    } else {
      exitWithError(
        `传入了多余的位置参数 "${arg}"`,
        [`已指定目标目录：${target}`, `多余参数：${arg}`],
        ['运行 `airules help check` 查看正确用法'],
      );
    }
  }
  const targetRoot = resolveTargetDir(target);
  const status = runCheckDocs(targetRoot);
  if (status !== 0) process.exitCode = status;
}

function handleStatus(args) {
  const opts = {
    target: null,
    skillDir: null,
  };

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--skill-dir') {
      if (!args[i + 1]) {
        exitWithError(
          '`--skill-dir` 缺少目录参数',
          ['命令：airules status'],
          ['示例：airules status --skill-dir .agents/skills'],
        );
      }
      opts.skillDir = args[i + 1];
      i += 1;
    } else if (arg === '-h' || arg === '--help') {
      printHelp('status');
      return;
    } else if (arg.startsWith('-')) {
      exitWithError(
        `status 不支持选项 "${arg}"`,
        [`未知参数：${arg}`],
        ['运行 `airules help status` 查看正确用法'],
      );
    } else if (!opts.target) {
      opts.target = arg;
    } else {
      exitWithError(
        `传入了多余的位置参数 "${arg}"`,
        [`已指定目标目录：${opts.target}`, `多余参数：${arg}`],
        ['运行 `airules help status` 查看正确用法'],
      );
    }
  }

  const targetRoot = resolveTargetDir(opts.target);
  const isMother = isMotherRepoDir(targetRoot);
  console.log(`目标目录：${targetRoot}${isMother ? '（airules 母版库自身）' : ''}\n`);

  // 1. 接入文件与漂移检测
  let totalKitFiles = 0;
  let installedCount = 0;
  const outdatedGeneric = [];
  const customizedProtected = [];
  const missingFiles = [];

  for (const dirRel of COPY_DIRS) {
    const srcBase = path.join(MOTHER_ROOT, dirRel);
    for (const innerRel of collectFiles(srcBase)) {
      totalKitFiles += 1;
      const relPosix = `${dirRel}/${innerRel}`;
      const srcPath = path.join(MOTHER_ROOT, relPosix);
      const destPath = path.join(targetRoot, relPosix);

      if (!fs.existsSync(destPath)) {
        missingFiles.push(relPosix);
        continue;
      }
      installedCount += 1;
      if (!isMother && !filesEqual(srcPath, destPath)) {
        if (PROTECTED_TEMPLATES.has(relPosix) && getTemplateProtectionReason(destPath)) {
          customizedProtected.push(`${relPosix}（${getTemplateProtectionReason(destPath)}）`);
        } else if (relPosix === CUSTOM_INDEX_FILE) {
          customizedProtected.push(`${relPosix}（已自定义文档索引）`);
        } else {
          outdatedGeneric.push(relPosix);
        }
      }
    }
  }

  console.log(`规范套件：${installedCount}/${totalKitFiles} 个文件已存在`);
  if (missingFiles.length > 0 && installedCount > 0) {
    console.log(`  缺失文件（${missingFiles.length}，可运行 airules update 补齐）：${missingFiles.join(', ')}`);
  }
  if (outdatedGeneric.length > 0) {
    console.log(`  与母版库存在差异（可运行 airules update 同步，${outdatedGeneric.length}）：`);
    for (const f of outdatedGeneric) console.log(`    - ${f}`);
  }
  if (customizedProtected.length > 0) {
    console.log(`  项目已定制并受保护（${customizedProtected.length}）：`);
    for (const f of customizedProtected) console.log(`    - ${f}`);
  }
  const legacyPresent = !isMother ? findLegacyManagedFiles(targetRoot) : [];
  if (legacyPresent.length > 0) {
    console.log(
      `  已退役旧版文件（${legacyPresent.length}，建议手动删除并清理 docs/README.md 中的旧链接）：${legacyPresent.join(', ')}`,
    );
  }

  // 2. AGENTS.md 状态
  const agentsPath = path.join(targetRoot, 'AGENTS.md');
  const pendingAgentsPath = path.join(targetRoot, PENDING_AGENTS_FILE);
  let agentsState = '未创建';
  if (fs.existsSync(agentsPath)) {
    const content = fs.readFileSync(agentsPath, 'utf8');
    if (!isAgentsIntegrated(content)) {
      agentsState = fs.existsSync(pendingAgentsPath)
        ? `已存在（未接入路由；检测到待合并 ${PENDING_AGENTS_FILE}）`
        : '已存在（未接入 airules 路由）';
    } else if (!isMother && content.includes('接入新项目时替换为')) {
      agentsState = '已接入（顶部项目简介注释待替换）';
    } else {
      agentsState = '已接入';
    }
  }
  console.log(`AGENTS.md：${agentsState}`);

  // 3. 模板锁定状态
  const designStatus = readFrontmatterStatus(path.join(targetRoot, 'docs/design-rules/DESIGN.md'));
  const releaseStatus = readFrontmatterStatus(path.join(targetRoot, 'docs/workflow/release-and-deploy.md'));
  console.log(`模板状态：DESIGN.md = ${designStatus} | release-and-deploy.md = ${releaseStatus}`);

  // 4. 配套 Skills 状态
  if (!isMother) {
    const motherSkills = listMotherSkills();
    const { skillBaseAbs, displaySkillBase } = resolveSkillBase(targetRoot, opts.skillDir);
    const installedSkills = [];
    const missingSkills = [];
    const outdatedSkills = [];

    for (const skillName of motherSkills) {
      const srcSkillFile = path.join(MOTHER_ROOT, 'skills', skillName, 'SKILL.md');
      const localSkillFile = path.join(skillBaseAbs, skillName, 'SKILL.md');
      if (!fs.existsSync(localSkillFile)) {
        missingSkills.push(skillName);
      } else {
        installedSkills.push(skillName);
        if (fs.existsSync(srcSkillFile) && !filesEqual(srcSkillFile, localSkillFile)) {
          outdatedSkills.push(skillName);
        }
      }
    }

    if (installedSkills.length === 0) {
      console.log(`配套 Skills：未安装（目标目录：${displaySkillBase}/）`);
    } else {
      const extraParts = [];
      if (missingSkills.length > 0) extraParts.push(`缺失：${missingSkills.join(', ')}`);
      if (outdatedSkills.length > 0) extraParts.push(`可更新：${outdatedSkills.join(', ')}`);
      const suffix = extraParts.length > 0 ? `；${extraParts.join('；')}，可运行 airules update` : '';
      console.log(
        `配套 Skills：已安装 ${installedSkills.length}/${motherSkills.length}（${displaySkillBase}/：${installedSkills.join(', ')}${suffix}）`,
      );
    }
  } else {
    const motherSkills = listMotherSkills();
    console.log(`内置 Skills：${motherSkills.length} 个（${motherSkills.join(', ')}）`);
  }

  // 5. Git 分支与钩子状态
  const topRes = runGit(['rev-parse', '--show-toplevel'], targetRoot);
  if (topRes.status !== 0) {
    console.log('Git 状态：非 Git 仓库');
  } else {
    const branchRes = runGit(['branch', '--show-current'], targetRoot);
    const branch = branchRes.status === 0 ? branchRes.stdout.trim() || '(detached)' : 'unknown';
    const hooksRes = runGit(['config', '--local', '--get', 'core.hooksPath'], targetRoot);
    const hooksPath = hooksRes.status === 0 ? hooksRes.stdout.trim() : '';
    const hooksLabel = !hooksPath
      ? '未启用'
      : hooksPath === HOOKS_PATH_VALUE
        ? `已启用（${hooksPath}）`
        : `自定义（${hooksPath}）`;
    console.log(`Git 状态：当前分支 = ${branch} | 钩子 = ${hooksLabel}`);
  }
}

function main() {
  const [command, ...rest] = process.argv.slice(2);

  if (!command || command === '-h' || command === '--help') {
    printHelp();
    return;
  }

  if (command === 'help') {
    const sub = rest[0];
    if (sub && !COMMAND_HELP[sub]) {
      exitWithError(
        `未知命令 "${sub}"`,
        [`不支持查看 "${sub}" 的帮助信息`],
        ['运行 `airules help` 查看所有可用命令（init / update / uninstall / status / check / help）'],
      );
    }
    printHelp(sub || null);
    return;
  }

  if (command === '-v' || command === '--version') {
    console.log(readPkgVersion());
    return;
  }

  switch (command) {
    case 'init':
      handleSync(rest, { isUpdate: false });
      break;
    case 'update':
      handleSync(rest, { isUpdate: true });
      break;
    case 'uninstall':
      handleUninstall(rest);
      break;
    case 'status':
      handleStatus(rest);
      break;
    case 'check':
      handleCheck(rest);
      break;
    default:
      exitWithError(
        `未知命令 "${command}"`,
        [`CLI 不支持命令 "${command}"`],
        ['运行 `airules help` 查看所有可用命令（init / update / uninstall / status / check / help）'],
      );
  }
}

main();
