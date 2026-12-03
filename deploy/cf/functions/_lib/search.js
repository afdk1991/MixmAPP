/**
 * 商品搜索口径（从 services/api/src/lib/search.ts 移植的纯函数，无框架/Node 依赖）。
 *
 * 与后端内存库 / PG 读路径共用同一套分词与归一规则，避免边缘只读层行为漂移：
 * - 多词 AND、顺序无关；项目号 12 位全码 / 6 位段码前缀；规格等价归一；全半角/大小写归一。
 * 改动本文件需同步回后端 search.ts，保持两侧口径一致。
 */

const FULLWIDTH_FROM = `${Array.from({ length: 94 }, (_, i) => String.fromCharCode(0xff01 + i)).join('')}\u3000`;
const FULLWIDTH_TO = `${Array.from({ length: 94 }, (_, i) => String.fromCharCode(0x21 + i)).join('')} `;

export function normalizeForSearch(input) {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0);
    if (code >= 0xff01 && code <= 0xff5e) out += String.fromCharCode(code - 0xfee0);
    else if (code === 0x3000) out += ' ';
    else out += ch;
  }
  return out.replace(/[×✕✖]/g, 'x').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function tokenizeKeyword(keyword) {
  const seen = new Set();
  const tokens = [];
  for (const part of normalizeForSearch(keyword).split(' ')) {
    if (!part || seen.has(part)) continue;
    seen.add(part);
    tokens.push(part);
  }
  return tokens;
}

export function canonicalSpec(input) {
  let s = normalizeForSearch(input).replace(/\s+/g, '').replace(/[×*]/g, 'x');
  s = s.replace(/^m/, '');
  s = s.replace(/([-x])1(?:\.0+)?([-x]|$)/g, '$1$2');
  s = s.replace(/[-*×]/g, 'x');
  return s.replace(/x{2,}/g, 'x');
}

function isSpecLike(token) {
  const normalized = normalizeForSearch(token).replace(/\s+/g, '');
  return /^m?\d+(?:\.\d+)?(?:[-x*×]\d+(?:\.\d+)?)+$/.test(normalized);
}

export function classifyToken(rawToken) {
  const token = normalizeForSearch(rawToken).replace(/\s+/g, '');
  if (/^\d{12}$/.test(token)) return { raw: token, kind: 'itemNo12', canonical: token };
  if (/^\d{6}$/.test(token)) return { raw: token, kind: 'itemNo6', canonical: token };
  if (/^\d{7,11}$/.test(token)) return { raw: token, kind: 'itemNoMiss', canonical: token };
  if (isSpecLike(token)) return { raw: token, kind: 'spec', canonical: canonicalSpec(token) };
  return { raw: token, kind: 'text', canonical: token };
}

export function buildSearchTokens(keyword) {
  if (!keyword) return [];
  return tokenizeKeyword(keyword).map(classifyToken);
}

/** 构造索引行（与后端 buildSearchIndexRow 同口径）。 */
export function buildSearchIndexRow(input) {
  const parts = [input.title, input.subtitle ?? '', input.brand ?? ''];
  for (const [key, value] of Object.entries(input.specs ?? {})) parts.push(key, value);
  const itemNos = [input.sourceId, input.sourceItemNo, input.sourceKey?.replace(/^sku:/, '')].filter(
    (v) => typeof v === 'string' && v.trim() !== '',
  );
  parts.push(...itemNos);
  const spec = input.specs?.['规格'];
  return {
    text: normalizeForSearch(parts.join(' ')),
    specKeys: spec ? [canonicalSpec(spec)] : [],
    itemNos,
  };
}

export function matchesSearchTokens(row, tokens) {
  return tokens.every((token) => {
    if (token.kind === 'itemNo12') return row.itemNos.some((no) => no === token.raw);
    if (token.kind === 'itemNo6') return row.itemNos.some((no) => no.startsWith(token.raw));
    if (token.kind === 'itemNoMiss') return false;
    if (token.kind === 'spec') {
      return row.specKeys.length ? row.specKeys.includes(token.canonical) : row.text.includes(token.raw);
    }
    return row.text.includes(token.raw);
  });
}
