/**
 * 富化模板单测（node:test）。
 * 运行：node --test tools/product-enrichment/templates.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildEnrichment, SKIP_REASONS, USE_CASES, DISCLAIMER } from './templates.mjs';

const NOW = '2026-11-25T08:00:00.000Z';

function makeProduct(overrides = {}) {
  return {
    title: '测试螺丝 M6x20',
    specs: {},
    attributes: {},
    brand: null,
    category: 'eg-screw',
    categoryName: 'EG螺丝类',
    categoryPath: [],
    sourceUrl: 'https://eg.egluosi.com/b2b/mall/item?itemNo=1',
    priceCapturedAt: '2026-11-25T00:00:00.000Z',
    priceSource: 'anonymous',
    priceFen: 100,
    packagingDesc: null,
    unitOptions: [],
    unitConversions: {},
    importBatch: 'import-mwfcrj4y',
    sourceKey: 'egluosi:334',
    ...overrides,
  };
}

const KNOWN_CATEGORIES = [
  'eg-screw',
  'cutting-tool',
  'egm-screw',
  'hand-tool',
  'expansion',
  'auto-screw',
];

test('六类目各生成定稿 useCase', () => {
  for (const code of KNOWN_CATEGORIES) {
    const { enrichment } = buildEnrichment(makeProduct({ category: code }), NOW);
    assert.ok(enrichment, `${code} 应被富化`);
    assert.equal(enrichment.useCase, USE_CASES[code]);
  }
});

test('缺材质/等级时 overview 不补造参数', () => {
  const { enrichment } = buildEnrichment(makeProduct({ specs: { 规格: 'M6x20' } }), NOW);
  assert.ok(enrichment);
  // 规格 M6x20 已在标题中，按去重规则不再重复追加「，规格 …」
  assert.equal(enrichment.overview, '测试螺丝 M6x20');
  assert.ok(!enrichment.overview.includes('材质'));
  assert.ok(!enrichment.overview.includes('等级'));
});

test('overview 规格已在标题中时不重复追加', () => {
  const product = makeProduct({
    title: 'EG牌NPT喉塞螺丝 1/2',
    specs: { 规格: '1/2', 材质: 'ML40Cr' },
  });
  const { enrichment } = buildEnrichment(product, NOW);
  assert.equal(enrichment.overview, 'EG牌NPT喉塞螺丝 1/2，材质 ML40Cr');
  assert.ok(!enrichment.overview.includes('规格 1/2'));
});

test('overview 规格不在标题中时追加规格短语', () => {
  const product = makeProduct({ specs: { 规格: 'M3-0.5x8' } });
  const { enrichment } = buildEnrichment(product, NOW);
  assert.equal(enrichment.overview, '测试螺丝 M6x20，规格 M3-0.5x8');
});

test('overview 按命中字段依次拼装短语', () => {
  const product = makeProduct({
    specs: {
      规格: 'M3-0.5x8',
      材质: 'ML40Cr',
      等级: '12.9',
      牙别: '全牙',
      表面处理: '发黑',
      标准: 'DIN912',
    },
  });
  const { enrichment } = buildEnrichment(product, NOW);
  assert.equal(
    enrichment.overview,
    '测试螺丝 M6x20，规格 M3-0.5x8，材质 ML40Cr，等级 12.9 级，牙别 全牙，发黑处理，标准 DIN912',
  );
});

test('询价商品 packagingNote 含询价口径与包装换算', () => {
  const product = makeProduct({
    priceSource: 'inquiry',
    priceFen: 0,
    specs: { 包装: '1盒=100支' },
  });
  const { enrichment } = buildEnrichment(product, NOW);
  assert.ok(enrichment.packagingNote.includes('包装换算：1盒=100支'));
  assert.ok(enrichment.packagingNote.includes('该商品为询价品，价格需联系报价确认'));
  assert.ok(enrichment.packagingNote.endsWith(DISCLAIMER));
});

test('priceFen<=0 按询价口径处理', () => {
  const { enrichment } = buildEnrichment(makeProduct({ priceSource: 'anonymous', priceFen: 0 }), NOW);
  assert.ok(enrichment.packagingNote.includes('该商品为询价品，价格需联系报价确认'));
});

test('非询价商品 packagingNote 走千支面价折算口径', () => {
  const { enrichment } = buildEnrichment(makeProduct({ priceSource: 'anonymous', priceFen: 100 }), NOW);
  assert.ok(enrichment.packagingNote.includes('标价按源站千支面价折算'));
  assert.ok(enrichment.packagingNote.endsWith(DISCLAIMER));
});

for (const url of [
  'https://www.hznzcn.com/item/1',
  'https://m.hznzcn.com/item/1',
  'https://img.hznzcn.com/a.jpg',
]) {
  test(`hzn 主机跳过：${url}`, () => {
    const result = buildEnrichment(makeProduct({ sourceUrl: url }), NOW);
    assert.equal(result.enrichment, null);
    assert.equal(result.reason, SKIP_REASONS.HZN);
  });
}

test('source_key 前缀 hzn: 即使无 URL 也按 hzn 跳过', () => {
  const result = buildEnrichment(
    makeProduct({ sourceKey: 'hzn:12345', sourceUrl: null }),
    NOW,
  );
  assert.equal(result.enrichment, null);
  assert.equal(result.reason, SKIP_REASONS.HZN);
});

test('importBatch=manual 跳过富化', () => {
  const result = buildEnrichment(makeProduct({ importBatch: 'manual' }), NOW);
  assert.equal(result.enrichment, null);
  assert.equal(result.reason, SKIP_REASONS.MANUAL);
});

for (const sourceKey of [null, '', '   ']) {
  test(`sourceKey 空 → demo（${JSON.stringify(sourceKey)}）`, () => {
    const result = buildEnrichment(makeProduct({ sourceKey }), NOW);
    assert.equal(result.enrichment, null);
    assert.equal(result.reason, SKIP_REASONS.DEMO);
  });
}

test('未知类目 → unknown-category', () => {
  const result = buildEnrichment(makeProduct({ category: 'hobby' }), NOW);
  assert.equal(result.enrichment, null);
  assert.equal(result.reason, SKIP_REASONS.UNKNOWN_CATEGORY);
});

test('标准值为「无」不出现在 standardNote 与 overview', () => {
  const { enrichment } = buildEnrichment(
    makeProduct({ specs: { 标准: '无', 等级: '12.9' } }),
    NOW,
  );
  assert.ok(enrichment);
  assert.ok(!enrichment.standardNote.includes('无'));
  assert.ok(!enrichment.overview.includes('标准'));
});

test('standardNote 词典命中：发黑/镀锌/全牙/半牙/S2', () => {
  const product = makeProduct({
    specs: { 等级: 'S2', 牙别: '半牙', 表面处理: '镀锌' },
  });
  const { enrichment } = buildEnrichment(product, NOW);
  assert.ok(enrichment.standardNote.includes('S2 为工具钢牌号标识'));
  assert.ok(enrichment.standardNote.includes('半牙：螺杆部分带螺纹'));
  assert.ok(enrichment.standardNote.includes('镀锌表面处理'));
});

test('standardNote 未收录值回显原值并加中性框架（值与「为」之间无空格）', () => {
  const product = makeProduct({
    specs: { 材质: '普料', 表面处理: '达克罗', 牙别: '异牙', 标准: 'GB/T 5783' },
  });
  const { enrichment } = buildEnrichment(product, NOW);
  assert.ok(enrichment.standardNote.includes('普料为产品标注的材质'));
  assert.ok(enrichment.standardNote.includes('达克罗为产品标注的表面处理方式'));
  assert.ok(enrichment.standardNote.includes('异牙为产品标注的牙别形式'));
  assert.ok(enrichment.standardNote.includes('GB/T 5783为产品标注的执行标准号'));
  assert.ok(!enrichment.standardNote.includes(' 为产品标注的'));
});

test('provenance 解析主机、原样回传 URL 与抓取时刻', () => {
  const { enrichment } = buildEnrichment(makeProduct(), NOW);
  assert.equal(enrichment.provenance.site, 'eg.egluosi.com');
  assert.equal(enrichment.provenance.sourceUrl, 'https://eg.egluosi.com/b2b/mall/item?itemNo=1');
  assert.equal(enrichment.provenance.capturedAt, '2026-11-25T00:00:00.000Z');
  assert.equal(enrichment.provenance.disclaimer, DISCLAIMER);
  assert.equal(enrichment.templateVersion, 'v1');
  assert.equal(enrichment.enrichedAt, NOW);
});

test('生成文案不含占位词「未知/null/无」', () => {
  const product = makeProduct({
    specs: { 规格: 'M6x20', 材质: 'ML40Cr', 等级: '10.9', 表面处理: '发黑' },
  });
  const { enrichment } = buildEnrichment(product, NOW);
  for (const field of ['overview', 'useCase', 'standardNote', 'packagingNote']) {
    const text = enrichment[field];
    assert.ok(!text.includes('未知'), `${field} 含「未知」`);
    assert.ok(!text.includes('null'), `${field} 含「null」`);
  }
});
