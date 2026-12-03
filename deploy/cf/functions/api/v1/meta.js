/**
 * GET /api/v1/meta —— 只读降级快照。
 * 阶段 1 无真实后端/第三方渠道：demoMode 保守置 true，第三方能力全 off，
 * 前端据此隐藏支付/短信/地图/推送/AI/OAuth 入口，不展示假可用状态。
 */
import { loadCatalog } from '../../_lib/catalog.js';

export async function onRequest(context) {
  const { env, request } = context;

  let productCount = 0;
  try {
    const catalog = await loadCatalog(env, request);
    productCount = catalog.meta.total;
  } catch {
    // meta 是首屏兜底：目录缺失不阻断，仅计数留 0。
  }

  const payload = {
    appName: 'MixmAPP',
    version: '0.0.2',
    env: 'production',
    ids: { strategies: ['snowflake', 'ulid', 'uuidV7'], current: 'ulid' },
    thirdParty: {
      ai: 'off',
      sms: 'off',
      map: 'off',
      push: 'off',
      wechatPay: 'off',
      alipay: 'off',
      storage: 'off',
    },
    mall: { demoMode: true },
    catalogSource: {
      mode: 'force',
      source: 'catalog',
      active: true,
      productCount,
      file: '/data/meta.json,index.json,products/*.json',
      reason: 'Cloudflare Pages 静态只读目录（阶段 1）',
    },
    serverTime: new Date().toISOString(),
  };
  return new Response(JSON.stringify({ data: payload }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60, s-maxage=300' },
  });
}
