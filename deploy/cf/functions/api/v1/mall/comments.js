/**
 * GET /api/v1/mall/comments —— 商品评论公开读。
 * 阶段 1 无用户生成内容库，返回空列表；POST 写评论不在只读层（未开放）。
 */
import { json } from '../../../_lib/http.js';

export async function onRequest() {
  return json([]);
}
