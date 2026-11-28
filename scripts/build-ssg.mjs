#!/usr/bin/env node
/**
 * SSG（静态站点生成）引擎 —— 把核心商品内容预渲染成静态 HTML，喂给搜索引擎抓取。
 *
 * 为什么需要：SPA 的 H5 对 SEO 不友好（首屏空壳、JS 渲染后才出内容）。
 * 这里在构建期把首页、6 个分类页、Top N 个商品详情页直接渲染成完整 HTML，
 * 注入 meta / OG / canonical / JSON-LD，搜索引擎拿到 HTML 即可索引，不用执行 JS。
 *
 * 数据源：tools/egluosi-importer/source/catalog.json（15,037 个五金商品）
 * 产物目录：release/ssg/
 *
 * 用法：
 *   node scripts/build-ssg.mjs              # 默认生成 Top 500 商品页
 *   node scripts/build-ssg.mjs --limit 10   # 只生成 10 个商品页（快速预览）
 *   MIXMAPP_SITE_BASE=https://example.com node scripts/build-ssg.mjs  # 自定义站点 URL 前缀
 *
 * 站点基址口径：与 scripts/generate-seo.mjs 共用同一环境变量 MIXMAPP_SITE_BASE。
 * ⚠ 生产上线前必须在构建环境显式配置 MIXMAPP_SITE_BASE；下方默认值仅为未配置时的
 *   本地 / 离线降级占位，正式域名不得写死进业务页面。
 *
 * 约束：零新依赖，纯 Node 内置模块（fs/path/crypto）。
 * 价格不静态化：商品页含商品名/图/规格/描述，但不含具体价格（价格走动态 API 实时查询）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// ─── 路径与常量 ────────────────────────────────────────────────────────────
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalogFile = join(root, 'tools', 'egluosi-importer', 'source', 'catalog.json');
const outDir = join(root, 'release', 'ssg');

// 站点对外基址：环境变量 MIXMAPP_SITE_BASE（与 generate-seo.mjs 同一口径）；未配置时回退到
// 下方占位默认值。生产上线前必须显式设置 MIXMAPP_SITE_BASE，默认值不得作为正式域名使用。
const SITE_BASE = (process.env.MIXMAPP_SITE_BASE ?? 'https://cloud.mixm.top').replace(/\/$/, '');
const MEDIA_BASE = 'https://img.mixm.top/media/products';
const TODAY = new Date().toISOString().slice(0, 10); // YYYY-MM-DD，用于 sitemap lastmod

// ─── 解析 --limit 参数 ────────────────────────────────────────────────────
const limitArg = process.argv.find((a) => a.startsWith('--limit='));
const limitFlag = process.argv.includes('--limit');
let PRODUCT_LIMIT = 500;
if (limitArg) {
  PRODUCT_LIMIT = parseInt(limitArg.split('=')[1], 10) || 500;
} else if (limitFlag) {
  const idx = process.argv.indexOf('--limit');
  if (idx >= 0 && process.argv[idx + 1] && /^\d+$/.test(process.argv[idx + 1])) {
    PRODUCT_LIMIT = parseInt(process.argv[idx + 1], 10);
  }
}

// ─── HTML 转义 ──────────────────────────────────────────────────────────────
function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// JSON-LD 里的字符串需要转义双引号与换行（JSON.stringify 已处理大部分，这里兜底控制字符）
function jsonEsc(s) {
  return JSON.stringify(String(s ?? ''));
}

// ─── 图片 URL：staged 字段取 basename ───────────────────────────────────────
function imageUrl(staged) {
  if (!staged) return '';
  const fname = basename(staged.replace(/\\/g, '/'));
  return `${MEDIA_BASE}/${fname}`;
}

// 取商品 cover 图（role=cover 优先，否则取第一张）
function coverImage(product) {
  const imgs = product.images || [];
  const cover = imgs.find((i) => i.role === 'cover') || imgs[0];
  return cover ? imageUrl(cover.staged) : '';
}

// 取全部图片 URL（去重）
function galleryImages(product) {
  const imgs = product.images || [];
  const urls = [];
  const seen = new Set();
  for (const img of imgs) {
    const u = imageUrl(img.staged);
    if (u && !seen.has(u)) {
      seen.add(u);
      urls.push(u);
    }
  }
  return urls;
}

// ─── 静态快照数据边界：价格 / 库存 / 可用性等随交易实时变化的数据不进静态页 ──────
const PRICE_STOCK_RE = /价格|price|折扣|千支面价|库存|stock|availability|现货|缺货/i;

// 剥离描述文本中的价格/库存片段（按行过滤 + 行内段切除），其余规格词原样保留
function neutralizeDesc(text) {
  if (!text) return '';
  return String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !PRICE_STOCK_RE.test(line))
    .join('\n')
    .replace(/[^\n]*(?:库存状态|库存|stock|availability|现货|缺货)[^\n]*/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

// ─── 分类配置（slug → 中文名）──────────────────────────────────────────────
// 分类 slug 直接用 catalog 的 categoryCode，已经是 URL 友好的短横线格式
const CATEGORY_NAMES = {
  'eg-screw': 'EG螺丝类',
  'cutting-tool': '成品刀刃具类',
  'egm-screw': 'EGM螺丝类',
  'hand-tool': '手工具类',
  'expansion': '膨胀类',
  'auto-screw': '汽车螺丝类',
};

// ─── Critical CSS（只含布局必需样式，内联到 <head>）──────────────────────────
const CRITICAL_CSS = `
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#1a1a1a;background:#f7f8fa;line-height:1.6}
a{color:inherit;text-decoration:none}
img{display:block;max-width:100%;height:auto}
.container{max-width:1200px;margin:0 auto;padding:16px}
.site-header{background:#fff;border-bottom:1px solid #eaecef;padding:12px 0;text-align:center}
.site-header h1{font-size:20px;font-weight:600}
.site-header .tagline{font-size:13px;color:#888;margin-top:2px}
.breadcrumb{font-size:13px;color:#666;padding:12px 0}
.breadcrumb a:hover{color:#c00}
.breadcrumb span{margin:0 6px;color:#ccc}
.cat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:16px 0}
.cat-card{background:#fff;border-radius:8px;padding:16px;text-align:center;border:1px solid #eaecef}
.cat-card:hover{border-color:#c00;box-shadow:0 2px 8px rgba(0,0,0,.08)}
.cat-card .name{font-size:15px;font-weight:600;margin-top:4px}
.cat-card .count{font-size:12px;color:#999;margin-top:2px}
.prod-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:16px 0}
.prod-card{background:#fff;border-radius:8px;overflow:hidden;border:1px solid #eaecef;display:flex;flex-direction:column}
.prod-card:hover{border-color:#c00;box-shadow:0 2px 8px rgba(0,0,0,.08)}
.prod-card .thumb{aspect-ratio:1;background:#f0f0f0;overflow:hidden}
.prod-card .thumb img{width:100%;height:100%;object-fit:cover}
.prod-card .info{padding:8px 10px;flex:1}
.prod-card .name{font-size:13px;font-weight:500;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.prod-card .cat{font-size:11px;color:#999;margin-top:4px}
.section-title{font-size:18px;font-weight:600;margin:20px 0 12px;padding-left:8px;border-left:3px solid #c00}
.pager{display:flex;justify-content:center;gap:8px;margin:20px 0}
.pager a,.pager span{padding:6px 12px;border:1px solid #ddd;border-radius:4px;font-size:13px}
.pager .disabled{color:#ccc;background:#f7f7f7}
.pager a:hover{border-color:#c00;color:#c00}
.detail-wrap{background:#fff;border-radius:8px;padding:16px;margin:16px 0}
.detail-top{display:grid;grid-template-columns:360px 1fr;gap:20px}
.gallery .main-img{width:360px;height:360px;background:#f0f0f0;border-radius:6px;overflow:hidden}
.gallery .main-img img{width:100%;height:100%;object-fit:cover}
.gallery .thumbs{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
.gallery .thumbs img{width:48px;height:48px;border-radius:4px;object-fit:cover;border:1px solid #eee}
.detail-info h1{font-size:18px;font-weight:600;line-height:1.4}
.detail-info .subtitle{font-size:13px;color:#666;margin:6px 0}
.detail-info .brand{font-size:13px;color:#c00;margin:6px 0}
.spec-table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}
.spec-table td{padding:6px 10px;border:1px solid #eaecef}
.spec-table td:first-child{width:120px;color:#888;background:#fafafa}
.desc-block{margin:16px 0;padding:12px;background:#fafafa;border-radius:6px;font-size:13px;white-space:pre-wrap;color:#444}
.related{margin-top:20px}
.price-hint{padding:10px 14px;background:#fff7e6;border:1px solid #ffd591;border-radius:6px;font-size:13px;color:#d46b08;margin:12px 0}
.site-footer{text-align:center;padding:20px;font-size:12px;color:#999;border-top:1px solid #eaecef;margin-top:20px}
@media(max-width:768px){.cat-grid{grid-template-columns:repeat(2,1fr)}.prod-grid{grid-template-columns:repeat(2,1fr)}.detail-top{grid-template-columns:1fr}.gallery .main-img{width:100%;height:auto;aspect-ratio:1}}
`.trim();

// ─── HTML 骨架 ─────────────────────────────────────────────────────────────
function htmlDoc({ title, description, canonical, ogImage, ogType, jsonLd, body }) {
  // meta 属性值不能带原始换行/连续空白：先折叠成单行再转义，避免属性断裂。
  const titleAttr = esc(String(title ?? '').replace(/\s+/g, ' '));
  const descAttr = esc(String(description ?? '').replace(/\s+/g, ' '));
  const ldBlocks = (Array.isArray(jsonLd) ? jsonLd : [jsonLd])
    .filter(Boolean)
    .map((obj) => `    <script type="application/ld+json">${JSON.stringify(obj)}</script>`)
    .join('\n');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${titleAttr}</title>
  <meta name="description" content="${descAttr}">
  <link rel="canonical" href="${esc(canonical)}">
  <meta property="og:title" content="${titleAttr}">
  <meta property="og:description" content="${descAttr}">
  <meta property="og:image" content="${esc(ogImage)}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:type" content="${esc(ogType)}">
  <meta property="og:site_name" content="MixmAPP五金商城">
  <meta name="twitter:card" content="summary_large_image">
  <style>${CRITICAL_CSS}</style>
${ldBlocks}
</head>
<body>
  <header class="site-header">
    <h1>MixmAPP 五金商城</h1>
    <div class="tagline">专业五金商品 B2B 采购平台</div>
  </header>
  <main class="container">
${body}
  </main>
  <footer class="site-footer">
    <div>© ${new Date().getFullYear()} MixmAPP 五金商城 · 本站价格仅供参考，实际价格以下单时动态查询为准</div>
  </footer>
</body>
</html>
`;
}

// ─── 面包屑导航 HTML ─────────────────────────────────────────────────────────
function breadcrumbHtml(items) {
  return `<nav class="breadcrumb">${items
    .map((it, i) => {
      const sep = i > 0 ? '<span>›</span>' : '';
      const link = it.href ? `<a href="${esc(it.href)}">${esc(it.name)}</a>` : `<span>${esc(it.name)}</span>`;
      return `${sep}${link}`;
    })
    .join('')}</nav>`;
}

// ─── 商品卡片 HTML ───────────────────────────────────────────────────────────
function productCard(p) {
  const img = coverImage(p);
  const catName = (p.categoryPath || [])[0] || '未分类';
  return `    <a class="prod-card" href="/mall/detail/${esc(p.sourceId)}.html">
      <div class="thumb">${img ? `<img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy">` : ''}</div>
      <div class="info">
        <div class="name">${esc(p.name)}</div>
        <div class="cat">${esc(catName)}</div>
      </div>
    </a>`;
}

// ─── 分类卡片 HTML ───────────────────────────────────────────────────────────
function categoryCard(slug, name, count) {
  return `    <a class="cat-card" href="/mall/category/${esc(slug)}.html">
      <div class="name">${esc(name)}</div>
      <div class="count">${count} 件商品</div>
    </a>`;
}

// ─── JSON-LD 生成器 ──────────────────────────────────────────────────────────
function orgJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'MixmAPP五金商城',
    url: SITE_BASE,
    logo: `${SITE_BASE}/logo.png`,
    description: '专业五金商品 B2B 采购平台，涵盖螺丝、刀刃具、手工具、膨胀件等品类。',
  };
}

function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'MixmAPP五金商城',
    url: SITE_BASE,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_BASE}/search?q={query}`,
      'query-input': 'required name=query',
    },
  };
}

function breadcrumbJsonLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      ...(it.href ? { item: `${SITE_BASE}${it.href.replace(/\.html$/, '')}` } : {}),
    })),
  };
}

function productJsonLd(p, canonical) {
  const img = coverImage(p);
  const desc = neutralizeDesc(p.description || p.subtitle || p.name);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    image: img ? [img] : [],
    description: desc,
    sku: p.sourceId,
    brand: { '@type': 'Brand', name: p.brand || 'MixmAPP五金' },
    // 价格 / 库存 / 可用性不进静态快照：Offer 仅保留落地页 URL，实时报价与库存走动态 API。
    offers: {
      '@type': 'Offer',
      url: canonical,
    },
  };
}

// ─── 首页渲染 ──────────────────────────────────────────────────────────────
function renderHome(cats, products) {
  const top20 = products.slice(0, 20);
  const canonical = `${SITE_BASE}/`;
  const body = `    ${breadcrumbHtml([{ name: '首页' }])}
    <div class="cat-grid">
${cats.map((c) => categoryCard(c.slug, c.name, c.count)).join('\n')}
    </div>
    <h2 class="section-title">热门商品</h2>
    <div class="prod-grid">
${top20.map(productCard).join('\n')}
    </div>`;

  return htmlDoc({
    title: 'MixmAPP五金商城 - 专业五金商品B2B采购平台',
    description: 'MixmAPP五金商城提供螺丝、刀刃具、手工具、膨胀件等15000+五金商品在线采购，涵盖EG螺丝、成品刀刃具、EGM螺丝、手工具、膨胀件、汽车螺丝等品类。',
    canonical,
    ogImage: top20.length > 0 ? coverImage(top20[0]) : '',
    ogType: 'website',
    jsonLd: [orgJsonLd(), websiteJsonLd()],
    body,
  });
}

// ─── 分类页渲染 ────────────────────────────────────────────────────────────
function renderCategory(slug, name, products) {
  const pageItems = products.slice(0, 50);
  const total = products.length;
  const canonical = `${SITE_BASE}/mall/category/${slug}`;
  const body = `    ${breadcrumbHtml([
      { name: '首页', href: '/' },
      { name },
    ])}
    <h2 class="section-title">${esc(name)}（共 ${total} 件商品${total > 50 ? '，显示前 50 件' : ''}）</h2>
    <div class="prod-grid">
${pageItems.map(productCard).join('\n')}
    </div>${
      total > 50
        ? `
    <div class="pager">
      <span class="disabled">‹ 上一页</span>
      <span>1 / ${Math.ceil(total / 50)}</span>
      <span class="disabled">下一页 ›</span>
    </div>
    <div class="price-hint">更多商品请通过商城搜索或筛选查看，价格以下单时动态查询为准。</div>`
        : ''
    }`;

  return htmlDoc({
    title: `${name} - MixmAPP五金商城`,
    description: `${name}分类共${total}件五金商品，包括${pageItems.slice(0, 3).map((p) => p.name).join('、')}等，尽在MixmAPP五金商城。`,
    canonical,
    ogImage: pageItems.length > 0 ? coverImage(pageItems[0]) : '',
    ogType: 'website',
    jsonLd: [breadcrumbJsonLd([{ name: '首页', href: '/' }, { name, href: `/mall/category/${slug}` }]), orgJsonLd()],
    body,
  });
}

// ─── 商品详情页渲染 ────────────────────────────────────────────────────────
function renderProduct(p, related) {
  const canonical = `${SITE_BASE}/mall/detail/${p.sourceId}`;
  const catSlug = p.categoryCode || 'unknown';
  const catName = (p.categoryPath || [])[0] || '未分类';
  const subCat = (p.categoryPath || [])[1] || '';
  const img = coverImage(p);
  const gallery = galleryImages(p);
  const desc = neutralizeDesc(p.description || p.subtitle || p.name);

  // 规格表（价格 / 库存相关规格不静态化）
  const specRows = Object.entries(p.specs || {})
    .filter(([k]) => !PRICE_STOCK_RE.test(k)) // 不静态化价格/库存相关规格
    .map(([k, v]) => `          <tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`)
    .join('\n');

  const body = `    ${breadcrumbHtml([
      { name: '首页', href: '/' },
      { name: catName, href: `/mall/category/${catSlug}.html` },
      ...(subCat ? [{ name: subCat }] : []),
      { name: p.name },
    ])}
    <div class="detail-wrap">
      <div class="detail-top">
        <div class="gallery">
          <div class="main-img">${img ? `<img src="${esc(img)}" alt="${esc(p.name)}">` : ''}</div>${
            gallery.length > 1
              ? `
          <div class="thumbs">
${gallery.slice(0, 8).map((u) => `            <img src="${esc(u)}" alt="${esc(p.name)} 缩略图">`).join('\n')}
          </div>`
              : ''
          }
        </div>
        <div class="detail-info">
          <h1>${esc(p.name)}</h1>${p.subtitle ? `
          <div class="subtitle">${esc(p.subtitle)}</div>` : ''}${p.brand ? `
          <div class="brand">品牌：${esc(p.brand)}</div>` : ''}
          <div class="price-hint">价格以下单时动态查询为准，请联系客服获取实时报价。</div>${
            specRows
              ? `
          <table class="spec-table">
${specRows}
          </table>`
              : ''
          }
        </div>
      </div>${
        desc
          ? `
      <h3 class="section-title" style="font-size:15px">商品描述</h3>
      <div class="desc-block">${esc(desc)}</div>`
          : ''
      }${
        related && related.length > 0
          ? `
      <div class="related">
        <h3 class="section-title" style="font-size:15px">相关推荐</h3>
        <div class="prod-grid">
${related.map(productCard).join('\n')}
        </div>
      </div>`
          : ''
      }
    </div>`;

  return htmlDoc({
    title: `${p.name} - MixmAPP五金商城`,
    description: desc.slice(0, 160),
    canonical,
    ogImage: img,
    ogType: 'product',
    jsonLd: [
      productJsonLd(p, canonical),
      breadcrumbJsonLd([
        { name: '首页', href: '/' },
        { name: catName, href: `/mall/category/${catSlug}` },
        ...(subCat ? [{ name: subCat }] : []),
        { name: p.name },
      ]),
      orgJsonLd(),
    ],
    body,
  });
}

// ─── sitemap.xml 生成 ────────────────────────────────────────────────────────
function generateSitemap(cats, products) {
  const urls = [];
  // 首页
  urls.push({
    loc: `${SITE_BASE}/`,
    lastmod: TODAY,
    changefreq: 'daily',
    priority: '1.0',
  });
  // 6 分类页
  for (const c of cats) {
    urls.push({
      loc: `${SITE_BASE}/mall/category/${c.slug}`,
      lastmod: TODAY,
      changefreq: 'weekly',
      priority: '0.8',
    });
  }
  // 商品详情页
  for (const p of products) {
    urls.push({
      loc: `${SITE_BASE}/mall/detail/${p.sourceId}`,
      lastmod: TODAY,
      changefreq: 'weekly',
      priority: '0.6',
    });
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${esc(u.loc)}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;
  return xml;
}

// ─── robots.txt 生成 ───────────────────────────────────────────────────────
function generateRobots() {
  return `User-agent: *
Allow: /
Disallow: /api/
Disallow: /mixmapp/api/
Disallow: /media/
Disallow: /pages/auth/
Disallow: /pages/cart/
Disallow: /pages/orders/
Disallow: /pages/me/
Sitemap: ${SITE_BASE}/sitemap.xml
`;
}

// ─── 主流程 ────────────────────────────────────────────────────────────────
console.info('[ssg] 开始构建静态站点…');
console.info(`[ssg] 站点前缀 = ${SITE_BASE}`);
console.info(`[ssg] 商品限制 = ${PRODUCT_LIMIT}（${PRODUCT_LIMIT >= 500 ? '完整' : '预览'}模式）`);

if (!existsSync(catalogFile)) {
  console.error(`[ssg] ✗ 找不到数据源：${catalogFile}`);
  process.exit(1);
}

console.info('[ssg] 读取 catalog.json…');
const raw = readFileSync(catalogFile, 'utf8');
const catalog = JSON.parse(raw);
const allProducts = Array.isArray(catalog) ? catalog : catalog.products || catalog.items || catalog.data || [];
console.info(`[ssg] 商品总数 = ${allProducts.length}`);

// 按分类Code分组
const byCategory = new Map();
for (const p of allProducts) {
  const code = p.categoryCode || 'unknown';
  if (!byCategory.has(code)) byCategory.set(code, []);
  byCategory.get(code).push(p);
}

// 构建 6 分类信息（按数量降序）
const cats = [...byCategory.entries()]
  .map(([slug, items]) => ({
    slug,
    name: CATEGORY_NAMES[slug] || (items[0]?.categoryPath || [])[0] || slug,
    count: items.length,
    products: items,
  }))
  .sort((a, b) => b.count - a.count);

console.info(`[ssg] 分类数 = ${cats.length}`);
cats.forEach((c) => console.info(`       · ${c.slug}: ${c.count} 件（${c.name}）`));

// 选取 Top N 商品（按分类比例分配，确保每个分类都有代表）
// 简单做法：取前 N 个（catalog 已按 sourceId 排序，覆盖各分类）
const topProducts = allProducts.slice(0, PRODUCT_LIMIT);
console.info(`[ssg] 预渲染商品数 = ${topProducts.length}`);

// 创建输出目录
const categoryDir = join(outDir, 'category');
const productDir = join(outDir, 'product');
mkdirSync(categoryDir, { recursive: true });
mkdirSync(productDir, { recursive: true });

// 索引：sourceId → 商品（用于查相关推荐）
const productIndex = new Map(topProducts.map((p) => [p.sourceId, p]));

// ─── 1. 生成首页 ────────────────────────────────────────────────────────────
console.info('[ssg] 渲染首页…');
writeFileSync(join(outDir, 'index.html'), renderHome(cats, topProducts), 'utf8');

// ─── 2. 生成 6 分类页 ───────────────────────────────────────────────────────
console.info('[ssg] 渲染分类页…');
for (const c of cats) {
  writeFileSync(join(categoryDir, `${c.slug}.html`), renderCategory(c.slug, c.name, c.products), 'utf8');
}

// ─── 3. 生成商品详情页 ──────────────────────────────────────────────────────
console.info('[ssg] 渲染商品详情页…');
let count = 0;
for (const p of topProducts) {
  // 相关推荐：同分类前 8 个（排除自身）
  const sameCat = byCategory.get(p.categoryCode) || [];
  const related = sameCat.filter((r) => r.sourceId !== p.sourceId).slice(0, 8);
  writeFileSync(join(productDir, `${p.sourceId}.html`), renderProduct(p, related), 'utf8');
  count++;
  if (count % 100 === 0) console.info(`       已渲染 ${count}/${topProducts.length}`);
}

// ─── 4. 生成 sitemap.xml ─────────────────────────────────────────────────────
console.info('[ssg] 生成 sitemap.xml…');
writeFileSync(join(outDir, 'sitemap.xml'), generateSitemap(cats, topProducts), 'utf8');

// ─── 5. 生成 robots.txt ──────────────────────────────────────────────────────
console.info('[ssg] 生成 robots.txt…');
writeFileSync(join(outDir, 'robots.txt'), generateRobots(), 'utf8');

// ─── 统计 ────────────────────────────────────────────────────────────────────
const { readdirSync } = await import('node:fs');
let totalFiles = 0;
let totalSize = 0;
function walkStat(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkStat(full);
    else {
      totalFiles++;
      totalSize += st.size;
    }
  }
}
walkStat(outDir);

console.info('');
console.info('[ssg] ✓ 构建完成');
console.info(`       输出目录：${outDir}`);
console.info(`       文件总数：${totalFiles}`);
console.info(`       总大小：${(totalSize / 1024).toFixed(1)} KB（${(totalSize / 1024 / 1024).toFixed(2)} MB）`);
console.info(`       · index.html（首页）`);
console.info(`       · category/*.html（${cats.length} 个分类页）`);
console.info(`       · product/*.html（${count} 个商品详情页）`);
console.info(`       · sitemap.xml + robots.txt`);
