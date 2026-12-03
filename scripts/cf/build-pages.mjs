#!/usr/bin/env node
/**
 * 组装 Cloudflare Pages 发布目录 deploy/cf/_site：
 *   1. 复制 H5 构建产物 apps/app/dist/build/h5 → _site 根
 *   2. 写入 SPA history 回退 _redirects（静态资产 / 函数路由优先，未命中回 index.html）
 *   3. 校验入口 index.html 存在；目录 data/ 由 prepare-catalog.mjs 预编译落位
 *
 * 前置：先执行 `pnpm build:h5`（或 MIXMAPP_API_BASE=/api/v1 pnpm build:h5）生成 H5 产物，
 * 再执行 `node scripts/cf/prepare-catalog.mjs` 生成目录分片，最后跑本脚本组装。
 *
 * 用法：
 *   node scripts/cf/build-pages.mjs
 */
import { execSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const h5Dir = join(root, 'apps', 'app', 'dist', 'build', 'h5');
const siteDir = join(root, 'deploy', 'cf', '_site');

if (!existsSync(h5Dir)) {
  console.error(`✗ 未找到 H5 产物：${h5Dir}，请先执行 pnpm build:h5`);
  process.exit(1);
}

/** 递归复制目录（不用 fs.cpSync：Windows + 非 ASCII 路径下可能崩进程）。 */
function copyDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dest = join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dest);
    else copyFileSync(src, dest);
  }
}

mkdirSync(siteDir, { recursive: true });
copyDir(h5Dir, siteDir);

// SPA history 回退：Pages 先匹配实存静态资产与 Functions 路由，未命中才回 index.html。
const redirects = [
  '# Cloudflare Pages SPA 回退：静态资源 / /api/v1/* 函数路由优先，其余前端路由回 index.html',
  '/assets/*  /assets/:splat  200',
  '/data/*    /data/:splat    200',
  '/media/*   /media/:splat  200',
  '/*         /index.html     200',
  '',
].join('\n');
writeFileSync(join(siteDir, '_redirects'), redirects, 'utf8');

const indexPath = join(siteDir, 'index.html');
if (!existsSync(indexPath)) {
  console.error('✗ 组装后缺少 index.html，H5 产物可能不完整');
  process.exit(1);
}

// 注入同源 API 基址与媒体基址（阶段 1 同域 /api/v1，媒体走同源 /media 由 R2 域在站点层映射）。
const apiBase = process.env.MIXMAPP_API_BASE ?? '/api/v1';
const mediaBase = process.env.MIXMAPP_MEDIA_BASE ?? '';
let html = readFileSync(indexPath, 'utf8');
html = html
  .replace(/<script>window\.__MIXMAPP_API_BASE__\s*=\s*"[^"]*";<\/script>\s*/g, '')
  .replace(/<script>window\.__MIXMAPP_MEDIA_BASE__\s*=\s*"[^"]*";<\/script>\s*/g, '');
const tags = [`<script>window.__MIXMAPP_API_BASE__=${JSON.stringify(apiBase)};</script>`];
if (mediaBase) tags.push(`<script>window.__MIXMAPP_MEDIA_BASE__=${JSON.stringify(mediaBase)};</script>`);
html = html.replace('<head>', `<head>\n    ${tags.join('\n    ')}`);
writeFileSync(indexPath, html, 'utf8');

console.info(`✓ Pages 站点已组装：${siteDir}`);
console.info(`  API 源：${apiBase}${mediaBase ? `；媒体源：${mediaBase}` : ''}`);

// 可选：本地预览（wrangler pages dev）。部署/预览需 npx wrangler 与凭据。
if (process.env.PAGES_DEV === '1') {
  execSync('npx wrangler pages dev _site --compatibility-date=2026-12-03', {
    cwd: join(root, 'deploy', 'cf'),
    stdio: 'inherit',
    env: process.env,
  });
}
