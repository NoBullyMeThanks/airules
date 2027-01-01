#!/usr/bin/env node
/**
 * 文档规范与冷启动体检脚本。只读、零依赖，无网络请求。
 *
 * 用法：
 *   node scripts/check-docs.mjs
 *   node scripts/check-docs.mjs --root <目标仓库目录>
 *
 * 校验范围：
 *   - 母版库（检测根目录存在 bin/airules.mjs）：扫描根目录 AGENTS.md、README.md、全部 docs/**\/*.md 与 skills/*\/SKILL.md
 *   - 业务项目：扫描根目录 AGENTS.md、docs/README.md、规范子目录 docs/{design-rules,specs,workflow}/**\/*.md 与已安装的 .agents/skills/*\/SKILL.md（不干扰业务项目原有 docs/ 子目录）
 *   1. 核心结构存在性（AGENTS.md、docs/、docs/README.md）与 AGENTS.md 章节/路由表校验
 *   2. Markdown 本地内联链接与图片是否存在，且大小写与磁盘一致
 *   3. AGENTS.md 与规范文档对母版库专属文件（bin/airules.mjs、根目录 skills/）零耦合
 *   4. skills/*\/SKILL.md（或 .agents/skills/*\/SKILL.md）严格一级目录结构、YAML frontmatter（name 与目录名一致、description 非空）及手动触发声明校验
 *   5. 规范目录内子目录与文件名符合 kebab-case（放行 README.md、DESIGN.md 与 SemVer 版本号 vX.Y.Z.md），且均已在 docs/README.md 登记（零孤儿文档）
 *   6. 含 status frontmatter 的模板文档状态合法；status: locked 时无残留 <...> 占位符
 *   7. DESIGN.md 的中文字体回退链、锁定行数提醒以及 WCAG AA 色彩对比度自动计算
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DOCS_REL = 'docs';
const GOVERNED_SUBDIRS = ['design-rules', 'specs', 'workflow'];
const DEFAULT_SKILL_BASE = '.agents/skills';
const KNOWN_SKILL_BASES = [DEFAULT_SKILL_BASE, '.claude/skills', '.cursor/skills'];
const MANUAL_ONLY_SKILLS = new Set(['airules-setup', 'airules-update', 'airules-verify', 'airules-review']);
const MOTHER_ONLY_PATTERNS = [
  { label: 'bin/airules.mjs', regex: /\bbin\/airules\.mjs\b/g },
  { label: 'DESIGN模板画廊.html', regex: /DESIGN模板画廊\.html/g },
  { label: 'skills/', regex: /(?<!\.agents\/)(?:^|[^a-zA-Z0-9_./-])(?:\.\/)?skills\/[a-z0-9-]+/g },
];
const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.output',
  '.venv',
  'venv',
  'target',
  '__pycache__',
]);
const KEBAB_DIR_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KEBAB_FILE_RE = /^[a-z0-9]+(-[a-z0-9]+)*\.md$/;
const SEMVER_FILE_RE = /^v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?\.md$/;
const ALLOWED_UPPER_FILES = new Set(['README.md', 'DESIGN.md']);
const HTML_TAG_RE =
  /^\/?(a|abbr|b|blockquote|br|code|dd|del|details|div|dl|dt|em|h[1-6]|hr|i|img|ins|kbd|li|mark|ol|p|pre|q|rp|rt|ruby|s|samp|small|span|strong|sub|summary|sup|table|tbody|td|tfoot|th|thead|tr|u|ul|var)(\s+[^>]*)?\/?$/i;
const CN_SANS_FALLBACKS = ['PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', 'Hiragino Sans GB', 'Source Han Sans'];
const CN_SERIF_FALLBACKS = ['Songti SC', 'Noto Serif SC', 'STSong', 'SimSun', 'Source Han Serif'];

function parseRootArg(argv) {
  const idx = argv.indexOf('--root');
  if (idx !== -1 && argv[idx + 1]) return path.resolve(argv[idx + 1]);
  return path.resolve(SCRIPT_DIR, '..');
}

const ROOT = parseRootArg(process.argv.slice(2));
const IS_MOTHER_REPO = fs.existsSync(path.join(ROOT, 'bin', 'airules.mjs'));

const failures = [];
const warnings = [];
let markdownFileCount = 0;
let markdownLinkCount = 0;
let indexedDocCount = 0;
let skillCheckCount = 0;
let contrastCheckCount = 0;

function toPosix(value) {
  return value.split(path.sep).join('/');
}

function rel(filePath) {
  return toPosix(path.relative(ROOT, filePath));
}

function lineAt(text, offset) {
  let line = 1;
  for (let i = 0; i < offset; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function blank(text) {
  return text.replace(/[^\r\n]/g, ' ');
}

function maskCode(text) {
  let masked = '';
  let fence = null;

  for (const line of text.split(/(?<=\n)/)) {
    const bare = line.replace(/\r?\n$/, '');

    if (fence) {
      masked += blank(line);
      const close = bare.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === fence.char && close[1].length >= fence.length) {
        fence = null;
      }
      continue;
    }

    const open = bare.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (open && !(open[1][0] === '`' && open[2].includes('`'))) {
      fence = { char: open[1][0], length: open[1].length };
      masked += blank(line);
      continue;
    }

    masked += line;
  }

  const chars = masked.split('');
  let i = 0;
  while (i < chars.length) {
    if (chars[i] !== '`') {
      i += 1;
      continue;
    }

    let openEnd = i;
    while (chars[openEnd] === '`') openEnd += 1;
    const tickCount = openEnd - i;
    let search = openEnd;
    let closeEnd = -1;

    while (search < chars.length) {
      if (chars[search] !== '`') {
        search += 1;
        continue;
      }
      let runEnd = search;
      while (chars[runEnd] === '`') runEnd += 1;
      if (runEnd - search === tickCount) {
        closeEnd = runEnd;
        break;
      }
      search = runEnd;
    }

    if (closeEnd === -1) {
      i = openEnd;
      continue;
    }

    for (let p = i; p < closeEnd; p += 1) {
      if (chars[p] !== '\n' && chars[p] !== '\r') chars[p] = ' ';
    }
    i = closeEnd;
  }

  return chars.join('');
}

function caseMismatch(absolutePath) {
  const fsRoot = path.parse(absolutePath).root;
  let current = fsRoot;

  for (const part of path.relative(fsRoot, absolutePath).split(path.sep).filter(Boolean)) {
    let entries;
    try {
      entries = fs.readdirSync(current);
    } catch {
      return null;
    }

    if (entries.includes(part)) {
      current = path.join(current, part);
      continue;
    }

    const actual = entries.find((entry) => entry.toLowerCase() === part.toLowerCase());
    if (actual) return actual;
    return null;
  }

  return null;
}

function validateTarget(absolutePath) {
  if (!fs.existsSync(absolutePath)) return '目标不存在';
  const mismatch = caseMismatch(absolutePath);
  if (mismatch) return `大小写与磁盘上的 "${mismatch}" 不一致`;
  return null;
}

function collectMarkdown(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectMarkdown(fullPath));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      files.push(fullPath);
    }
  }
  return files;
}

function parseDestination(raw) {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('<')) return trimmed.split(/\s+/)[0];
  const end = trimmed.indexOf('>');
  return end === -1 ? trimmed.slice(1) : trimmed.slice(1, end);
}

function extractLocalLinks(file, content) {
  const masked = maskCode(content);
  const linkPattern = /!?\[[^\]\r\n]*\]\(([^)\r\n]+)\)/g;
  const links = [];

  for (const match of masked.matchAll(linkPattern)) {
    const destination = parseDestination(match[1]);
    if (!destination || destination.startsWith('#')) continue;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(destination) || destination.startsWith('//')) continue;

    const rawTarget = destination.split('#', 1)[0].split('?', 1)[0];
    links.push({
      destination,
      rawTarget,
      line: lineAt(masked, match.index),
    });
  }
  return links;
}

function checkMarkdown(file) {
  const content = fs.readFileSync(file, 'utf8');
  const relativeFile = rel(file);
  markdownFileCount += 1;

  for (const link of extractLocalLinks(file, content)) {
    markdownLinkCount += 1;
    let decodedTarget;
    try {
      decodedTarget = decodeURIComponent(link.rawTarget);
    } catch {
      failures.push({
        file: relativeFile,
        line: link.line,
        reference: link.destination,
        reason: '路径包含无效的 URL 编码',
      });
      continue;
    }

    const normalized = decodedTarget.replaceAll('\\', '/');
    const absolutePath = normalized.startsWith('/')
      ? path.resolve(ROOT, `.${normalized}`)
      : path.resolve(path.dirname(file), normalized);
    const reason = validateTarget(absolutePath);
    if (reason) {
      failures.push({
        file: relativeFile,
        line: link.line,
        reference: link.destination,
        reason,
        fix: reason.includes('大小写')
          ? '将链接中的路径大小写修改为与磁盘完全一致，防止 Linux / CI 环境断链'
          : '确认目标文件是否被误删、重命名或移动，然后修复该链接路径或恢复缺失文件',
      });
    }
  }
}

/** 校验 AGENTS.md 核心章节结构、路由表与技能路径引用（兼容新旧版本标题）。 */
function checkAgentsStructure() {
  const rootAgents = path.join(ROOT, 'AGENTS.md');
  if (!fs.existsSync(rootAgents)) return;

  const content = fs.readFileSync(rootAgents, 'utf8');
  const requiredSections = [
    { label: '## 一、硬规则', regex: /^##\s+一、硬规则/m },
    { label: '## 二、按场景路由（文档与技能）', regex: /^##\s+二、按场景(?:文档)?路由/m },
    { label: '## 三、文档与规则维护', regex: /^##\s+三、文档(?:与规则)?维护/m },
  ];

  for (const section of requiredSections) {
    if (!section.regex.test(content)) {
      failures.push({
        file: 'AGENTS.md',
        line: 1,
        reference: section.label,
        reason: `AGENTS.md 缺少核心章节「${section.label}」`,
        fix: '请对照母版 AGENTS.md 保留全局硬规则、按场景路由表与文档维护三段骨架',
      });
    }
  }

  const routeIdx = content.search(/^##\s+二、按场景(?:文档)?路由/m);
  if (routeIdx !== -1) {
    const afterRoute = content.slice(routeIdx);
    const nextSectionOffset = afterRoute.slice(1).search(/^##\s+/m);
    const routeBlock = nextSectionOffset === -1 ? afterRoute : afterRoute.slice(0, nextSectionOffset + 1);
    const hasTable = /^\|\s*:?---/m.test(routeBlock);
    if (!hasTable) {
      failures.push({
        file: 'AGENTS.md',
        line: lineAt(content, routeIdx),
        reference: '按场景路由表',
        reason: 'AGENTS.md 的按场景路由章节未检测到 Markdown 路由表格',
        fix: '请在「按场景路由」章节使用 Markdown 表格声明触发条件与必读文档/技能',
      });
    }
  }

  // 校验 AGENTS.md 路由中引用的任意 <skill-dir>/<name>/SKILL.md（业务项目强制存在，母版映射到根目录 skills/）
  for (const ref of extractAgentsSkillRefs(content)) {
    const expectedFile = IS_MOTHER_REPO
      ? path.join(ROOT, 'skills', ref.name, 'SKILL.md')
      : path.join(ROOT, ref.base, ref.name, 'SKILL.md');
    const reason = validateTarget(expectedFile);
    if (!reason) continue;

    failures.push({
      file: 'AGENTS.md',
      line: ref.line,
      reference: ref.raw,
      reason: `路由中引用的技能文件不可用：${reason}`,
      fix: IS_MOTHER_REPO
        ? `请确认母版库中存在 skills/${ref.name}/SKILL.md`
        : `请运行 \`airules update --skill-dir ${ref.base}\` 补齐缺失的 Skill，或修正 AGENTS.md 中的技能路径`,
    });
  }
}

/** 提取 AGENTS.md 中引用的 <skill-dir>/<name>/SKILL.md（如 .agents/skills）。 */
function extractAgentsSkillRefs(content) {
  const refs = [];
  for (const match of content.matchAll(/([A-Za-z0-9_./-]*skills)\/([a-z0-9-]+)\/SKILL\.md/g)) {
    if (match[1].startsWith('//')) continue;
    refs.push({
      raw: match[0],
      base: match[1].replace(/^\.\//, ''),
      name: match[2],
      line: lineAt(content, match.index),
    });
  }
  return refs;
}

/** 递归扫描一级 Skill 目录内部的更深层子目录，找出所有违规嵌套的 SKILL.md。 */
function findNestedSkillFiles(skillDir) {
  const nested = [];
  function walk(currentDir, depth) {
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (depth >= 1 && entry.isFile() && entry.name.toLowerCase() === 'skill.md') {
        nested.push(fullPath);
      }
    }
  }
  walk(skillDir, 0);
  return nested;
}

/** 校验某个 skillsRoot 的一级目录结构、无散落 .md、无更深层嵌套 SKILL.md，以及下属 Skill 定义。 */
function validateSkillsRoot(skillsRoot, { scanAll = true, requireNonEmpty = false, referencedNames = new Set() } = {}) {
  const entries = fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  // 1. 禁止 skillsRoot 下存在非目录的散落 .md 文件
  for (const entry of entries) {
    if (!entry.isDirectory() && entry.name.toLowerCase().endsWith('.md')) {
      const strayFile = path.join(skillsRoot, entry.name);
      failures.push({
        file: rel(strayFile),
        line: 1,
        reference: rel(strayFile),
        reason: `Skills 根目录 "${rel(skillsRoot)}/" 仅允许 <skill-name>/SKILL.md 一级目录结构，禁止散落 Markdown 文件`,
        fix: `请移除散落文件 "${entry.name}"，或将其归入规范的一级 Skill 子目录（${rel(skillsRoot)}/<skill-name>/SKILL.md）`,
      });
    }
  }

  const dirs = entries.filter((entry) => entry.isDirectory() && !IGNORED_DIRS.has(entry.name));
  if (requireNonEmpty && dirs.length === 0) {
    failures.push({
      file: `${rel(skillsRoot)}/`,
      line: 1,
      reference: `${rel(skillsRoot)}/`,
      reason: `${rel(skillsRoot)}/ 目录下未发现任何 Skill 子目录`,
      fix: `请在 ${rel(skillsRoot)}/<skill-name>/ 下提供 SKILL.md`,
    });
    return;
  }

  for (const dir of dirs) {
    const skillDir = path.join(skillsRoot, dir.name);
    const shouldCheck = scanAll || dir.name.startsWith('airules-') || referencedNames.has(dir.name);
    if (!shouldCheck) continue;

    // 2. 禁止一级 Skill 子目录内部嵌套更深层的 SKILL.md
    for (const nestedFile of findNestedSkillFiles(skillDir)) {
      failures.push({
        file: rel(nestedFile),
        line: 1,
        reference: rel(nestedFile),
        reason: `Skill 目录仅允许一级结构（${rel(skillsRoot)}/<skill-name>/SKILL.md），检测到违规嵌套的 SKILL.md`,
        fix: `请将嵌套技能提升至一级目录（${rel(skillsRoot)}/<skill-name>/SKILL.md）或删除多余的嵌套 SKILL.md`,
      });
    }

    validateSkillDir(skillDir);
  }
}

/** 校验 skills/*\/SKILL.md（母版）或业务项目实际安装的 Skill 一级结构与 YAML frontmatter。 */
function checkSkills() {
  if (IS_MOTHER_REPO) {
    const skillsRoot = path.join(ROOT, 'skills');
    if (!fs.existsSync(skillsRoot)) {
      failures.push({
        file: 'skills/',
        line: 1,
        reference: 'skills/',
        reason: '母版库缺少 skills/ 目录',
        fix: '请恢复 skills/ 目录及内置 Skill 定义文件',
      });
      return;
    }
    validateSkillsRoot(skillsRoot, { scanAll: true, requireNonEmpty: true });
    return;
  }

  const rootAgents = path.join(ROOT, 'AGENTS.md');
  const rootConfigs = new Map();
  const ensureRoot = (base, scanAll) => {
    const absRoot = path.join(ROOT, base);
    if (!fs.existsSync(absRoot) || !fs.statSync(absRoot).isDirectory()) return null;
    const key = path.normalize(absRoot).toLowerCase();
    if (!rootConfigs.has(key)) {
      rootConfigs.set(key, { absRoot, scanAll, referencedNames: new Set() });
    } else if (scanAll) {
      rootConfigs.get(key).scanAll = true;
    }
    return rootConfigs.get(key);
  };

  if (fs.existsSync(rootAgents)) {
    for (const ref of extractAgentsSkillRefs(fs.readFileSync(rootAgents, 'utf8'))) {
      const cfg = ensureRoot(ref.base, true);
      if (cfg) cfg.referencedNames.add(ref.name);
    }
  }

  for (const base of KNOWN_SKILL_BASES) {
    ensureRoot(base, base === DEFAULT_SKILL_BASE);
  }

  for (const cfg of rootConfigs.values()) {
    validateSkillsRoot(cfg.absRoot, {
      scanAll: cfg.scanAll,
      requireNonEmpty: false,
      referencedNames: cfg.referencedNames,
    });
  }
}

function validateSkillDir(skillDir) {
  const dirName = path.basename(skillDir);
  const skillFile = path.join(skillDir, 'SKILL.md');
  const relSkillFile = rel(skillFile);

  if (!fs.existsSync(skillFile)) {
    failures.push({
      file: rel(skillDir),
      line: 1,
      reference: `${rel(skillDir)}/SKILL.md`,
      reason: `Skill 目录 "${dirName}" 缺少 SKILL.md`,
      fix: `请在 ${rel(skillDir)}/ 下补充含 name 与 description frontmatter 的 SKILL.md`,
    });
    return;
  }

  skillCheckCount += 1;
  const content = fs.readFileSync(skillFile, 'utf8');
  const fm = parseFrontmatter(content);

  if (!fm) {
    failures.push({
      file: relSkillFile,
      line: 1,
      reference: 'frontmatter',
      reason: 'SKILL.md 缺少顶部 YAML frontmatter（--- ... ---）',
      fix: '请在文件顶部添加包含 name 和 description 字段的 YAML frontmatter',
    });
    return;
  }

  const nameVal = fm.data?.name?.value?.trim() ?? '';
  const descVal = fm.data?.description?.value?.trim() ?? '';

  if (!nameVal) {
    failures.push({
      file: relSkillFile,
      line: fm.data?.name?.line ?? 1,
      reference: 'name',
      reason: 'SKILL.md frontmatter 缺少非空 name 字段',
      fix: `请在 frontmatter 中设置 name: ${dirName}`,
    });
  } else if (nameVal !== dirName) {
    failures.push({
      file: relSkillFile,
      line: fm.data.name.line,
      reference: `name: ${nameVal}`,
      reason: `SKILL.md 的 name（"${nameVal}"）与所在目录名（"${dirName}"）不一致`,
      fix: `请将 frontmatter 中的 name 与目录名保持一致（"${dirName}"）`,
    });
  }

  if (!descVal) {
    failures.push({
      file: relSkillFile,
      line: fm.data?.description?.line ?? 1,
      reference: 'description',
      reason: 'SKILL.md frontmatter 缺少非空 description 字段',
      fix: '请在 frontmatter 中补充清晰的 description（说明用途与触发时机）',
    });
  }

  if (MANUAL_ONLY_SKILLS.has(dirName)) {
    const disableModelEntry = fm.data?.['disable-model-invocation'];
    const disableModelVal = disableModelEntry?.value?.trim().toLowerCase() ?? '';
    if (disableModelVal !== 'true') {
      failures.push({
        file: relSkillFile,
        line: disableModelEntry?.line ?? 1,
        reference: 'disable-model-invocation',
        reason: `手动触发技能 "${dirName}" 的 frontmatter 必须声明 disable-model-invocation: true`,
        fix: '请在顶部 YAML frontmatter 中添加 `disable-model-invocation: true`，防止模型自动调用',
      });
    }

    const disableSlashEntry = fm.data?.['disable-slash-command'];
    const disableSlashVal = disableSlashEntry?.value?.trim().toLowerCase() ?? '';
    if (disableSlashVal === 'true') {
      failures.push({
        file: relSkillFile,
        line: disableSlashEntry.line,
        reference: 'disable-slash-command: true',
        reason: `手动触发技能 "${dirName}" 严禁声明 disable-slash-command: true（会导致无法通过 /${dirName} 手动触发）`,
        fix: '请删除 frontmatter 中的 `disable-slash-command: true`',
      });
    }
  }
}

/** 收集受规范体系约束的 docs Markdown 文件（母版库扫全部 docs/，业务项目仅扫规范子目录，避免误伤原有业务文档）。 */
function collectGovernedDocs(docsDir) {
  if (IS_MOTHER_REPO) return collectMarkdown(docsDir);
  const files = [];
  for (const sub of GOVERNED_SUBDIRS) {
    files.push(...collectMarkdown(path.join(docsDir, sub)));
  }
  return files;
}

/** 仅收集规范体系相关 Markdown（母版库扫全量 docs/ 与 README.md；业务项目扫 AGENTS.md、docs/README.md 与规范子目录）。 */
function collectScopedMarkdown() {
  const files = [];
  const rootAgents = path.join(ROOT, 'AGENTS.md');
  if (fs.existsSync(rootAgents)) files.push(rootAgents);

  if (IS_MOTHER_REPO) {
    const rootReadme = path.join(ROOT, 'README.md');
    if (fs.existsSync(rootReadme)) files.push(rootReadme);
    files.push(...collectMarkdown(path.join(ROOT, 'docs')));
    return files;
  }

  const docsDir = path.join(ROOT, 'docs');
  const docsIndex = path.join(docsDir, 'README.md');
  if (fs.existsSync(docsIndex)) files.push(docsIndex);
  files.push(...collectGovernedDocs(docsDir));
  return files;
}

/** 校验核心结构是否存在（防止空目录或核心入口/目录被删除时假通过）。 */
function checkRequiredStructure() {
  const rootAgents = path.join(ROOT, 'AGENTS.md');
  const docsDir = path.join(ROOT, 'docs');
  const docsIndex = path.join(docsDir, 'README.md');

  if (!fs.existsSync(rootAgents)) {
    failures.push({
      file: 'AGENTS.md',
      line: 1,
      reference: 'AGENTS.md',
      reason: '项目根目录缺少规范总入口 AGENTS.md（导致全局硬规则与按场景文档路由失效）',
      fix: '请从 Git 恢复 AGENTS.md，或运行 `airules init` 重新接入',
    });
  }

  if (!fs.existsSync(docsDir)) {
    failures.push({
      file: `${DOCS_REL}/`,
      line: 1,
      reference: `${DOCS_REL}/`,
      reason: '项目根目录缺少规范文档目录 docs/（AGENTS.md 中的路由文档全部缺失）',
      fix: '请从 Git 恢复 docs/ 目录，或运行 `airules init` 重新接入',
    });
    return;
  }

  const docsFiles = collectMarkdown(docsDir);
  if (docsFiles.length === 0) {
    failures.push({
      file: `${DOCS_REL}/`,
      line: 1,
      reference: `${DOCS_REL}/`,
      reason: 'docs/ 目录下未发现任何 Markdown 规范文档',
      fix: '请确认当前目录是否为已接入 airules 的项目根，或运行 `airules update` 补齐缺失文档',
    });
  } else if (!fs.existsSync(docsIndex)) {
    failures.push({
      file: `${DOCS_REL}/README.md`,
      line: 1,
      reference: `${DOCS_REL}/README.md`,
      reason: 'docs/ 目录下缺少索引文件 docs/README.md，无法校验孤儿文档登记',
      fix: '请从 Git 恢复 docs/README.md（或运行 `airules update` 补回），并在其中登记 docs/ 下的全部文档',
    });
  }
}

/** 校验 AGENTS.md 与 docs/ 对母版库专属文件零耦合。 */
function checkZeroCoupling(markdownFiles) {
  for (const file of markdownFiles) {
    const r = rel(file);
    if (r !== 'AGENTS.md' && !r.startsWith(`${DOCS_REL}/`)) continue;
    const content = fs.readFileSync(file, 'utf8');
    for (const { label, regex } of MOTHER_ONLY_PATTERNS) {
      regex.lastIndex = 0;
      const match = regex.exec(content);
      if (match) {
        failures.push({
          file: r,
          line: lineAt(content, match.index),
          reference: match[0].trim(),
          reason: `AGENTS.md 与 docs/ 不得耦合母版库专属路径 "${label}"（避免复制到业务项目出现死链）`,
          fix: `请移除此处对 "${label}" 的引用（业务项目 Skill 路径应写 .agents/skills/...），母版库专属说明应只写在根目录 README.md`,
        });
      }
    }
  }
}

/** 校验受治理的 docs/ 子目录与文件名命名规范，以及所有规范文档均在 docs/README.md 登记。 */
function checkDocsGovernance() {
  const docsDir = path.join(ROOT, 'docs');
  const docsIndex = path.join(docsDir, 'README.md');
  if (!fs.existsSync(docsDir)) return;

  const docsFiles = collectGovernedDocs(docsDir);
  const indexedTargets = new Set();

  if (fs.existsSync(docsIndex)) {
    const indexContent = fs.readFileSync(docsIndex, 'utf8');
    for (const link of extractLocalLinks(docsIndex, indexContent)) {
      try {
        const decoded = decodeURIComponent(link.rawTarget).replaceAll('\\', '/');
        const resolved = decoded.startsWith('/')
          ? path.resolve(ROOT, `.${decoded}`)
          : path.resolve(docsDir, decoded);
        indexedTargets.add(path.normalize(resolved).toLowerCase());
      } catch {
        // 链接编码错误已由 checkMarkdown 记录
      }
    }
  }

  for (const file of docsFiles) {
    if (path.normalize(file).toLowerCase() === path.normalize(docsIndex).toLowerCase()) continue;
    indexedDocCount += 1;

    const r = rel(file);
    const insideDocs = toPosix(path.relative(docsDir, file));
    const segments = insideDocs.split('/');
    const fileName = segments.pop();

    for (const dirSegment of segments) {
      if (!KEBAB_DIR_RE.test(dirSegment)) {
        failures.push({
          file: r,
          line: 1,
          reference: dirSegment,
          reason: `${DOCS_REL}/ 子目录名 "${dirSegment}" 不符合 kebab-case 约定`,
          fix: '请将子目录重命名为小写字母、数字与连字符组合（如 design-rules、api-docs）并同步更新引用链接',
        });
      }
    }

    if (!ALLOWED_UPPER_FILES.has(fileName) && !KEBAB_FILE_RE.test(fileName) && !SEMVER_FILE_RE.test(fileName)) {
      failures.push({
        file: r,
        line: 1,
        reference: fileName,
        reason: `文件名 "${fileName}" 不符合 kebab-case 约定（允许例外：README.md、DESIGN.md、SemVer vX.Y.Z.md）`,
        fix: '请将文件重命名为 kebab-case（如 api-conventions.md）并同步更新 docs/README.md 登记链接',
      });
    }

    if (fs.existsSync(docsIndex) && !indexedTargets.has(path.normalize(file).toLowerCase())) {
      failures.push({
        file: r,
        line: 1,
        reference: r,
        reason: `孤儿文档：未在 ${DOCS_REL}/README.md 中登记链接`,
        fix: `请在 ${DOCS_REL}/README.md 的文档清单表中添加指向该文档的 Markdown 链接，或删除不再需要的文档`,
      });
    }
  }
}

/** 解析顶部 YAML frontmatter（支持简单 key: value 及多行块标量 > / >- / | / |-）。 */
function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return null;

  const data = {};
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const kv = rawLine.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let val = kv[2].trim();

    if (/^[>|][+-]?$/.test(val)) {
      const blockLines = [];
      let j = i + 1;
      while (j < lines.length && (/^\s+/.test(lines[j]) || lines[j].trim() === '')) {
        if (lines[j].trim() !== '') blockLines.push(lines[j].trim());
        j += 1;
      }
      data[key] = { value: blockLines.join(' ').trim(), line: i + 2 };
      i = j - 1;
      continue;
    }

    if (val.startsWith('"') || val.startsWith("'")) {
      const quote = val[0];
      const endQuote = val.indexOf(quote, 1);
      val = endQuote !== -1 ? val.slice(1, endQuote) : val.slice(1);
    } else {
      val = val.replace(/\s+#.*$/, '').trim();
    }
    data[key] = { value: val, line: i + 2 };
  }

  return { data, raw: match[1], endOffset: match[0].length };
}

/** 在 status: locked 文档中扫描残留的 <...> 模板占位符。 */
function checkLockedPlaceholders(file, content) {
  const r = rel(file);
  const stripped = content.replace(/<!--[\s\S]*?-->/g, (m) => blank(m));
  const lines = stripped.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    const pattern = /<([^<>\r\n]+)>/g;
    for (const match of line.matchAll(pattern)) {
      const inner = match[1].trim();
      const rawToken = match[0];
      if (!inner || inner === '...') continue;
      if (/^\s|\s$/.test(match[1])) continue;
      if (/^(https?:\/\/|mailto:)/i.test(inner)) continue;
      if (HTML_TAG_RE.test(inner)) continue;
      // 跳过纯数字或明显比较表达式（如 a < b > c 中的空格运算）
      if (/^\s*$/.test(inner)) continue;

      failures.push({
        file: r,
        line: idx + 1,
        reference: rawToken,
        reason: '文档已标记 status: locked，但仍残留未替换的模板占位符',
        fix: '请将 <...> 占位符替换为项目真实值；若尚未完成初始化，请先将顶部改回 status: template',
      });
    }
  }
}

/** 解析 #RGB / #RRGGBB / #RRGGBBAA / rgb() / rgba() 颜色。 */
function parseColor(raw) {
  const cleaned = raw.trim().replace(/^`+|`+$/g, '').replace(/^<|>$/g, '').trim();

  const hexMatch = cleaned.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3) {
      return {
        r: parseInt(h[0] + h[0], 16),
        g: parseInt(h[1] + h[1], 16),
        b: parseInt(h[2] + h[2], 16),
        a: 1,
        raw: cleaned,
      };
    }
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
      raw: cleaned,
    };
  }

  const rgbaMatch = cleaned.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d*\.?\d+%?))?\s*\)$/i,
  );
  if (rgbaMatch) {
    let alpha = 1;
    if (rgbaMatch[4] !== undefined) {
      alpha = rgbaMatch[4].endsWith('%') ? parseFloat(rgbaMatch[4]) / 100 : parseFloat(rgbaMatch[4]);
    }
    return {
      r: Number(rgbaMatch[1]),
      g: Number(rgbaMatch[2]),
      b: Number(rgbaMatch[3]),
      a: Math.max(0, Math.min(1, alpha)),
      raw: cleaned,
    };
  }

  return null;
}

function linearize(channel) {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(rgb) {
  return 0.2126 * linearize(rgb.r) + 0.7152 * linearize(rgb.g) + 0.0722 * linearize(rgb.b);
}

function compositeOver(fg, bg) {
  const a = fg.a;
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1,
  };
}

function contrastRatio(fg, bg) {
  const effectiveFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** 提取 DESIGN.md 表格中的颜色 Token（同时兼容双色模式 4 列与单色模式 3 列）。 */
function extractDesignColorTokens(content, declaredMode) {
  const lines = content.split(/\r?\n/);
  const modes = { light: {}, dark: {} };
  let activeColumns = null;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed.startsWith('|')) {
      activeColumns = null;
      continue;
    }

    const cells = trimmed
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());

    if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;

    if (cells[0].toLowerCase() === 'token') {
      activeColumns = [];
      for (let col = 1; col < cells.length; col += 1) {
        const header = cells[col].toLowerCase();
        if (header.includes('浅色') || header.includes('light')) {
          activeColumns.push({ index: col, mode: 'light' });
        } else if (header.includes('深色') || header.includes('dark')) {
          activeColumns.push({ index: col, mode: 'dark' });
        } else if (
          header.includes('色值') ||
          header.includes('取值') ||
          header.includes('value') ||
          header.includes('color')
        ) {
          const singleMode = declaredMode === 'dark' ? 'dark' : 'light';
          activeColumns.push({ index: col, mode: singleMode });
        }
      }
      continue;
    }

    if (!activeColumns || activeColumns.length === 0) continue;
    const tokenName = cells[0].replace(/^`+|`+$/g, '').trim();
    if (!tokenName.startsWith('--color-')) continue;

    for (const col of activeColumns) {
      if (col.index >= cells.length) continue;
      const parsed = parseColor(cells[col.index]);
      if (parsed) {
        modes[col.mode][tokenName] = { ...parsed, line: i + 1 };
      }
    }
  }

  return modes;
}

function checkDesignDoc(file, content, frontmatter) {
  const r = rel(file);
  const status = frontmatter?.data?.status?.value ?? 'unknown';
  if (status === 'disabled') return;
  const declaredMode = frontmatter?.data?.mode?.value ?? 'dual';
  const lines = content.split(/\r?\n/);

  // 1. 锁定后行数建议提醒
  if (status === 'locked' && lines.length > 250) {
    warnings.push({
      file: r,
      line: 1,
      reference: `${lines.length} 行`,
      reason: '已锁定的 DESIGN.md 超过 250 行，建议裁剪至 100–200 行以减少上下文开销',
    });
  }

  // 2. 中文字体回退链检查
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/--font-(sans|display)\s*:/.test(line) && /\bsans-serif\b/i.test(line)) {
      const beforeGeneric = line.slice(0, line.toLowerCase().lastIndexOf('sans-serif'));
      const hasCnFallback = CN_SANS_FALLBACKS.some((font) => beforeGeneric.includes(font));
      if (!hasCnFallback) {
        failures.push({
          file: r,
          line: i + 1,
          reference: line.trim(),
          reason: '无衬线字体栈缺少中文黑体回退（需在 sans-serif 前包含 "PingFang SC" 或 "Microsoft YaHei"）',
          fix: '在 sans-serif 前补充 "PingFang SC", "Microsoft YaHei"，避免 Windows 端意外回退宋体',
        });
      }
    }
    if (/--font-serif\s*:/.test(line) && /(?<!sans-)serif\b/i.test(line)) {
      const beforeGeneric = line.slice(0, line.toLowerCase().lastIndexOf('serif'));
      const hasCnSerif = CN_SERIF_FALLBACKS.some((font) => beforeGeneric.includes(font));
      if (!hasCnSerif) {
        failures.push({
          file: r,
          line: i + 1,
          reference: line.trim(),
          reason: '衬线字体栈缺少中文衬线回退（需在 serif 前包含 "Songti SC" 或 "Noto Serif SC"）',
          fix: '在 serif 前补充 "Songti SC", "Noto Serif SC"',
        });
      }
    }
  }

  // 3. WCAG AA 色彩对比度自动计算
  const palettes = extractDesignColorTokens(content, declaredMode);
  const surfaceKeys = ['--color-canvas', '--color-surface-1', '--color-surface-2', '--color-surface-elevated'];
  const textKeys = ['--color-ink-primary', '--color-ink-secondary', '--color-ink-muted'];
  const semanticKeys = ['--color-success', '--color-warning', '--color-danger', '--color-info'];

  for (const [modeName, tokens] of Object.entries(palettes)) {
    const label = modeName === 'light' ? '浅色模式' : '深色模式';
    const surfaces = surfaceKeys.filter((k) => tokens[k]);

    for (const textKey of textKeys) {
      if (!tokens[textKey]) continue;
      const failedSurfaces = [];
      for (const surfaceKey of surfaces) {
        contrastCheckCount += 1;
        const ratio = contrastRatio(tokens[textKey], tokens[surfaceKey]);
        if (ratio < 4.5) {
          failedSurfaces.push({ surfaceKey, raw: tokens[surfaceKey].raw, ratio });
        }
      }
      if (failedSurfaces.length === 1) {
        const only = failedSurfaces[0];
        failures.push({
          file: r,
          line: tokens[textKey].line,
          reference: `${label} ${textKey}(${tokens[textKey].raw}) / ${only.surfaceKey}(${only.raw})`,
          reason: `文字对比度 ${only.ratio.toFixed(2)}:1 低于 WCAG AA 4.5:1 底线`,
          fix: `请调整 ${label}下的 ${textKey} 或 ${only.surfaceKey} 明度差，使文字对比度达到 ≥ 4.5:1`,
        });
      } else if (failedSurfaces.length > 1) {
        const worst = failedSurfaces.reduce((min, cur) => (cur.ratio < min.ratio ? cur : min));
        const surfaceSummary = failedSurfaces.map((item) => `${item.surfaceKey}(${item.raw})`).join(', ');
        failures.push({
          file: r,
          line: tokens[textKey].line,
          reference: `${label} ${textKey}(${tokens[textKey].raw}) / ${failedSurfaces.length} 个背景层`,
          reason: `文字对比度低于 WCAG AA 4.5:1 底线（最低 ${worst.ratio.toFixed(2)}:1 @ ${worst.surfaceKey}；涉及：${surfaceSummary}）`,
          fix: `请提高 ${label}下 ${textKey} 与上述背景层的明度差，使对比度均达到 ≥ 4.5:1`,
        });
      }
    }

    if (tokens['--color-on-primary'] && tokens['--color-primary']) {
      contrastCheckCount += 1;
      const ratio = contrastRatio(tokens['--color-on-primary'], tokens['--color-primary']);
      if (ratio < 4.5) {
        failures.push({
          file: r,
          line: tokens['--color-on-primary'].line,
          reference: `${label} --color-on-primary(${tokens['--color-on-primary'].raw}) / --color-primary(${tokens['--color-primary'].raw})`,
          reason: `主按钮文字对比度 ${ratio.toFixed(2)}:1 低于 WCAG AA 4.5:1 底线`,
          fix: `请调整 ${label}下的 --color-on-primary 或 --color-primary，使主按钮文字对比度达到 ≥ 4.5:1`,
        });
      }
    }

    if (tokens['--color-border-strong']) {
      const failedSurfaces = [];
      for (const surfaceKey of surfaces) {
        contrastCheckCount += 1;
        const ratio = contrastRatio(tokens['--color-border-strong'], tokens[surfaceKey]);
        if (ratio < 3.0) {
          failedSurfaces.push({ surfaceKey, raw: tokens[surfaceKey].raw, ratio });
        }
      }
      if (failedSurfaces.length === 1) {
        const only = failedSurfaces[0];
        failures.push({
          file: r,
          line: tokens['--color-border-strong'].line,
          reference: `${label} --color-border-strong(${tokens['--color-border-strong'].raw}) / ${only.surfaceKey}(${only.raw})`,
          reason: `交互控件边框对比度 ${only.ratio.toFixed(2)}:1 低于 WCAG 非文本 3.0:1 底线`,
          fix: `请提高 ${label}下 --color-border-strong 与 ${only.surfaceKey} 的明度/不透明度差，使对比度达到 ≥ 3.0:1`,
        });
      } else if (failedSurfaces.length > 1) {
        const worst = failedSurfaces.reduce((min, cur) => (cur.ratio < min.ratio ? cur : min));
        const surfaceSummary = failedSurfaces.map((item) => `${item.surfaceKey}(${item.raw})`).join(', ');
        failures.push({
          file: r,
          line: tokens['--color-border-strong'].line,
          reference: `${label} --color-border-strong(${tokens['--color-border-strong'].raw}) / ${failedSurfaces.length} 个背景层`,
          reason: `交互控件边框对比度低于 WCAG 非文本 3.0:1 底线（最低 ${worst.ratio.toFixed(2)}:1 @ ${worst.surfaceKey}；涉及：${surfaceSummary}）`,
          fix: `请提高 ${label}下 --color-border-strong 的明度/不透明度，使其与上述背景层对比度均达到 ≥ 3.0:1`,
        });
      }
    }

    if (tokens['--color-surface-1']) {
      for (const semKey of semanticKeys) {
        if (!tokens[semKey]) continue;
        contrastCheckCount += 1;
        const ratio = contrastRatio(tokens[semKey], tokens['--color-surface-1']);
        if (ratio < 3.0) {
          failures.push({
            file: r,
            line: tokens[semKey].line,
            reference: `${label} ${semKey}(${tokens[semKey].raw}) / --color-surface-1(${tokens['--color-surface-1'].raw})`,
            reason: `语义色对比度 ${ratio.toFixed(2)}:1 低于 3.0:1 底线`,
            fix: `请调整 ${label}下的 ${semKey}，使其在 --color-surface-1 上的对比度至少达到 3.0:1（用于正文建议 ≥ 4.5:1）`,
          });
        } else if (ratio < 4.5) {
          warnings.push({
            file: r,
            line: tokens[semKey].line,
            reference: `${label} ${semKey}(${tokens[semKey].raw}) / --color-surface-1(${tokens['--color-surface-1'].raw})`,
            reason: `语义色对比度 ${ratio.toFixed(2)}:1 满足图标/大号文本(≥3:1)，但用于小号正文时低于 4.5:1`,
          });
        }
      }
    }
  }
}

/** 校验模板文档 frontmatter 状态与锁定完整性，以及下游仓库 AGENTS.md 初始化提醒。 */
function checkTemplatesAndOnboarding(markdownFiles) {
  for (const file of markdownFiles) {
    const r = rel(file);
    const content = fs.readFileSync(file, 'utf8');
    const frontmatter = parseFrontmatter(content);

    if (frontmatter?.data?.status) {
      const { value: status, line } = frontmatter.data.status;
      if (status !== 'template' && status !== 'locked' && status !== 'disabled') {
        failures.push({
          file: r,
          line,
          reference: `status: ${status}`,
          reason: 'frontmatter status 仅允许 template、locked 或 disabled',
          fix: '请将顶部 YAML frontmatter 中的 status 改为 template（未初始化）、locked（已确认锁定）或 disabled（显式关闭，如纯后端项目的 DESIGN.md）',
        });
      } else if (status === 'locked') {
        checkLockedPlaceholders(file, content);
      }
    }

    if (r === `${DOCS_REL}/design-rules/DESIGN.md`) {
      checkDesignDoc(file, content, frontmatter);
    }

    if (!IS_MOTHER_REPO && r === 'AGENTS.md' && content.includes('接入新项目时替换为')) {
      warnings.push({
        file: r,
        line: lineAt(content, content.indexOf('接入新项目时替换为')),
        reference: '<!-- 接入新项目时替换为 ... -->',
        reason: '建议将顶部模板注释替换为本项目的 1–2 句简介、技术栈与主要目录说明',
      });
    }
  }

  if (!IS_MOTHER_REPO && fs.existsSync(path.join(ROOT, 'AGENTS.airules.md'))) {
    warnings.push({
      file: 'AGENTS.airules.md',
      line: 1,
      reference: 'AGENTS.airules.md',
      reason: '检测到待合并的规范入口文件，请将其中的硬规则与路由表合并进现有 AGENTS.md 后删除此文件',
    });
  }
}

const allMarkdownFiles = collectScopedMarkdown();
checkRequiredStructure();
checkAgentsStructure();
checkSkills();
for (const file of allMarkdownFiles) checkMarkdown(file);
checkZeroCoupling(allMarkdownFiles);
checkDocsGovernance();
checkTemplatesAndOnboarding(allMarkdownFiles);

if (warnings.length > 0) {
  for (const warning of warnings) {
    console.warn(`WARN  ${warning.file}:${warning.line}`);
    console.warn(`      位置：${warning.reference}`);
    console.warn(`      说明：${warning.reason}`);
    if (warning.fix) console.warn(`      建议：${warning.fix}`);
  }
  console.warn('');
}

const summaryParts = [
  `Markdown 文档 ${markdownFileCount} 份`,
  `本地链接 ${markdownLinkCount} 个`,
  `${DOCS_REL} 登记文档 ${indexedDocCount} 份`,
  `WCAG 对比度组合 ${contrastCheckCount} 组`,
];
if (skillCheckCount > 0 || IS_MOTHER_REPO) summaryParts.push(`Skill 定义 ${skillCheckCount} 份`);
if (warnings.length > 0) summaryParts.push(`警告 ${warnings.length} 条`);

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`FAIL  ${failure.file}:${failure.line}`);
    console.error(`      位置：${failure.reference}`);
    console.error(`      原因：${failure.reason}`);
    if (failure.fix) console.error(`      建议：${failure.fix}`);
  }
  console.error(`\n文档校验失败：${summaryParts.join('，')}，发现 ${failures.length} 个错误。`);
  process.exitCode = 1;
} else {
  console.log(`文档校验通过：${summaryParts.join('，')}。`);
}
