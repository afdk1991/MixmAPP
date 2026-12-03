/** GET /api/v1/home/rcs?limit=<n> —— 首页推荐分类，默认 6、上限 12。 */
import { loadCatalog, recommendedCategories } from '../../../_lib/catalog.js';
import { error, json, queryParams } from '../../../_lib/http.js';

export async function onRequest(context) {
  const { env, request } = context;
  const query = queryParams(request);
  const raw = Number(query.limit);
  const limit = Number.isFinite(raw) && raw > 0 ? Math.min(12, Math.floor(raw)) : 6;

  let catalog;
  try {
    catalog = await loadCatalog(env, request);
  } catch (err) {
    return error(503, 'CATALOG_UNAVAILABLE', err instanceof Error ? err.message : String(err));
  }
  return json(recommendedCategories(catalog, limit));
}
