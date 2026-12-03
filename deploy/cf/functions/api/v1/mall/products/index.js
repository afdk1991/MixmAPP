/**
 * GET /api/v1/mall/products —— 公开商品列表（匿名可读）。
 * 查询口径与后端 productQuerySchema 对齐：category/cat/ctgs/dims/lens/brand/std/grd/mtl/ttt/trts/keyword/sort/page/pageSize。
 */
import { loadCatalog, queryProducts } from '../../../../_lib/catalog.js';
import { error, json, parsePagination, queryParams, str } from '../../../../_lib/http.js';

const SORTS = ['createdDesc', 'priceAsc', 'priceDesc'];

export async function onRequest(context) {
  const { env, request } = context;
  const query = queryParams(request);
  const { page, pageSize } = parsePagination(query);
  const sort = SORTS.includes(query.sort) ? query.sort : 'createdDesc';

  let catalog;
  try {
    catalog = await loadCatalog(env, request);
  } catch (err) {
    return error(503, 'CATALOG_UNAVAILABLE', err instanceof Error ? err.message : String(err));
  }

  const result = queryProducts(catalog, {
    category: str(query.category),
    cat: str(query.cat),
    ctgs: str(query.ctgs),
    dims: str(query.dims),
    lens: str(query.lens),
    brand: str(query.brand),
    std: str(query.std),
    grd: str(query.grd),
    mtl: str(query.mtl),
    ttt: str(query.ttt),
    trts: str(query.trts),
    keyword: str(query.keyword),
    sort,
    page,
    pageSize,
  });

  return json(result.rows);
}
