/** 边缘只读层共享响应与查询解析工具。 */

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=60, s-maxage=300',
};

export function json(data, status = 200) {
  return new Response(JSON.stringify({ data }), { status, headers: JSON_HEADERS });
}

export function error(status, code, message) {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: JSON_HEADERS,
  });
}

/** 解析 URL 查询参数为普通对象；空串值保留为空字符串。 */
export function queryParams(request) {
  const out = {};
  const url = new URL(request.url);
  for (const [key, value] of url.searchParams) out[key] = value;
  return out;
}

/** 数字分页兜底：page≥1，pageSize 限 20/50/100，默认 20（与 productQuerySchema 同口径）。 */
export function parsePagination(query) {
  const allowed = [20, 50, 100];
  let page = Number.parseInt(query.page, 10);
  if (!Number.isFinite(page) || page < 1) page = 1;
  let pageSize = Number.parseInt(query.pageSize ?? query.limit, 10);
  if (!allowed.includes(pageSize)) pageSize = 20;
  return { page, pageSize };
}

/** 规格筛选白名单取值透传；空串视为缺省。 */
export function str(v) {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}
