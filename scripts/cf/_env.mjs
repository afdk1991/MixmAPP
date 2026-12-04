/**
 * Cloudflare 部署脚本共享环境加载器。
 *
 * 取值优先级：进程环境变量 > `.secrets/cloudflare.env`（已 gitignore）> 根 `.env`。
 * 进程环境变量优先，便于 CI Secrets 与本地覆盖；文件仅作本机兜底，不打印任何密钥值。
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

function parseFile(file, env) {
  if (!existsSync(file)) return;
  for (const rawLine of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (env[key] === undefined) env[key] = value;
  }
}

/** 返回合并后的环境字典（不回写 process.env）。 */
export function loadCfEnv() {
  const env = { ...process.env };
  parseFile(resolve(ROOT, '.secrets', 'cloudflare.env'), env);
  parseFile(resolve(ROOT, '.env'), env);
  return env;
}
