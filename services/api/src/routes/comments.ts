import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { commentCreateSchema, commentQuerySchema } from '@mixmapp/contracts';
import { parse } from '../lib/validate.js';

/**
 * 评论公开读的可选登录态判定：带了合法令牌就记录 viewerId 用于 `mine` 标记；
 * 未带令牌或令牌失效都按匿名处理，不阻断评论浏览（与商城商品读同一口径）。
 */
async function resolveViewerId(
  app: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<string | null> {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  try {
    await app.requireAuth(request, reply);
    return request.userId ?? null;
  } catch {
    return null;
  }
}

/** 商品评论路由：GET 公开读（只出 approved），POST 需登录。 */
export async function commentsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/mall/comments', async (request, reply) => {
    const query = parse(commentQuerySchema, request.query ?? {});
    const viewerId = await resolveViewerId(app, request, reply);
    return { data: await app.comments.list(query, viewerId) };
  });

  app.post('/mall/comments', { preHandler: app.requireAuth }, async (request, reply) => {
    const body = parse(commentCreateSchema, request.body);
    return reply
      .status(201)
      .send({ data: await app.comments.create(request.userId as string, body) });
  });
}
