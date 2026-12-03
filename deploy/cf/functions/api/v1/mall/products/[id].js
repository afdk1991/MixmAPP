/** GET /api/v1/mall/products/:id —— 商品详情（匿名可读）；未命中 404。 */
import { loadCatalog, getProduct } from '../../../../_lib/catalog.js';
import { error, json } from '../../../../_lib/http.js';

export async function onRequest(context) {
  const { env, request, params } = context;
  const id = String(params.id ?? '');

  let catalog;
  try {
    catalog = await loadCatalog(env, request);
  } catch (err) {
    return error(503, 'CATALOG_UNAVAILABLE', err instanceof Error ? err.message : String(err));
  }

  let product;
  try {
    product = await getProduct(env, request, catalog, id);
  } catch (err) {
    return error(503, 'CATALOG_UNAVAILABLE', err instanceof Error ? err.message : String(err));
  }
  if (!product) return error(404, 'PRODUCT_NOT_FOUND', '商品不存在或已下架');
  return json(product);
}
