import { IdFactory } from '@mixmapp/ids';
import type {
  CommentCreateInput,
  CommentDto,
  CommentListDto,
  CommentQueryInput,
} from '@mixmapp/contracts';
import type { Config } from '../config.js';
import type { CommentRecord, Store } from '../db/types.js';
import { AppError } from '../lib/errors.js';
import { stripHtml } from '../lib/sanitize.js';

/** 单用户分钟级发表上限：超出即 429，避免刷评 / 灌水占用评论区。 */
const COMMENT_RATE_LIMIT = 5;
const COMMENT_WINDOW_MS = 60_000;

/**
 * 商品评论服务（0025）。
 * 公开读只返回 approved；写入需登录。MVP 写入即 approved，
 * pending 状态在契约与表里保留，供后续后台审核链路使用。
 */
export class CommentsService {
  private readonly ids: IdFactory;
  /**
   * 按 userId 的分钟桶（内存态，多实例不共享；与全局 IP 桶同属进程内限流，
   * 对应遗留 O6 的多实例计数取舍）。
   */
  private readonly buckets = new Map<string, { windowStart: number; count: number }>();

  constructor(
    private readonly config: Config,
    private readonly store: Store,
  ) {
    this.ids = new IdFactory({ workerId: config.ids.workerId });
  }

  /** 同用户分钟级限流：窗口内超过上限抛 RATE_LIMITED；窗口过期自动清零。 */
  private assertWithinRateLimit(userId: string): void {
    const now = Date.now();
    const entry = this.buckets.get(userId);
    if (!entry || now - entry.windowStart >= COMMENT_WINDOW_MS) {
      this.buckets.set(userId, { windowStart: now, count: 1 });
      return;
    }
    entry.count += 1;
    if (entry.count > COMMENT_RATE_LIMIT) {
      throw new AppError('RATE_LIMITED', '评论发布过于频繁，请一分钟后再试');
    }
  }

  private toDto(record: CommentRecord, viewerId: string | null): CommentDto {
    return {
      id: record.id,
      targetType: record.targetType,
      targetId: record.targetId,
      authorId: record.authorId,
      nickname: record.nickname,
      body: record.body,
      status: record.status,
      createdAt: record.createdAt.toISOString(),
      mine: viewerId != null && record.authorId === viewerId,
    };
  }

  /** 公开读：approved 列表 + 命中总数，按 created_at desc 分页。 */
  async list(query: CommentQueryInput, viewerId: string | null): Promise<CommentListDto> {
    const offset = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.store.mall.comments.listApproved({
        targetType: query.target,
        targetId: query.targetId,
        limit: query.limit,
        offset,
      }),
      this.store.mall.comments.countApproved(query.target, query.targetId),
    ]);
    return {
      items: items.map((record) => this.toDto(record, viewerId)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /** 发表评论：剥离 HTML 后落库；MVP 默认 approved。 */
  async create(userId: string, input: CommentCreateInput): Promise<CommentDto> {
    this.assertWithinRateLimit(userId);
    const body = stripHtml(input.body);
    if (body.length < 2) throw AppError.validation('评论内容不能为空');
    if (body.length > 500) throw AppError.validation('评论最多 500 字符');

    const author = await this.store.users.findById(userId);
    // 昵称与正文同一口径：入库前剥离标签片段，避免评论区昵称成为存储型 XSS 入口。
    const nickname = stripHtml(input.nickname ?? author?.nickname ?? '').slice(0, 24) || '匿名用户';

    const record: CommentRecord = {
      id: this.ids.next().id,
      targetType: input.targetType,
      targetId: input.targetId,
      authorId: userId,
      nickname,
      body,
      status: 'approved',
      createdAt: new Date(),
    };
    const inserted = await this.store.mall.comments.insert(record);
    return this.toDto(inserted, userId);
  }
}
