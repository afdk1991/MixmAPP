/** GET /api/v1/healthz —— 存活探针：静态只读层恒为 ok。 */
export async function onRequest() {
  return new Response(JSON.stringify({ status: 'ok' }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
