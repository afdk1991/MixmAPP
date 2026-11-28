#!/usr/bin/env node
/**
 * 动静分离改造验证脚本
 * 验证 SSG 产物、SEO 资产、安全头、图片 WebP、评论 API 的完整性
 * 用法：node scripts/verify-jamstack.mjs
 */
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(join(fileURLToPath(import.meta.url), '..', '..'));
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
}

console.log('=== MixmAPP 动静分离改造验证 ===\n');

// 1. SSG 引擎脚本存在
check('SSG 引擎脚本', existsSync(join(ROOT, 'scripts/build-ssg.mjs')));

// 2. SSG 产物目录
const ssgDir = join(ROOT, 'release/ssg');
if (existsSync(ssgDir)) {
  const indexHtml = join(ssgDir, 'index.html');
  const sitemap = join(ssgDir, 'sitemap.xml');
  const robots = join(ssgDir, 'robots.txt');
  check('SSG 首页', existsSync(indexHtml), existsSync(indexHtml) ? `${(statSync(indexHtml).size / 1024).toFixed(0)}KB` : '');
  check('sitemap.xml', existsSync(sitemap), existsSync(sitemap) ? `${(statSync(sitemap).size / 1024).toFixed(1)}KB` : '');
  check('robots.txt', existsSync(robots));

  // 校验首页 SEO meta
  if (existsSync(indexHtml)) {
    const html = readFileSync(indexHtml, 'utf8');
    check('首页 og:title', /og:title/.test(html));
    check('首页 og:image', /og:image/.test(html));
    check('首页 canonical', /rel="canonical"/.test(html));
    check('首页 JSON-LD', /application\/ld\+json/.test(html));
    check('首页 Organization schema', /"Organization"/.test(html) || /organization/.test(html.toLowerCase()));
  }

  // 校验 sitemap 格式
  if (existsSync(sitemap)) {
    const xml = readFileSync(sitemap, 'utf8');
    check('sitemap urlset', /<urlset/.test(xml));
    check('sitemap 含 URL', (xml.match(/<loc>/g) || []).length > 5, `${(xml.match(/<loc>/g) || []).length} 个 URL`);
  }

  // 校验 robots
  if (existsSync(robots)) {
    const r = readFileSync(robots, 'utf8');
    check('robots 禁止 /api/', /Disallow:\s*\/api\//.test(r));
    check('robots 含 Sitemap', /Sitemap:/.test(r));
  }

  // 商品页抽样
  const productDir = join(ssgDir, 'product');
  if (existsSync(productDir)) {
    const files = readdirSync(productDir).filter(f => f.endsWith('.html'));
    check('SSG 商品页', files.length > 0, `${files.length} 个商品页`);
    if (files.length > 0) {
      const sample = readFileSync(join(productDir, files[0]), 'utf8');
      check('商品页 Product schema', /"Product"/.test(sample) || /product/.test(sample.toLowerCase()));
      check('商品页 BreadcrumbList', /BreadcrumbList/.test(sample));
      check('商品页 og:type=product', /og:type.*product/.test(sample));
    }
  }
} else {
  check('SSG 产物目录', false, 'release/ssg/ 不存在');
}

// 3. 安全头 — nginx conf
const cloudConf = join(ROOT, 'infra/nginx/cloud.mixm.top.conf');
if (existsSync(cloudConf)) {
  const conf = readFileSync(cloudConf, 'utf8');
  check('nginx HSTS', /Strict-Transport-Security/.test(conf));
  check('nginx X-Frame-Options', /X-Frame-Options/.test(conf));
  check('nginx X-Content-Type-Options', /X-Content-Type-Options/.test(conf));
  check('nginx CSP', /Content-Security-Policy/.test(conf));
  check('nginx Referrer-Policy', /Referrer-Policy/.test(conf));
  check('nginx 备份', existsSync(cloudConf + '.pre-security.bak'));
}

// 4. API 安全头 — app.ts
const appTs = join(ROOT, 'services/api/src/app.ts');
if (existsSync(appTs)) {
  const app = readFileSync(appTs, 'utf8');
  check('API onSend 安全头钩子', /onSend/.test(app) && /X-Content-Type-Options/.test(app));
  check('API removeHeader X-Powered-By', /removeHeader.*X-Powered-By/.test(app));
}

// 5. 评论 API
const commentsModule = join(ROOT, 'services/api/src/modules/comments.ts');
const commentsRoute = join(ROOT, 'services/api/src/routes/comments.ts');
const commentsSql = join(ROOT, 'infra/sql/0025_comments.sql');
check('评论 Service', existsSync(commentsModule));
check('评论路由', existsSync(commentsRoute));
check('评论 SQL 迁移', existsSync(commentsSql));
if (existsSync(commentsRoute)) {
  const r = readFileSync(commentsRoute, 'utf8');
  check('评论 POST 端点', /POST.*comments/.test(r) || /post.*comments/.test(r.toLowerCase()));
  check('评论 GET 列表', /GET.*comments/.test(r) || /get.*comments/.test(r.toLowerCase()));
}
if (existsSync(appTs)) {
  const app = readFileSync(appTs, 'utf8');
  check('评论路由已注册', /commentsRoutes/.test(app));
}

// 6. 图片 WebP 协商
// 仓库 Node 侧未引入 sharp / jimp 等图像编码器依赖（package.json 无此类运行时包，
// 规范也不允许新装重型包）；离线 WebP 缩略图由 scripts/media-thumbs.py（Pillow）
// 单独承担，不属于本门禁的 JS 链路。因此这里不再要求一个 JS 转码脚本存在，
// 改为校验运行时 media.ts 具备「WebP Accept 协商 + Vary: Accept + immutable 缓存」
// 三件套，任一缺失即判失败；不放置空壳假脚本充数。
const mediaTs = join(ROOT, 'services/api/src/routes/media.ts');
if (existsSync(mediaTs)) {
  const m = readFileSync(mediaTs, 'utf8');
  check(
    'media.ts WebP 协商三件套',
    /Accept/.test(m) && /image\/webp/.test(m) && /Vary/.test(m) && /immutable/.test(m),
  );
  check('media.ts Accept 协商', /Accept/.test(m) && /image\/webp/.test(m));
  check('media.ts Vary 头', /Vary/.test(m));
  check('media.ts immutable 缓存', /immutable/.test(m));
}

// 汇总
const passed = results.filter(r => r.ok).length;
const failed = results.filter(r => !r.ok).length;
console.log(`\n=== 验证汇总：${passed} 通过 / ${failed} 失败 / 共 ${results.length} 项 ===`);
process.exit(failed > 0 ? 1 : 0);
