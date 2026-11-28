import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { makeApp } from './helpers.js';

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const TARGET = 'mix-product-1';

async function register(instance: FastifyInstance, phone: string): Promise<string> {
  const codeRes = await instance.inject({
    method: 'POST',
    url: '/api/v1/auth/sms/code',
    payload: { phone, purpose: 'register' },
  });
  expect(codeRes.statusCode).toBe(200);
  const code = codeRes.json().data.devCode as string;
  const res = await instance.inject({
    method: 'POST',
    url: '/api/v1/auth/register/phone',
    payload: { phone, code, nickname: '评论用户' },
  });
  expect(res.statusCode).toBe(201);
  return res.json().data.tokens.accessToken as string;
}

function auth(token: string) {
  return { authorization: `Bearer ${token}` };
}

describe('商品评论链路（0025）', () => {
  it('公开读只返回 approved，pending 不外露', async () => {
    const ctx = await makeApp();
    app = ctx.app;
    const token = await register(app, '13800000001');

    const post = await app.inject({
      method: 'POST',
      url: '/api/v1/mall/comments',
      headers: auth(token),
      payload: { targetType: 'product', targetId: TARGET, body: '商品质量不错' },
    });
    expect(post.statusCode).toBe(201);

    // 直接往记忆库塞一条 pending：公开读不应出现
    await ctx.store.mall.comments.insert({
      id: 'cm-pending-1',
      targetType: 'product',
      targetId: TARGET,
      authorId: null,
      nickname: '待审核用户',
      body: '待审核评论内容',
      status: 'pending',
      createdAt: new Date(),
    });

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/mall/comments?target=product&targetId=${TARGET}`,
    });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    expect(data.total).toBe(1);
    expect(data.items).toHaveLength(1);
    expect(data.items[0].status).toBe('approved');
    expect(data.items[0].body).toBe('商品质量不错');
  });

  it('未登录发表评论 401', async () => {
    const ctx = await makeApp();
    app = ctx.app;
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/mall/comments',
      payload: { targetType: 'product', targetId: TARGET, body: '未登录评论内容' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
  });

  it('非法入参 422：targetId 为空 / body 过短 / body 超长 / targetType 越界 / limit 越档', async () => {
    const ctx = await makeApp();
    app = ctx.app;
    const token = await register(app, '13800000002');

    const badBodies = [
      { targetType: 'product', targetId: '', body: '正常评论内容' },
      { targetType: 'product', targetId: TARGET, body: '短' },
      { targetType: 'product', targetId: TARGET, body: 'x'.repeat(501) },
      { targetType: 'service', targetId: TARGET, body: '正常评论内容' },
    ];
    for (const payload of badBodies) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/mall/comments',
        headers: auth(token),
        payload,
      });
      expect(res.statusCode, JSON.stringify(payload)).toBe(422);
    }

    const badLimit = await app.inject({
      method: 'GET',
      url: `/api/v1/mall/comments?target=product&targetId=${TARGET}&limit=30`,
    });
    expect(badLimit.statusCode).toBe(422);
  });

  it('写入后本人 mine=true，他人与匿名视角 mine=false', async () => {
    const ctx = await makeApp();
    app = ctx.app;
    const alice = await register(app, '13800000003');
    const bob = await register(app, '13800000004');

    const post = await app.inject({
      method: 'POST',
      url: '/api/v1/mall/comments',
      headers: auth(alice),
      payload: { targetType: 'product', targetId: TARGET, body: '爱丽丝的评论内容' },
    });
    expect(post.statusCode).toBe(201);
    expect(post.json().data.mine).toBe(true);
    expect(post.json().data.authorId).toBeTruthy();

    const byBob = await app.inject({
      method: 'GET',
      url: `/api/v1/mall/comments?target=product&targetId=${TARGET}`,
      headers: auth(bob),
    });
    expect(byBob.json().data.items[0].mine).toBe(false);

    const anon = await app.inject({
      method: 'GET',
      url: `/api/v1/mall/comments?target=product&targetId=${TARGET}`,
    });
    expect(anon.json().data.items[0].mine).toBe(false);
  });

  it('分页与总数：12 条 approved，limit=10 分两页；不同 targetId 互不串扰', async () => {
    const ctx = await makeApp();
    app = ctx.app;
    // 三个账号分摊 12 条，避免评论 per-user 分钟桶干扰分页口径；每个账号 4 条，低于单用户上限。
    const tokens = [
      await register(app, '13800000005'),
      await register(app, '13800000006'),
      await register(app, '13800000007'),
    ];

    for (let i = 1; i <= 12; i += 1) {
      const token = tokens[(i - 1) % tokens.length]!;
      await app.inject({
        method: 'POST',
        url: '/api/v1/mall/comments',
        headers: auth(token),
        payload: { targetType: 'product', targetId: TARGET, body: `分页评论第 ${i} 条内容` },
      });
    }

    const page1 = await app.inject({
      method: 'GET',
      url: `/api/v1/mall/comments?target=product&targetId=${TARGET}&page=1&limit=10`,
    });
    expect(page1.statusCode).toBe(200);
    expect(page1.json().data.total).toBe(12);
    expect(page1.json().data.items).toHaveLength(10);

    const page2 = await app.inject({
      method: 'GET',
      url: `/api/v1/mall/comments?target=product&targetId=${TARGET}&page=2&limit=10`,
    });
    expect(page2.json().data.items).toHaveLength(2);

    const other = await app.inject({
      method: 'GET',
      url: '/api/v1/mall/comments?target=product&targetId=other-product',
    });
    expect(other.json().data.total).toBe(0);
  });

  it('入库前剥离 HTML 标签，不保存任何标记', async () => {
    const ctx = await makeApp();
    app = ctx.app;
    const token = await register(app, '13800000006');

    const post = await app.inject({
      method: 'POST',
      url: '/api/v1/mall/comments',
      headers: auth(token),
      payload: {
        targetType: 'product',
        targetId: TARGET,
        body: '<script>alert(1)</script>螺丝很结实<b>加粗</b>',
      },
    });
    expect(post.statusCode).toBe(201);
    const body = post.json().data.body as string;
    expect(body).not.toMatch(/<\/?script/i);
    expect(body).not.toMatch(/</);
    expect(body).toContain('螺丝很结实');
    expect(body).toContain('加粗');
  });
});
