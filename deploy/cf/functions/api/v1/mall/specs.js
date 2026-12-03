/** GET /api/v1/mall/specs?c3=<code> —— 分类节点下的筛选候选（9 维）。 */
import { loadCatalog, specOptions } from '../../../_lib/catalog.js';
import { error, json, queryParams, str } from '../../../_lib/http.js';

export async function onRequest(context) {
  const { env, request } = context;
  const query = queryParams(request);
  const c3 = str(query.c3);

  let catalog;
  try {
    catalog = await loadCatalog(env, request);
  } catch (err) {
    return error(503, 'CATALOG_UNAVAILABLE', err instanceof Error ? err.message : String(err));
  }

  if (!c3) {
    return json({ dims: [], lens: [], brands: [], stds: [], grds: [], mtls: [], ttts: [], trts: [] });
  }
  return json(specOptions(catalog, c3));
}
