/** GET /api/v1/home/ggs —— 首页广告位；阶段 1 无运营素材，返回空数组。 */
import { homeAds } from '../../../_lib/catalog.js';
import { json } from '../../../_lib/http.js';

export async function onRequest() {
  return json(homeAds());
}
