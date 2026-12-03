/**
 * GET /api/v1/mall/categories —— 分类聚合 / 分类树下钻。
 * 无参：一级类目聚合；?parent=root：一级树节点；?parent=<id>：下一层（快照仅一级，更深返回空）。
 */
import { loadCatalog, listCategories, listCategoryChildren } from '../../../_lib/catalog.js';
import { error, json, queryParams, str } from '../../../_lib/http.js';

export async function onRequest(context) {
  const { env, request } = context;
  const query = queryParams(request);
  const parent = str(query.parent);

  let catalog;
  try {
    catalog = await loadCatalog(env, request);
  } catch (err) {
    return error(503, 'CATALOG_UNAVAILABLE', err instanceof Error ? err.message : String(err));
  }

  if (!parent) return json(listCategories(catalog));
  return json(listCategoryChildren(catalog, parent === 'root' ? null : parent));
}
