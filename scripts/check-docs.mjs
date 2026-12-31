#!/usr/bin/env node
/**
 * 文档规范与冷启动体检脚本。只读、零依赖，无网络请求。
 *
 * 用法：
 *   node scripts/check-docs.mjs
 *   node scripts/check-docs.mjs --root <目标仓库目录>
 *
 * 校验范围：
 *   1. Markdown 本地内联链接与图片是否存在，且大小写与磁盘一致
 *   2. 画廊内联脚本中引用的 docs/**\/*.md 路径（仅当根目录存在 DESIGN模板画廊.html 时检查）
 *   3. AGENTS.md 与 docs/**\/*.md 对母版库专属文件（DESIGN模板画廊.html）零耦合
 *   4. docs/ 子目录与文件名符合 kebab-case，且所有文档均已在 docs/README.md 登记（零孤儿文档）
 *   5. 含 status frontmatter 的模板文档状态合法；status: locked 时无残留 <...> 占位符
 *   6. DESIGN.md 的中文字体回退链、锁定行数提醒以及 WCAG AA 色彩对比度自动计算
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const GALLERY = 'DESIGN模板画廊.html';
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
const IS_MOTHER_REPO = fs.existsSync(path.join(ROOT, GALLERY));

const failures = [];
const warnings = [];
let markdownFileCount = 0;
let markdownLinkCount = 0;
let galleryPathCount = 0;
let indexedDocCount = 0;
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
      });
    }
  }
}

function checkGallery() {
  if (!IS_MOTHER_REPO) return;
  const file = path.join(ROOT, GALLERY);
  const html = fs.readFileSync(file, 'utf8');
  const scriptPattern = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  const pathPattern = /docs\/[^\s`'"<>()\\]+\.md/g;

  for (const script of html.matchAll(scriptPattern)) {
    const scriptStart = script.index + script[0].indexOf('>') + 1;
    for (const match of script[1].matchAll(pathPattern)) {
      galleryPathCount += 1;
      const absolutePath = path.resolve(ROOT, match[0]);
      const reason = validateTarget(absolutePath);
      if (reason) {
        failures.push({
          file: GALLERY,
          line: lineAt(html, scriptStart + match.index),
          reference: match[0],
          reason,
        });
      }
    }
  }
}

/** 校验 AGENTS.md 与 docs/ 对母版库专属文件零耦合。 */
function checkZeroCoupling(markdownFiles) {
  for (const file of markdownFiles) {
    const r = rel(file);
    if (r !== 'AGENTS.md' && !r.startsWith('docs/')) continue;
    const content = fs.readFileSync(file, 'utf8');
    const idx = content.indexOf(GALLERY);
    if (idx !== -1) {
      failures.push({
        file: r,
        line: lineAt(content, idx),
        reference: GALLERY,
        reason: 'AGENTS.md 与 docs/ 不得耦合母版库专属文件（避免复制到业务项目出现死链）',
      });
    }
  }
}

/** 校验 docs/ 下子目录与文件名 kebab-case，以及所有文档均在 docs/README.md 登记。 */
function checkDocsGovernance() {
  const docsDir = path.join(ROOT, 'docs');
  const docsIndex = path.join(docsDir, 'README.md');
  if (!fs.existsSync(docsDir)) return;

  const docsFiles = collectMarkdown(docsDir);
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
          reason: `docs/ 子目录名 "${dirSegment}" 不符合 kebab-case 约定`,
        });
      }
    }

    if (!ALLOWED_UPPER_FILES.has(fileName) && !KEBAB_FILE_RE.test(fileName)) {
      failures.push({
        file: r,
        line: 1,
        reference: fileName,
        reason: `文件名 "${fileName}" 不符合 kebab-case 约定（允许例外：README.md、DESIGN.md）`,
      });
    }

    if (fs.existsSync(docsIndex) && !indexedTargets.has(path.normalize(file).toLowerCase())) {
      failures.push({
        file: r,
        line: 1,
        reference: r,
        reason: '孤儿文档：未在 docs/README.md 中登记链接',
      });
    }
  }
}

/** 解析顶部 YAML frontmatter（仅处理简单 key: value 键值对）。 */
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
      for (const surfaceKey of surfaces) {
        contrastCheckCount += 1;
        const ratio = contrastRatio(tokens[textKey], tokens[surfaceKey]);
        if (ratio < 4.5) {
          failures.push({
            file: r,
            line: tokens[textKey].line,
            reference: `${label} ${textKey}(${tokens[textKey].raw}) / ${surfaceKey}(${tokens[surfaceKey].raw})`,
            reason: `文字对比度 ${ratio.toFixed(2)}:1 低于 WCAG AA 4.5:1 底线`,
          });
        }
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
        });
      }
    }

    if (tokens['--color-border-strong']) {
      for (const surfaceKey of surfaces) {
        contrastCheckCount += 1;
        const ratio = contrastRatio(tokens['--color-border-strong'], tokens[surfaceKey]);
        if (ratio < 3.0) {
          failures.push({
            file: r,
            line: tokens['--color-border-strong'].line,
            reference: `${label} --color-border-strong(${tokens['--color-border-strong'].raw}) / ${surfaceKey}(${tokens[surfaceKey].raw})`,
            reason: `交互控件边框对比度 ${ratio.toFixed(2)}:1 低于 WCAG 非文本 3.0:1 底线`,
          });
        }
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
      if (status !== 'template' && status !== 'locked') {
        failures.push({
          file: r,
          line,
          reference: `status: ${status}`,
          reason: 'frontmatter status 仅允许 template 或 locked',
        });
      } else if (status === 'locked') {
        checkLockedPlaceholders(file, content);
      }
    }

    if (r === 'docs/design-rules/DESIGN.md') {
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
}

const allMarkdownFiles = collectMarkdown(ROOT);
for (const file of allMarkdownFiles) checkMarkdown(file);
checkGallery();
checkZeroCoupling(allMarkdownFiles);
checkDocsGovernance();
checkTemplatesAndOnboarding(allMarkdownFiles);

if (warnings.length > 0) {
  for (const warning of warnings) {
    console.warn(`WARN  ${warning.file}:${warning.line}`);
    console.warn(`      ${warning.reference}：${warning.reason}`);
  }
  console.warn('');
}

const summaryParts = [
  `Markdown 文档 ${markdownFileCount} 份`,
  `本地链接 ${markdownLinkCount} 个`,
  `docs 登记文档 ${indexedDocCount} 份`,
  `WCAG 对比度组合 ${contrastCheckCount} 组`,
];
if (IS_MOTHER_REPO) summaryParts.push(`画廊文档路径 ${galleryPathCount} 个`);
if (warnings.length > 0) summaryParts.push(`警告 ${warnings.length} 条`);

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`FAIL  ${failure.file}:${failure.line}`);
    console.error(`      ${failure.reference}：${failure.reason}`);
  }
  console.error(`\n文档校验失败：${summaryParts.join('，')}，发现 ${failures.length} 个错误。`);
  process.exitCode = 1;
} else {
  console.log(`文档校验通过：${summaryParts.join('，')}。`);
}
