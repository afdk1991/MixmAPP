#!/usr/bin/env node
/**
 * 阶段 1 Cloudflare Pages 发布：组装好的 deploy/cf/_site（H5 静态产物 + 只读 Functions + data 分片）。
 *
 * 与旧 deploy-static.mjs 的区别：本模式 API 走同域 Pages Functions（相对 `/api/v1`），
 * 不再要求独立绝对 API 源；Functions 路由与静态数据随站点一起发布。
 *
 * 凭据缺失时输出 SKIP 并干净退出（CI 不变红）。
 * 需要：CLOUDFLARE_API_TOKEN、CLOUDFLARE_ACCOUNT_ID、CF_PAGES_PROJECT（默认 mixmapp）
 *
 * 前置组装：先 `pnpm cf:prepare`（目录分片）与 `pnpm cf:build`（组装 _site）。
 */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const siteDir = resolve('deploy/cf/_site');
if (!existsSync(resolve(siteDir, 'index.html'))) {
  console.error(`✗ 未找到 ${siteDir}/index.html，请先执行 pnpm cf:prepare && pnpm cf:build`);
  process.exit(1);
}

const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !account) {
  console.info('SKIP 缺少 CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID，跳过 Pages 发布');
  process.exit(0);
}

const project = process.env.CF_PAGES_PROJECT ?? 'mixmapp';
const args = [
  'wrangler',
  'pages',
  'deploy',
  siteDir,
  `--project-name=${project}`,
  '--commit-dirty=true',
];
const res = spawnSync('npx', args, {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account },
});
if (res.status !== 0) {
  console.error(`✗ Cloudflare Pages 发布失败（exit ${res.status}）`);
  process.exit(res.status ?? 1);
}
console.info(`✓ 已发布到 Cloudflare Pages 项目 ${project}`);
