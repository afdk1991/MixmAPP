#!/usr/bin/env node
/**
 * 商品详情富化 CLI（规格 4.5）。
 *
 * 分批 500 行扫描 products，逐行调用 templates.buildEnrichment：
 *   - 非跳过行按 source_key 只 update enrichment 列（jsonb），幂等可重跑，不产生重复行；
 *   - 不触碰 title/description/specs/price/images/stock；
 *   - hzn 主机（hznzcn.com 任意子域）跳过，不改任何字段；
 *   - --dry-run 只统计不写库（扫描不依赖 enrichment 列是否已建立）。
 *
 * 用法：
 *   node tools/product-enrichment/enrich.mjs            # 写库（全量留到核验阶段）
 *   node tools/product-enrichment/enrich.mjs --dry-run  # 只出统计报告，不写库
 *
 * 连接串：优先 DATABASE_URL（回落 DATABASE_URL_LOCAL），默认本地 PG mixmapp。
 * 报告：tools/product-enrichment/out/enrich-report.json
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { buildEnrichment, SKIP_REASONS } from './templates.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../..');

/** 从仓库根读取 .env（存在才读），已存在的进程环境变量优先；与 services/api/config.ts 同口径。 */
function loadDotEnv() {
  const envFile = join(repoRoot, '.env');
  if (!existsSync(envFile)) return;
  const text = readFileSync(envFile, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv();

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');

const connectionString =
  process.env.DATABASE_URL ||
  process.env.DATABASE_URL_LOCAL ||
  'postgres://postgres:postgres@127.0.0.1:5432/mixmapp';

// pg 驱动在 services/api/node_modules（与既有 tools 脚本同口径）。
const requireFromApi = createRequire(join(repoRoot, 'services', 'api', 'package.json'));
const { Pool } = requireFromApi('pg');

const BATCH_SIZE = 500;

const SELECT_COLUMNS = [
  'id',
  'source_key',
  'title',
  'specs',
  'attributes',
  'brand',
  'category',
  'category_name',
  'category_path',
  'source_url',
  'price_captured_at',
  'price_source',
  'price_fen',
  'packaging_desc',
  'unit_options',
  'unit_conversions',
  'import_batch',
].join(', ');

/** PG 行 → buildEnrichment 入参记录（snake_case → 契约字段名，与 postgres.ts mapProduct 对齐）。 */
function rowToProduct(row) {
  const capturedAt = row['price_captured_at'];
  return {
    title: row['title'] ?? '',
    specs: row['specs'] && typeof row['specs'] === 'object' ? row['specs'] : {},
    attributes: row['attributes'] && typeof row['attributes'] === 'object' ? row['attributes'] : {},
    brand: row['brand'] ?? null,
    category: row['category'] ?? '',
    categoryName: row['category_name'] ?? null,
    categoryPath: row['category_path'] ? String(row['category_path']).split('/').filter(Boolean) : [],
    sourceUrl: row['source_url'] ?? null,
    priceCapturedAt:
      capturedAt == null ? null : capturedAt instanceof Date ? capturedAt.toISOString() : String(capturedAt),
    priceSource: row['price_source'] ?? null,
    priceFen: Number(row['price_fen'] ?? 0),
    packagingDesc: row['packaging_desc'] ?? null,
    unitOptions: row['unit_options'] ?? [],
    unitConversions: row['unit_conversions'] ?? {},
    importBatch: row['import_batch'] ?? null,
    sourceKey: row['source_key'] ?? null,
  };
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

async function main() {
  const pool = new Pool({ connectionString });
  const nowIso = new Date().toISOString();

  const report = {
    ranAt: nowIso,
    driver: 'pg-direct',
    dryRun,
    total: 0,
    covered: 0,
    skipped: { hzn: 0, demo: 0, manual: 0, unknownCategory: 0 },
    failed: [],
    fillCount: { overview: 0, useCase: 0, standardNote: 0, packagingNote: 0 },
    fillRate: { overview: 0, useCase: 0, standardNote: 0, packagingNote: 0 },
    byCategory: [],
  };

  const categoryMap = new Map();

  const bumpCategory = (code, name) => {
    const key = code || '(空)';
    if (!categoryMap.has(key)) {
      categoryMap.set(key, { code: key, name: name || code || '(空)', total: 0, covered: 0, skipped: 0 });
    }
    const entry = categoryMap.get(key);
    entry.total += 1;
    if (name && !entry.name) entry.name = name;
    return entry;
  };

  let lastId = '';
  let scannedInBatch = 0;

  try {
    do {
      const rows = (
        await pool.query(
          `select ${SELECT_COLUMNS} from products where id > $1 order by id limit ${BATCH_SIZE}`,
          [lastId],
        )
      ).rows;
      scannedInBatch = rows.length;

      for (const row of rows) {
        report.total += 1;
        const product = rowToProduct(row);
        const catEntry = bumpCategory(product.category, product.categoryName);

        let result;
        try {
          result = buildEnrichment(product, nowIso);
        } catch (error) {
          report.failed.push({
            sourceKey: product.sourceKey ?? null,
            reason: error instanceof Error ? error.message : String(error),
          });
          catEntry.skipped += 1;
          continue;
        }

        if (!result.enrichment) {
          catEntry.skipped += 1;
          switch (result.reason) {
            case SKIP_REASONS.HZN:
              report.skipped.hzn += 1;
              break;
            case SKIP_REASONS.DEMO:
              report.skipped.demo += 1;
              break;
            case SKIP_REASONS.MANUAL:
              report.skipped.manual += 1;
              break;
            case SKIP_REASONS.UNKNOWN_CATEGORY:
              report.skipped.unknownCategory += 1;
              break;
            default:
              report.skipped.unknownCategory += 1;
          }
          continue;
        }

        report.covered += 1;
        catEntry.covered += 1;

        const enrichment = result.enrichment;
        if (enrichment.overview) report.fillCount.overview += 1;
        if (enrichment.useCase) report.fillCount.useCase += 1;
        if (enrichment.standardNote) report.fillCount.standardNote += 1;
        if (enrichment.packagingNote) report.fillCount.packagingNote += 1;

        if (!dryRun) {
          // 只写 enrichment 列；按 source_key 定位，幂等覆盖，不产生新行。
          await pool.query(
            'update products set enrichment = $2 where source_key = $1',
            [product.sourceKey, JSON.stringify(enrichment)],
          );
        }
      }

      if (rows.length) lastId = rows[rows.length - 1].id;
      if (!dryRun) {
        console.info(`进度：已扫描 ${report.total} 行，覆盖 ${report.covered}，跳过 ${report.total - report.covered}`);
      }
    } while (scannedInBatch === BATCH_SIZE);
  } finally {
    await pool.end();
  }

  for (const field of Object.keys(report.fillCount)) {
    report.fillRate[field] = report.covered > 0 ? round4(report.fillCount[field] / report.covered) : 0;
  }
  report.byCategory = [...categoryMap.values()].sort((a, b) => b.total - a.total);

  const outDir = join(here, 'out');
  mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, 'enrich-report.json');
  writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  console.info(
    `富化${dryRun ? '预演（dry-run，未写库）' : '完成'}：total=${report.total} covered=${report.covered} ` +
      `skipped(hzn=${report.skipped.hzn}, demo=${report.skipped.demo}, manual=${report.skipped.manual}, ` +
      `unknownCategory=${report.skipped.unknownCategory}) failed=${report.failed.length}`,
  );
  console.info(
    `字段填充率：overview=${report.fillRate.overview} useCase=${report.fillRate.useCase} ` +
      `standardNote=${report.fillRate.standardNote} packagingNote=${report.fillRate.packagingNote}`,
  );
  console.info(`报告已写入：${outFile}`);

  if (report.failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error('富化脚本异常：', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
