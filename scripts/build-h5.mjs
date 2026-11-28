#!/usr/bin/env node
/**
 * H5 构建包装：先出 uni H5 产物，再按需把 API 源注入 index.html。
 *
 * 为什么需要：静态托管平台没有 `/api/v1` 路由，前端必须知道 API 的绝对地址；
 * 但 uni 的 `import.meta.env` 在部分构建模式下不会带入 VITE_ 变量，因此改由
 * 运行期全局变量兜底，构建时把值写死到 HTML 里即可。
 *
 * API 源取值优先级：环境变量 MIXMAPP_API_BASE > apps/mobile/api-base.json。
 * 允许两种形态：
 *   - 绝对地址 `https?://host[/path]/api/v1`：静态托管 / 原生壳（跨域，需服务端 CORS 放行）
 *   - 以 `/` 开头的同域相对路径：同域自托管（nginx 反代 `/mixmapp/api/v1`，不跨域）
 *
 * 两种都给不出时直接失败：静默回退到 `/api/v1` 会在静态平台 / 壳内把请求打到
 * 托管域或 `https://localhost` 上，产出「装上去就全站离线」的包（2026-11-14 旧包根因之一）。
 *
 * 用法：
 *   pnpm build:h5
 *   MIXMAPP_API_BASE=https://api.mixm.top/mixmapp/api/v1 pnpm build:h5
 *   MIXMAPP_API_BASE=/mixmapp/api/v1 pnpm build:h5   # 同域自托管
 */
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'apps', 'app', 'dist', 'build', 'h5');
const indexPath = resolve(outDir, 'index.html');
const publicDir = resolve(root, 'apps', 'app', 'public');
const configPath = resolve(root, 'apps', 'mobile', 'api-base.json');

/** 递归复制目录。不用 fs.cpSync：Windows + 非 ASCII 路径下它会以 0xC0000409 直接崩进程。 */
function copyDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dest = join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dest);
    else copyFileSync(src, dest);
  }
}

function resolveApiBase() {
  const fromEnv = (process.env.MIXMAPP_API_BASE ?? '').trim();
  if (fromEnv) return { base: fromEnv, from: 'MIXMAPP_API_BASE' };
  if (existsSync(configPath)) {
    const raw = JSON.parse(readFileSync(configPath, 'utf8'));
    const base = String(raw.apiBase ?? '').trim();
    if (base) return { base, from: 'apps/mobile/api-base.json' };
  }
  return { base: '', from: '(未配置)' };
}

function resolveMediaBase() {
  const fromEnv = (process.env.MIXMAPP_MEDIA_BASE ?? '').trim();
  if (fromEnv) return { base: fromEnv, from: 'MIXMAPP_MEDIA_BASE' };
  if (existsSync(configPath)) {
    const raw = JSON.parse(readFileSync(configPath, 'utf8'));
    const base = String(raw.mediaBase ?? '').trim();
    if (base) return { base, from: 'apps/mobile/api-base.json' };
  }
  return { base: 'https://img.mixm.top', from: '默认 img.mixm.top' };
}

function validateApiBase(base) {
  if (!base) return '未配置 API 源';
  const absolute = /^https?:\/\//.test(base);
  if (!absolute && !base.startsWith('/')) {
    return `既不是 http(s) 绝对地址，也不是以 / 开头的同域相对路径：${base}`;
  }
  if (absolute && !/\/api\/v1$/.test(base)) {
    return `绝对地址缺少 /api/v1 后缀：${base}`;
  }
  return '';
}

const { base: apiBase, from: baseSource } = resolveApiBase();
const { base: mediaBase } = resolveMediaBase();
const invalid = validateApiBase(apiBase);
if (invalid) {
  console.error(`✗ 构建中止：${invalid}`);
  console.error('  静态托管 / 壳内没有后端路由，必须给出 API 源：');
  console.error('    - 跨域静态端 / 原生壳：MIXMAPP_API_BASE=https://api.mixm.top/mixmapp/api/v1');
  console.error('    - 同域自托管：        MIXMAPP_API_BASE=/mixmapp/api/v1');
  process.exit(1);
}

execSync('pnpm --filter @mixmapp/app build:h5', { cwd: root, stdio: 'inherit' });

if (!existsSync(indexPath)) {
  console.error(`[h5] 找不到产物入口：${indexPath}`);
  process.exit(1);
}

// 公开静态页：uni 的 H5 构建只复制 src/static，项目根的 public/ 不会进产物。
// 隐私政策这类需要「浏览器直接打开、稳定 URL、无 hash」的页面放 apps/app/public 下，
// 构建后原样落到 dist/build/h5 根目录（如 /privacy/index.html），
// 由 nginx 的 try_files $uri $uri/ 直接命中，不经过 SPA 路由。
if (existsSync(publicDir)) {
  copyDir(publicDir, outDir);
  console.info(`[h5] 已复制公开静态页：${publicDir} → ${outDir}`);
}

// Service Worker 的缓存名随版本变化，发版后 activate 自动清掉旧缓存。
// 占位符必须在构建期替换成 version.json 的真实版本，否则所有版本共用一个缓存名，
// 用户会一直命中首次安装时的 app shell。
const swPath = resolve(outDir, 'sw.js');
if (existsSync(swPath)) {
  const versionRaw = JSON.parse(readFileSync(resolve(root, 'version.json'), 'utf8'));
  const version = String(versionRaw.version ?? '0').trim();
  const swSource = readFileSync(swPath, 'utf8');
  if (swSource.includes('__MIXMAPP_VERSION__')) {
    writeFileSync(swPath, swSource.replace(/__MIXMAPP_VERSION__/g, version), 'utf8');
    console.info(`[h5] 已注入 Service Worker 缓存版本：mixmapp-shell-${version}`);
  }
}

const html = readFileSync(indexPath, 'utf8');
// 模板 index.html 自带一条默认 __MIXMAPP_API_BASE__ 脚本，不能再以「是否包含变量名」判断是否注入，
// 否则每次构建都会沿用模板里的默认绝对地址（2026-11-24 本地预览请求打回线上域名的根因）。
const stripped = html
  .replace(/<script>window\.__MIXMAPP_API_BASE__\s*=\s*"[^"]*";<\/script>\s*/g, '')
  .replace(/<script>window\.__MIXMAPP_MEDIA_BASE__\s*=\s*"[^"]*";<\/script>\s*/g, '');
const tags = [`<script>window.__MIXMAPP_API_BASE__=${JSON.stringify(apiBase)};</script>`];
if (mediaBase) {
  tags.push(`<script>window.__MIXMAPP_MEDIA_BASE__=${JSON.stringify(mediaBase)};</script>`);
}
writeFileSync(indexPath, stripped.replace('<head>', `<head>\n    ${tags.join('\n    ')}`), 'utf8');

const mode = /^https?:\/\//.test(apiBase) ? '跨域绝对源' : '同域相对路径';
console.info(`[h5] 已注入 API 源（${mode}，来源 ${baseSource}）：${apiBase}`);
if (mediaBase) console.info(`[h5] 已注入媒体源：${mediaBase}`);
if (/^https?:\/\//.test(apiBase)) {
  console.info('[h5] 提示：跨域端要求服务端 CORS 白名单包含当前页面 origin（壳 https://localhost、各托管域名等），否则浏览器层直接拒收。');
}

// 构建期 SEO 兜底：app 包内 scripts/build.mjs 已在 uni 构建后调用过一次 generate-seo；
// 这里按首页 JSON-LD 标记做幂等检查——已注入则跳过，缺失（或上一轮 SEO 失败）才补跑。
// 接口不可达时 generate-seo 自身降级为站点级 SEO + 静态路由 sitemap，不抛失败；
// 子进程即使异常也只告警，SEO 是静态增强项，不阻断 H5 构建交付。
// 参数口径：--dist 指向本次产物目录；站点 / API / 商品数 / sitemap 上限等其余选项
// 全部沿用 generate-seo.mjs 既有 option 默认值与环境变量，不在此另造新口径。
const seoScript = resolve(root, 'scripts', 'generate-seo.mjs');
const seoMarker = 'mx-jsonld-static-org';
if (existsSync(seoScript)) {
  const alreadySeo = readFileSync(indexPath, 'utf8').includes(seoMarker);
  if (alreadySeo) {
    console.info('[h5] 检测到构建期 SEO 标记，跳过重复注入（generate-seo）。');
  } else {
    const seoEnv = { ...process.env, MIXMAPP_API_BASE: apiBase };
    if (mediaBase) seoEnv.MIXMAPP_MEDIA_BASE = mediaBase;
    try {
      execSync(`node "${seoScript}" --dist "${outDir}"`, { cwd: root, stdio: 'inherit', env: seoEnv });
      console.info('[h5] 已补跑构建期 SEO 注入（generate-seo）。');
    } catch (error) {
      console.warn(
        `[h5] 提示：构建期 SEO 产出未完成（SPA 不受影响，可按站点级 SEO 降级）：${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
} else {
  console.warn('[h5] 提示：未找到 scripts/generate-seo.mjs，跳过构建期 SEO 注入。');
}
