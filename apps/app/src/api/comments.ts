import type { CommentDto, CommentListDto, CommentTargetType, CommentStatus } from '@mixmapp/contracts';
import { COMMENT_PAGE_SIZE_OPTIONS } from '@mixmapp/contracts';
import { apiRequest } from './client';

/**
 * 商品评论数据层（规范 §3 评论链路契约）。
 *
 * - 公开读：GET /mall/comments?target=product&targetId=&page=&limit=，不需要登录态；
 * - 写：POST /mall/comments，requireAuth，由 client 自动携带 accessToken；
 * - 错误归一沿用 client 的 ApiError（401 刷新 / 网络 / 超时 / 业务 code 全部上抛），
 *   页面只负责按空态 / 错误态兜底，这里不塞 mock 评论。
 *
 * 类型与白名单直接复用 `@mixmapp/contracts` 评论段，避免前后端形状漂移。
 */

export type { CommentDto, CommentListDto, CommentTargetType, CommentStatus };

/** 评论分页返回：items + 总数 + 回显分页口径（契约 CommentListDto 别名）。 */
export type CommentListResult = CommentListDto;

/** 每页条数白名单：与后端 zod 校验一致（10/20/50），非法值 422。 */
export const COMMENT_LIMIT_OPTIONS = COMMENT_PAGE_SIZE_OPTIONS;

/** 默认每页条数：详情页首屏取 10。 */
export const COMMENT_DEFAULT_LIMIT: (typeof COMMENT_LIMIT_OPTIONS)[number] = 10;

/** 校验每页条数：不在白名单内回落默认值，避免前端把非法 limit 打给服务端。 */
function normalizeLimit(limit: number): number {
  return (COMMENT_LIMIT_OPTIONS as readonly number[]).includes(limit) ? limit : COMMENT_DEFAULT_LIMIT;
}

/**
 * 拉取某商品的已通过评论（只返回 approved，按 created_at desc）。
 * 公开读；后端未就绪 / 接口失败时由调用方走错误归一与空态，不补假数据。
 */
export function listComments(targetId: string, page = 1, limit: number = COMMENT_DEFAULT_LIMIT): Promise<CommentListResult> {
  const safePage = Math.max(1, Math.floor(page) || 1);
  const safeLimit = normalizeLimit(limit);
  const qs = `target=product&targetId=${encodeURIComponent(targetId)}&page=${safePage}&limit=${safeLimit}`;
  return apiRequest<CommentListResult>(`/mall/comments?${qs}`, { auth: false });
}

/** 发表评论入参：nickname 可选，省略时服务端取账号昵称。 */
export type PostCommentInput = {
  body: string;
  nickname?: string;
};

/**
 * 发表评论（需登录）。服务端存储前会剥离标签片段；前端按纯文本渲染，不解析 HTML。
 * 返回服务端落库后的完整 CommentDto（含 mine=true），调用方据此置顶插入列表。
 */
export function postComment(targetId: string, input: PostCommentInput): Promise<CommentDto> {
  return apiRequest<CommentDto>('/mall/comments', {
    method: 'POST',
    data: {
      targetType: 'product' as const,
      targetId,
      body: input.body,
      ...(input.nickname ? { nickname: input.nickname } : {}),
    },
  });
}

/* ------------------------------ 时间展示 ------------------------------ */

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** ISO → `YYYY-MM-DD HH:mm`；无法解析返回空串。 */
export function formatCommentTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** ISO → 相对时间（刚刚 / N 分钟前 / N 小时前 / N 天前）；超过 7 天回落绝对日期。 */
export function commentRelativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Date.now() - then;
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} 天前`;
  return formatCommentTime(iso);
}
