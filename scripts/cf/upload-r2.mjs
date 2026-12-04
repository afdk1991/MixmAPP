#!/usr/bin/env node
/**
 * 商品图片 / 目录快照上传到 Cloudflare R2（草案，凭据齐全后执行）。
 *
 * 图片 key 与前端 `/media/products/<basename>` 对齐：R2 公开桶挂在媒体域后，
 * mediaUrl 会把 `/media/...` 拼到 `__MIXMAPP_MEDIA_BASE__`。
 *
 * 前置环境变量（与 deploy-pages.mjs / CI 草案对齐；兼容旧 CF_* 名）：
 *   CLOUDFLARE_API_TOKEN   Cloudflare API Token（R2 读写权限）
 *   CLOUDFLARE_ACCOUNT_ID   账号 ID
 *   CF_R2_BUCKET            目标桶名
 *
 * 用法：
 *   # 干跑（默认）：只列出计划上传项，不调用 wrangler
 *   node scripts/cf/upload-r2.mjs
 *   # 实际上传
 *   DRY_RUN=0 node scripts/cf/upload-r2.mjs
 *
 * 说明：本脚本通过 npx wrangler r2 object put 逐对象上传；万级对象建议分批，
 * 免费档 R2 Class A 操作额度以控制台当期为准。目录 JSON（meta/index/分片）
 * 随 Pages 静态资源发布，不走 R2。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCfEnv } from './_env.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const imageDir = join(root, 'release', 'prod-catalog', 'products');
const manifestFile = join(root, 'release', 'prod-catalog', 'images-manifest.json');

const env = loadCfEnv();
const dryRun = env.DRY_RUN !== '0';
const bucket = env.CF_R2_BUCKET ?? '';
const accountId = env.CLOUDFLARE_ACCOUNT_ID ?? env.CF_ACCOUNT_ID ?? '';
const apiToken = env.CLOUDFLARE_API_TOKEN ?? env.CF_API_TOKEN ?? '';

function collectFiles() {
  // 以本地目录实际存在的文件为准；manifest 仅作并入参考（早期子集，可能不全）。
  // 最终只保留目录里真实存在的文件，避免对缺失对象报错，也不漏传本地已有图。
  const names = new Set();
  if (existsSync(imageDir)) {
    for (const name of readdirSync(imageDir)) {
      if (statSync(join(imageDir, name)).isFile()) names.add(name);
    }
  }
  if (existsSync(manifestFile)) {
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    const listed = Array.isArray(manifest.files) ? manifest.files : [];
    for (const f of listed.map((x) => (typeof x === 'string' ? x : x.file)).filter(Boolean)) {
      const base = basename(f);
      if (existsSync(join(imageDir, base))) names.add(base);
    }
  }
  return [...names];
}

const files = collectFiles();
console.info(`发现图片 ${files.length} 张；源目录 ${imageDir}`);

if (dryRun) {
  console.info('[干跑] 未配置 DRY_RUN=0，不实际上传。计划 key 前缀：media/products/');
  for (const name of files.slice(0, 20)) console.info(`  media/products/${name}`);
  if (files.length > 20) console.info(`  … 其余 ${files.length - 20} 张略`);
  process.exit(0);
}

if (!bucket || !accountId || !apiToken) {
  console.error('✗ 实际上传需要 CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID / CF_R2_BUCKET');
  process.exit(1);
}

let ok = 0;
let failed = 0;
for (const name of files) {
  const localPath = join(imageDir, name);
  if (!existsSync(localPath)) {
    console.warn(`  跳过缺失文件：${name}`);
    failed += 1;
    continue;
  }
  const key = `media/products/${name}`;
  const res = spawnSync(
    'npx',
    ['wrangler', 'r2', 'object', 'put', `${bucket}/${key}`, '--file', localPath],
    {
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...env, CLOUDFLARE_API_TOKEN: apiToken, CLOUDFLARE_ACCOUNT_ID: accountId },
    },
  );
  if (res.status === 0) ok += 1;
  else {
    failed += 1;
    console.error(`  ✗ 上传失败：${key} (exit ${res.status})`);
  }
}

console.info(`✓ 完成：成功 ${ok}，失败 ${failed}`);
process.exit(failed > 0 ? 1 : 0);
