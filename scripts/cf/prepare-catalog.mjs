#!/usr/bin/env node
/**
 * 目录快照预编译：release/prod-catalog/catalog.json → Cloudflare Pages 静态只读数据（分片）。
 *
 * 输出到 deploy/cf/_site/data/：
 *   - meta.json            分类计数/名称、规格候选、生成时间、商品总数
 *   - index.json           卡片级索引（id/code/标题/品牌/规格/编号/封面/价格），供边缘过滤与搜索
 *   - products/<code>.json 完整 DTO 分片（含 description/images 长文本），按详情/分类取片
 *
 * 口径与后端 services/api/src/modules/catalog-source.ts 对齐：稳定 id、询价/价格来源、
 * 图片路径映射、分类/规格聚合、搜索归一口径。改动转换规则需同步后端与 functions/_lib。
 *
 * 用法：
 *   node scripts/cf/prepare-catalog.mjs
 *   CATALOG_FILE=path/to/catalog.json node scripts/cf/prepare-catalog.mjs
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const inputFile = process.env.CATALOG_FILE
  ? resolve(root, process.env.CATALOG_FILE)
  : join(root, 'release', 'prod-catalog', 'catalog.json');
const outDir = join(root, 'deploy', 'cf', '_site', 'data');
const productsDir = join(outDir, 'products');

if (!existsSync(inputFile)) {
  console.error(`✗ 未找到目录快照：${inputFile}`);
  process.exit(1);
}

// ─── 搜索归一（与 services/api/src/lib/search.ts、functions/_lib/search.js 同源） ───

function normalizeForSearch(input) {
  let out = '';
  for (const ch of String(input ?? '')) {
    const code = ch.codePointAt(0);
    if (code >= 0xff01 && code <= 0xff5e) out += String.fromCharCode(code - 0xfee0);
    else if (code === 0x3000) out += ' ';
    else out += ch;
  }
  return out.replace(/[×✕✖]/g, 'x').toLowerCase().replace(/\s+/g, ' ').trim();
}

function canonicalSpec(input) {
  let s = normalizeForSearch(input).replace(/\s+/g, '').replace(/[×*]/g, 'x');
  s = s.replace(/^m/, '');
  s = s.replace(/([-x])1(?:\.0+)?([-x]|$)/g, '$1$2');
  s = s.replace(/[-*×]/g, 'x');
  return s.replace(/x{2,}/g, 'x');
}

/** 与后端 buildSearchIndexRow 同口径；编号/规格在索引片保留，供边缘匹配。 */
function buildSearchIndexRow({ title, subtitle, brand, specs, sourceId, sourceKey }) {
  const parts = [title, subtitle ?? '', brand ?? ''];
  for (const [key, value] of Object.entries(specs ?? {})) parts.push(key, value);
  const itemNos = [sourceId, sourceKey?.replace(/^sku:/, '')].filter(
    (v) => typeof v === 'string' && v.trim() !== '',
  );
  parts.push(...itemNos);
  const spec = specs?.['规格'];
  return {
    text: normalizeForSearch(parts.join(' ')),
    specKeys: spec ? [canonicalSpec(spec)] : [],
    itemNos,
  };
}

/** 稳定 id：与后端 stableCatalogId 一致，同一 sourceKey 永远得到同一 id。 */
function stableCatalogId(sourceKey) {
  return `p_${createHash('sha1').update(sourceKey).digest('hex').slice(0, 24)}`;
}

const raw = JSON.parse(readFileSync(inputFile, 'utf8'));
if (!raw || !Array.isArray(raw.products) || raw.products.length === 0) {
  console.error('✗ catalog.json 缺少 products 数组或为空');
  process.exit(1);
}

const categoryNames = new Map((raw.categories ?? []).map((c) => [c.code, c.name]));
const crawledAt = raw.meta?.crawledAt ?? new Date(0).toISOString();

const fullByCode = new Map(); // code → 完整 DTO[]
const indexItems = [];
const usedIds = new Set();
const byCodeCount = new Map();

for (const p of raw.products) {
  if (!p || typeof p !== 'object' || !p.sourceKey || !p.name || !p.categoryCode) continue;

  let id = stableCatalogId(p.sourceKey);
  while (usedIds.has(id)) id = `${id}x`;
  usedIds.add(id);

  const priceFen = typeof p.priceFen === 'number' ? p.priceFen : 0;
  const inquiry = p.priceSource === 'inquiry' || priceFen <= 0;
  const priceSource = inquiry ? 'inquiry' : p.priceSource === 'login' ? 'login' : 'anonymous';

  const images = [];
  let cover;
  for (const img of p.images ?? []) {
    if (!img?.staged) continue;
    const url = `/media/products/${img.staged.split('/').pop()}`;
    images.push(url);
    if (img.role === 'cover' && !cover) cover = url;
  }
  if (!cover && images.length) cover = images[0];

  const brand = p.brand ?? '';
  const categoryPath = p.categoryPath ?? [];
  const categoryName = categoryNames.get(p.categoryCode) ?? categoryPath[0] ?? p.categoryCode;
  const specs = p.specs ?? {};

  const dto = {
    id,
    title: p.name,
    subtitle: p.subtitle ?? '',
    priceFen: inquiry ? 0 : priceFen,
    originalPriceFen: 0,
    stock: 0,
    category: p.categoryCode,
    cover: cover ?? '#0f9d8f',
    images,
    tags: brand ? [brand] : [],
    description: p.description ?? '',
    createdAt: crawledAt,
    ...(brand ? { brand } : {}),
    ...(categoryPath.length ? { categoryPath } : {}),
    ...(categoryName ? { categoryName } : {}),
    ...(Object.keys(specs).length ? { specs } : {}),
    ...(p.unit ? { unit: p.unit } : {}),
    ...(p.packQty != null ? { packQty: p.packQty } : {}),
    ...(priceSource ? { priceSource } : {}),
    ...(p.priceCapturedAt ? { priceCapturedAt: p.priceCapturedAt } : {}),
    ...(p.sourceUrl ? { sourceUrl: p.sourceUrl } : {}),
    ...(p.sourceInvStatus ? { sourceInvStatus: p.sourceInvStatus } : {}),
    inStock: false,
  };

  const search = buildSearchIndexRow({
    title: p.name,
    subtitle: p.subtitle ?? '',
    brand,
    specs,
    sourceId: p.sourceId ?? null,
    sourceKey: p.sourceKey,
  });

  const bucket = fullByCode.get(p.categoryCode);
  if (bucket) bucket.push(dto);
  else fullByCode.set(p.categoryCode, [dto]);

  // 卡片索引：列表/搜索/分类导航用，不带 description 与完整 images 数组。
  indexItems.push({
    id,
    code: p.categoryCode,
    title: dto.title,
    subtitle: dto.subtitle,
    brand,
    cover: dto.cover,
    priceFen: dto.priceFen,
    priceSource,
    categoryName,
    specs,
    _search: search,
  });

  byCodeCount.set(p.categoryCode, (byCodeCount.get(p.categoryCode) ?? 0) + 1);
}

// 稳定排序：id 字典序，全量翻页不漂移。
indexItems.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
for (const list of fullByCode.values()) {
  list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const categories = [...byCodeCount.entries()]
  .map(([code, count]) => ({ code, name: categoryNames.get(code) ?? code, count }))
  .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

const distinct = (values) =>
  [...new Set(values.map((v) => v?.trim()).filter((v) => Boolean(v)))].sort();
const specOptions = {
  dims: distinct(indexItems.map((p) => p.specs?.['规格'])),
  lens: distinct(indexItems.map((p) => p.specs?.['规格'])),
  brands: distinct(indexItems.map((p) => p.brand ?? p.specs?.['品牌'])),
  stds: distinct(indexItems.map((p) => p.specs?.['标准'])),
  grds: distinct(indexItems.map((p) => p.specs?.['等级'])),
  mtls: distinct(indexItems.map((p) => p.specs?.['材质'])),
  ttts: distinct(indexItems.map((p) => p.specs?.['表面处理'])),
  trts: distinct(indexItems.map((p) => p.specs?.['牙别'])),
};

const meta = {
  generatedAt: new Date().toISOString(),
  source: raw.meta?.source ?? null,
  total: indexItems.length,
  categories,
  specOptions,
};

mkdirSync(productsDir, { recursive: true });
writeFileSync(join(outDir, 'meta.json'), JSON.stringify(meta), 'utf8');
writeFileSync(join(outDir, 'index.json'), JSON.stringify({ items: indexItems }), 'utf8');
for (const [code, list] of fullByCode) {
  writeFileSync(join(productsDir, `${code}.json`), JSON.stringify(list), 'utf8');
}

const mb = (buf) => (Buffer.byteLength(buf, 'utf8') / 1024 / 1024).toFixed(2);
let shardTotal = 0;
for (const list of fullByCode.values()) shardTotal += Buffer.byteLength(JSON.stringify(list), 'utf8');
console.info(`✓ 商品 ${indexItems.length} 条，分类 ${categories.length} 个，分片 ${fullByCode.size} 个`);
console.info(`  meta.json   ${mb(JSON.stringify(meta))} MB`);
console.info(`  index.json  ${mb(JSON.stringify({ items: indexItems }))} MB`);
console.info(`  products/   ${(shardTotal / 1024 / 1024).toFixed(2)} MB（分片合计）`);
console.info(`  输出目录：${outDir}`);
