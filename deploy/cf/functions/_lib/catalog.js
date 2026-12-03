/**
 * Cloudflare Pages 边缘只读目录层（分片数据）。
 *
 * 数据由 scripts/cf/prepare-catalog.mjs 预编译：
 *   - /data/meta.json          分类聚合、规格候选、总数
 *   - /data/index.json         卡片级索引（含搜索索引行），供列表过滤/搜索/分页
 *   - /data/products/<code>.json 完整 DTO 分片，供详情取全字段
 *
 * 对外口径与后端 CatalogSource 一致；阶段 1 只承接公开读，写链路不在本层。
 */
import { buildSearchTokens, matchesSearchTokens } from './search.js';

/** 与后端 HZN_DISPLAY_EXCLUDED_CODES 同口径：商品保留可搜可看，仅排除出分类/首页展示。 */
const DISPLAY_EXCLUDED_CODES = new Set(['hznzcn-apparel']);

let cached = null;
const shardCache = new Map();

function nodeCodeOf(nodeId) {
  if (!nodeId) return null;
  const i = nodeId.indexOf(':');
  return i >= 0 ? nodeId.slice(i + 1) : nodeId;
}

function splitMulti(raw) {
  if (!raw) return [];
  return [...new Set(raw.split(',').map((v) => v.trim()).filter(Boolean))];
}

async function readJson(env, request, path) {
  const origin = new URL(request.url).origin;
  const res = await env.ASSETS.fetch(new URL(path, origin));
  if (!res.ok) throw new Error(`静态数据缺失：${path} (${res.status})`);
  return res.json();
}

/** 加载并缓存 meta + 卡片索引；隔离实例生命周期内复用。 */
export async function loadCatalog(env, request) {
  if (cached) return cached;
  const [meta, index] = await Promise.all([
    readJson(env, request, '/data/meta.json'),
    readJson(env, request, '/data/index.json'),
  ]);
  const byId = new Map(index.items.map((p) => [p.id, p]));
  cached = { meta, items: index.items, byId };
  return cached;
}

async function loadShard(env, request, code) {
  if (shardCache.has(code)) return shardCache.get(code);
  const list = await readJson(env, request, `/data/products/${code}.json`);
  const byId = new Map(list.map((p) => [p.id, p]));
  shardCache.set(code, byId);
  return byId;
}

function specText(p, key) {
  return p.specs?.[key]?.trim() ?? '';
}

/** 与后端 matchProducts 同构过滤（基于卡片索引）。 */
function matchCards(catalog, query) {
  const catCode = nodeCodeOf(query.cat);
  const ctgCodes = splitMulti(query.ctgs).map(nodeCodeOf).filter(Boolean);
  const trts = splitMulti(query.trts);
  const tokens = buildSearchTokens(query.keyword);

  return catalog.items.filter((p) => {
    if (query.category && p.code !== query.category) return false;
    if (catCode && p.code !== catCode) return false;
    if (ctgCodes.length && !ctgCodes.includes(p.code)) return false;
    const specs = p.specs ?? {};
    const dimText = String(specs['规格'] ?? '');
    if (query.dims && !dimText.includes(query.dims)) return false;
    if (query.lens && !dimText.includes(query.lens)) return false;
    const brand = (p.brand ?? String(specs['品牌'] ?? '')).trim();
    if (query.brand && brand !== query.brand) return false;
    if (query.std && specText(p, '标准') !== query.std) return false;
    if (query.grd && specText(p, '等级') !== query.grd) return false;
    if (query.mtl && specText(p, '材质') !== query.mtl) return false;
    if (query.ttt && specText(p, '表面处理') !== query.ttt) return false;
    if (trts.length && !trts.includes(specText(p, '牙别'))) return false;
    if (tokens.length) {
      if (!p._search || !matchesSearchTokens(p._search, tokens)) return false;
    }
    return true;
  });
}

function priceOf(p) {
  return p.priceLi ?? p.priceFen ?? 0;
}

function sortCards(rows, sort) {
  if (sort === 'priceAsc') return [...rows].sort((a, b) => priceOf(a) - priceOf(b) || a.id.localeCompare(b.id));
  if (sort === 'priceDesc') return [...rows].sort((a, b) => priceOf(b) - priceOf(a) || a.id.localeCompare(b.id));
  return rows;
}

/** 列表 + 总数：同一次过滤口径，先算 matched 再切片；返回卡片字段。 */
export function queryProducts(catalog, query) {
  const matched = sortCards(matchCards(catalog, query), query.sort);
  const total = matched.length;
  const offset = (query.page - 1) * query.pageSize;
  const rows = matched.slice(offset, offset + query.pageSize).map(stripSearchIndex);
  return { rows, total, page: query.page, pageSize: query.pageSize, hasMore: offset + query.pageSize < total };
}

/** 详情：先在卡片索引定位分类，再取分片完整 DTO；未命中返回 undefined。 */
export async function getProduct(env, request, catalog, id) {
  const card = catalog.byId.get(id);
  if (!card) return undefined;
  const shard = await loadShard(env, request, card.code);
  return shard.get(id);
}

/** 一级类目聚合（剔除展示口径排除类目）。 */
export function listCategories(catalog) {
  return catalog.meta.categories
    .filter((c) => !DISPLAY_EXCLUDED_CODES.has(c.code))
    .map((c) => ({ ...c }));
}

/** 分类树下一层：快照只有一级，parent 非空返回空数组（与后端口径一致）。 */
export function listCategoryChildren(catalog, parent) {
  if (parent) return [];
  return listCategories(catalog).map((c) => ({ id: `c1:${c.code}`, code: c.code, name: c.name, level: 1, count: c.count }));
}

/** 分类节点下筛选候选；nodeId 省略全量聚合（取 meta 预聚合结果）。 */
export function specOptions(catalog, nodeId) {
  const code = nodeCodeOf(nodeId);
  if (!code) return catalog.meta.specOptions;
  // 分片级候选：从该分类卡片索引现算。
  const scope = catalog.items.filter((p) => p.code === code);
  const distinct = (values) =>
    [...new Set(values.map((v) => v?.trim()).filter((v) => Boolean(v)))].sort();
  return {
    dims: distinct(scope.map((p) => p.specs?.['规格'])),
    lens: distinct(scope.map((p) => p.specs?.['规格'])),
    brands: distinct(scope.map((p) => p.brand ?? p.specs?.['品牌'])),
    stds: distinct(scope.map((p) => p.specs?.['标准'])),
    grds: distinct(scope.map((p) => p.specs?.['等级'])),
    mtls: distinct(scope.map((p) => p.specs?.['材质'])),
    ttts: distinct(scope.map((p) => p.specs?.['表面处理'])),
    trts: distinct(scope.map((p) => p.specs?.['牙别'])),
  };
}

/** 首页推荐分类：商品数最多的前 limit 个一级类目。 */
export function recommendedCategories(catalog, limit) {
  const coverByCode = {
    featured: '#0f9d8f',
    life: '#334155',
    digital: '#0b1220',
    wear: '#1f2937',
    home: '#0e7490',
    beauty: '#a21caf',
    food: '#92400e',
    sports: '#16a34a',
  };
  return listCategories(catalog)
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
    .slice(0, limit)
    .map((c) => ({ code: c.code, name: c.name, count: c.count, cover: coverByCode[c.code] ?? '#0f9d8f' }));
}

/** 广告位：阶段 1 无运营素材，返回空数组，前端按纯色块兜底。 */
export function homeAds() {
  return [];
}

/** 下发时剔除内部搜索索引行。 */
function stripSearchIndex(p) {
  const { _search, ...rest } = p;
  return rest;
}
