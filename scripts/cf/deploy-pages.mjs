#!/usr/bin/env node
/**
 * 阶段 1 Cloudflare Pages 发布：组装好的 deploy/cf/_site（H5 静态产物 + 只读 Functions + data 分片）。
 *
 * 与旧 deploy-static.mjs 的区别：本模式 API 走同域 Pages Functions（相对 `/api/v1`），
 * 不再要求独立绝对 API 源；Functions 路由与静态数据随站点一起发布。
 *
 * 自定义域绑定：Pages 项目可绑多个自定义域；本项目仅接入 mixm.top 主域，laal.top 已排除不接入。
 * wrangler CLI 无 pages domain 子命令，域绑定走 Cloudflare REST API：
 *   GET  /accounts/:account/pages/projects/:project/domains   列出现有域
 *   POST /accounts/:account/pages/projects/:project/domains   body {"name":"<domain>"}
 * 域绑定失败只警告，不阻断本次发布（域可后补绑定）。
 *
 * 凭据缺失时输出 SKIP 并干净退出（CI 不变红）。
 * 需要：
 *   CLOUDFLARE_API_TOKEN      Cloudflare API Token（Pages 部署 + 域绑定权限）
 *   CLOUDFLARE_ACCOUNT_ID     账号 ID
 *   CF_PAGES_PROJECT          Pages 项目名，默认 mixmapp
 *   CF_PAGES_DOMAINS          可选，逗号分隔的额外自定义域（仅 mixm.top 子域；laal.top 禁止填入）
 *
 * 前置组装：先 `pnpm cf:prepare`（目录分片）与 `pnpm cf:build`（组装 _site）。
 */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { loadCfEnv } from './_env.mjs';

const siteDir = resolve('deploy/cf/_site');
if (!existsSync(resolve(siteDir, 'index.html'))) {
  console.error(`✗ 未找到 ${siteDir}/index.html，请先执行 pnpm cf:prepare && pnpm cf:build`);
  process.exit(1);
}

const env = loadCfEnv();
const token = env.CLOUDFLARE_API_TOKEN;
const account = env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !account) {
  console.info('SKIP 缺少 CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID，跳过 Pages 发布');
  process.exit(0);
}

const project = env.CF_PAGES_PROJECT ?? 'mixmapp';

/** 读取现有自定义域，返回 name 集合；失败返回空集合并由调用方决定跳过。 */
async function listBoundDomains(base, headers) {
  const res = await fetch(base, { headers });
  const data = await res.json();
  if (!data.success) throw new Error((data.errors ?? []).map((e) => e.message).join('; ') || 'list domains failed');
  return new Set((data.result ?? []).map((d) => d.name));
}

/** 绑定 CF_PAGES_DOMAINS 列出的额外自定义域；已存在则跳过，失败只警告不阻断发布。 */
async function bindDomains() {
  const raw = env.CF_PAGES_DOMAINS ?? '';
  const domains = [...new Set(raw.split(',').map((d) => d.trim()).filter(Boolean))];
  if (domains.length === 0) return;

  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${project}/domains`;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  let existing = new Set();
  try {
    existing = await listBoundDomains(base, headers);
  } catch (e) {
    console.warn(`⚠ 读取 Pages 域列表失败，跳过域绑定：${e?.message ?? e}`);
    return;
  }

  for (const name of domains) {
    if (existing.has(name)) {
      console.info(`✓ 域已绑定：${name}`);
      continue;
    }
    try {
      const res = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ name }) });
      const out = await res.json();
      if (out.success) console.info(`✓ 已绑定自定义域：${name}`);
      else console.warn(`⚠ 绑定 ${name} 未成功：${(out.errors ?? []).map((e) => e.message).join('; ') || 'unknown'}`);
    } catch (e) {
      console.warn(`⚠ 绑定 ${name} 异常：${e?.message ?? e}`);
    }
  }
}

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
  env: { ...env, CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account },
});
if (res.status !== 0) {
  console.error(`✗ Cloudflare Pages 发布失败（exit ${res.status}）`);
  process.exit(res.status ?? 1);
}
console.info(`✓ 已发布到 Cloudflare Pages 项目 ${project}`);

// 发布成功后绑定额外自定义域；域可后补，绑定问题不回滚本次发布。
await bindDomains();
