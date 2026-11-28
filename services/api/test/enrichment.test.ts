import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { ProductEnrichment, ProductRecord } from '../src/db/types.js';
import { makeApp } from './helpers.js';

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

function product(overrides: Partial<ProductRecord> & Pick<ProductRecord, 'id' | 'title'>): ProductRecord {
  return {
    subtitle: '',
    priceFen: 1000,
    originalPriceFen: 0,
    stock: 10,
    category: 'eg-screw',
    cover: '#0f9d8f',
    images: [],
    tags: [],
    description: '测试商品',
    sortNo: 1,
    createdAt: new Date('2026-11-12T00:00:00.000Z'),
    ...overrides,
  };
}

const enrichment: ProductEnrichment = {
  templateVersion: 'v1',
  overview: '外六角螺栓 M8×30，材质 ML40Cr，等级 12.9 级，全牙，发黑处理',
  useCase: '螺纹连接件，常用于机械设备、仪器仪表、家具与钢结构等场合的装配紧固；具体适配规格以实物为准。',
  standardNote: '12.9 为紧固件性能等级标识：整数部分约对应抗拉强度（×100 MPa），小数点后部分对应屈强比×10。',
  packagingNote: '包装换算：1箱=16盒,1盒=2000支。标价按源站千支面价折算，实际成交价格、起订量与交期以对接确认为准。内部选品底稿，非对外报价；规格与价格以实物及对接确认为准。',
  provenance: {
    site: 'eg.egluosi.com',
    sourceUrl: 'https://eg.egluosi.com/detail/190601015000.html',
    capturedAt: '2026-11-20T08:00:00.000Z',
    disclaimer: '内部选品底稿，非对外报价；规格与价格以实物及对接确认为准。',
  },
  enrichedAt: '2026-11-25T09:00:00.000Z',
};

describe('商品详情富化（enrichment，0024）', () => {
  it('带 enrichment 的商品，GET 详情回显各字段', async () => {
    const ctx = await makeApp();
    app = ctx.app;
    await ctx.store.mall.products.insert(
      product({ id: 'mix-enrich-1', title: '外六角螺栓 M8×30', enrichment }),
    );

    const res = await app.inject({ method: 'GET', url: '/api/v1/mall/products/mix-enrich-1' });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    expect(data.enrichment).toEqual(enrichment);
    expect(data.enrichment.provenance.site).toBe('eg.egluosi.com');
    expect(data.enrichment.provenance.sourceUrl).toBe('https://eg.egluosi.com/detail/190601015000.html');
    expect(data.enrichment.provenance.capturedAt).toBe('2026-11-20T08:00:00.000Z');
    expect(data.enrichment.templateVersion).toBe('v1');
    expect(data.enrichment.enrichedAt).toBe('2026-11-25T09:00:00.000Z');
  });

  it('旧商品（无 enrichment）响应不含该字段', async () => {
    const ctx = await makeApp();
    app = ctx.app;
    await ctx.store.mall.products.insert(product({ id: 'mix-enrich-old', title: '旧版演示商品' }));

    const res = await app.inject({ method: 'GET', url: '/api/v1/mall/products/mix-enrich-old' });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    expect('enrichment' in data).toBe(false);
    expect(data.enrichment).toBeUndefined();
  });

  it('匿名视角下 enrichment 仍下发，不被登录门禁屏蔽', async () => {
    const ctx = await makeApp();
    app = ctx.app;
    // 源站目录商品：匿名视角会触发门禁，屏蔽折后价 / 库存 / 库存状态；
    // enrichment 是派生详情内容，按设计随详情下发，不在剥离 / 屏蔽清单内。
    await ctx.store.mall.products.insert(
      product({
        id: 'mix-enrich-anon',
        title: '匿名可见螺丝',
        sourceKey: 'sku:ANON-1',
        sourceUrl: 'https://eg.egluosi.com/detail/190601015001.html',
        priceSource: 'anonymous',
        salePriceLi: 1234,
        stock: 10,
        enrichment,
      }),
    );

    const res = await app.inject({ method: 'GET', url: '/api/v1/mall/products/mix-enrich-anon' });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    // 门禁确实生效：匿名视角库存归 0、折后价被屏蔽
    expect(data.loginVisibleRequired).toBe(true);
    expect(data.stock).toBe(0);
    expect(data.salePriceLi).toBeUndefined();
    // enrichment 原样下发
    expect(data.enrichment).toEqual(enrichment);
    expect(data.enrichment.provenance.site).toBe('eg.egluosi.com');
  });
});
