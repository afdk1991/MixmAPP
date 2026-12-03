-- ============================================================================
-- MixmAPP D1 (SQLite) schema 草案 —— 阶段 2 离线蓝本
--
-- 来源：infra/sql/0001–0026（PostgreSQL 14+，26 个幂等迁移）。
-- 本文件是 **SQLite/D1 方言映射**，不是可直连 PostgreSQL 的迁移；不能用 PG dump 导入。
-- 映射规则、方言不兼容点与函数迁移对照见 docs/58-d1-schema-mapping-draft-2026-12-03.md。
--
-- 数据边界（与方案文档 57 §3.1 一致）：
--   - 目录主数据（15,045 条商品 + 规格/长文本/图片）**不进 D1**，留 R2 / Pages 静态分片；
--   - D1 只存用户生成内容与运营上下架标记：账号、会话、购物车、订单、收藏、评论、地址、合并/注销审计。
--
-- 类型映射约定：
--   text/varchar          → TEXT
--   integer/serial       → INTEGER（bigserial → INTEGER PRIMARY KEY AUTOINCREMENT）
--   smallint             → INTEGER
--   boolean              → INTEGER 0/1（应用层做布尔转换）
--   numeric(p,2) 金额    → INTEGER（最小单位「分」；禁止浮点累加）
--   numeric(p,2) 百分比  → REAL（如 1.00 表示 1%，语义贴近 PG 原值）
--   timestamptz          → TEXT（ISO8601 UTC，datetime('now') 写入；排序按字典序等价）
--   jsonb                → TEXT（JSON 字符串；读写 JSON.parse/stringify，取值 json_extract）
--   text[]               → TEXT（JSON 数组字符串）
--   uuid                 → TEXT（本库主键均为服务端生成的 text）
--
-- 约束：CHECK / UNIQUE / 复合唯一 / 部分索引（WHERE 条件）SQLite 均支持；
-- 外键 ON DELETE CASCADE / SET NULL 支持，但需在 D1 连接层保证 foreign_keys 开启。
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ──────────────────────────────────────────────────────────────────────────
-- 账号域（0001 / 0003 / 0010 / 0011 / 0013 / 0021 / 0022 / 0023）
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS users (
  id                       TEXT PRIMARY KEY,
  account_no               TEXT NOT NULL UNIQUE,
  snowflake                TEXT NOT NULL UNIQUE,
  ulid                     TEXT NOT NULL,
  uuid_v7                  TEXT NOT NULL,
  nickname                 TEXT NOT NULL,
  avatar_url               TEXT,
  bio                      TEXT,
  phone                    TEXT UNIQUE,
  email                    TEXT UNIQUE,
  password_hash            TEXT,
  status                   TEXT NOT NULL DEFAULT 'active',
  username                 TEXT,                 -- 0003
  guest                    INTEGER NOT NULL DEFAULT 0,  -- 0003 boolean
  privacy_consent_version  TEXT,                 -- 0013
  privacy_consent_at       TEXT,
  privacy_consent_channel  TEXT,
  privacy_consent_source   TEXT,
  deleted_at               TEXT,                 -- 0022
  created_at               TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at               TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS users_created_at_idx ON users (created_at DESC);

CREATE TABLE IF NOT EXISTS bindings (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider   TEXT NOT NULL,
  open_id    TEXT NOT NULL,
  union_id   TEXT,
  nickname   TEXT,
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(provider, open_id)
);
CREATE INDEX IF NOT EXISTS bindings_user_idx ON bindings (user_id);
CREATE INDEX IF NOT EXISTS bindings_provider_open_idx ON bindings (provider, open_id);
CREATE INDEX IF NOT EXISTS bindings_provider_union_idx ON bindings (provider, union_id) WHERE union_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bindings_union_id_idx ON bindings (union_id) WHERE union_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  token_hash   TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at   TEXT NOT NULL,
  revoked_at   TEXT,
  replaced_by  TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  device_id    TEXT,                            -- 0021
  device_model TEXT,
  os_name      TEXT,
  os_version   TEXT,
  network_type TEXT,
  carrier      TEXT,
  client_ip    TEXT
);
CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS refresh_tokens_retention_idx ON refresh_tokens (revoked_at, expires_at);

CREATE TABLE IF NOT EXISTS sms_codes (
  id          TEXT PRIMARY KEY,
  phone       TEXT NOT NULL,
  purpose     TEXT NOT NULL,
  code_hash   TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  consumed_at TEXT,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS sms_codes_lookup_idx ON sms_codes (phone, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS sms_codes_retention_idx ON sms_codes (consumed_at, expires_at);

CREATE TABLE IF NOT EXISTS payments (
  id             TEXT PRIMARY KEY,
  out_trade_no  TEXT NOT NULL UNIQUE,
  user_id       TEXT REFERENCES users(id) ON DELETE SET NULL,  -- 0022 改 set null，可空
  channel       TEXT NOT NULL,
  amount_fen    INTEGER NOT NULL,
  subject       TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending',
  prepay        TEXT,                           -- jsonb → TEXT JSON
  transaction_id TEXT,
  paid_at       TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS payments_user_idx ON payments (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS push_tokens (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider   TEXT NOT NULL,
  platform   TEXT NOT NULL,
  token      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, token)
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state        TEXT PRIMARY KEY,
  provider     TEXT NOT NULL,
  redirect     TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at   TEXT NOT NULL,
  consumed_at  TEXT
);
CREATE INDEX IF NOT EXISTS oauth_states_expires_idx ON oauth_states (expires_at);

CREATE TABLE IF NOT EXISTS account_merges (
  id                 TEXT PRIMARY KEY,
  merge_key          TEXT NOT NULL UNIQUE,
  primary_user_id    TEXT NOT NULL,
  secondary_user_id  TEXT NOT NULL,
  reason             TEXT NOT NULL CHECK (reason IN ('bind_phone', 'oauth_union', 'admin')),
  status             TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'failed', 'rolled_back')),
  snapshot           TEXT NOT NULL,             -- jsonb → TEXT JSON
  moved              TEXT,
  conflict_strategy  TEXT NOT NULL DEFAULT '{}',
  error              TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at       TEXT,
  rolled_back_at     TEXT
);
CREATE INDEX IF NOT EXISTS account_merges_primary_idx ON account_merges (primary_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS account_merges_secondary_idx ON account_merges (secondary_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_devices (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id     TEXT NOT NULL,
  device_model  TEXT NOT NULL DEFAULT '',
  os_name       TEXT NOT NULL DEFAULT 'Web',
  os_version    TEXT NOT NULL DEFAULT '',
  network_type  TEXT NOT NULL DEFAULT 'none',
  carrier       TEXT NOT NULL DEFAULT '',
  client_ip     TEXT NOT NULL DEFAULT '',
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, device_id)
);
CREATE INDEX IF NOT EXISTS user_devices_user_idx ON user_devices (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS user_devices_retention_idx ON user_devices (updated_at);

CREATE TABLE IF NOT EXISTS deletion_challenges (
  challenge   TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id   TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  consumed_at TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS deletion_challenges_user_idx ON deletion_challenges (user_id);

-- ──────────────────────────────────────────────────────────────────────────
-- 商城域（0002 / 0004 / 0005 / 0007 / 0012 / 0015 / 0016 / 0017 / 0018 / 0019 / 0025 / 0026）
-- ──────────────────────────────────────────────────────────────────────────

-- 目录影子表：主数据（标题/价格/图片/描述/完整 specs）在 R2/静态分片；
-- 这里只保留写链路与运营筛选需要的关联列。product_id 类外键在阶段 2 按软引用处理。
CREATE TABLE IF NOT EXISTS products (
  id               TEXT PRIMARY KEY,
  source_key       TEXT,
  source_url       TEXT,
  source_id        TEXT,
  brand            TEXT,
  category_path    TEXT,
  category_name    TEXT,
  category         TEXT NOT NULL DEFAULT 'all',
  c3_id            TEXT,
  c1_id            TEXT,
  spec_dims        TEXT,
  spec_lens        TEXT,
  listed           INTEGER NOT NULL DEFAULT 1,
  source_status    TEXT,
  source_status_at TEXT,
  synced_at        TEXT,
  price_changed_at TEXT,
  source_on_sale   INTEGER,
  source_inv_status TEXT,
  is_demo          INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS products_category_idx ON products (category);
CREATE INDEX IF NOT EXISTS products_c3_idx ON products (c3_id);
CREATE INDEX IF NOT EXISTS products_c1_idx ON products (c1_id);
CREATE INDEX IF NOT EXISTS products_listed_idx ON products (listed);
CREATE INDEX IF NOT EXISTS products_is_demo_idx ON products (is_demo) WHERE is_demo = 1;

CREATE TABLE IF NOT EXISTS carts (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,                     -- 软引用目录主数据，不建 D1 外键
  quantity   INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 99),
  pack_unit  TEXT,                             -- 0007
  pack_qty   INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, product_id)
);
CREATE INDEX IF NOT EXISTS carts_user_idx ON carts (user_id, created_at);
CREATE INDEX IF NOT EXISTS carts_retention_idx ON carts (updated_at);

CREATE TABLE IF NOT EXISTS orders (
  id                 TEXT PRIMARY KEY,
  order_no           TEXT NOT NULL UNIQUE,
  user_id            TEXT REFERENCES users(id) ON DELETE SET NULL,
  status             TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'paid', 'picking', 'shipped', 'completed', 'cancelled')),
  total_fen          INTEGER NOT NULL CHECK (total_fen >= 0),
  receiver_name      TEXT,
  receiver_phone     TEXT,
  address            TEXT,
  remark             TEXT,
  address_id         TEXT,                      -- 0015
  delivery_method    TEXT,
  delivery_slot      TEXT,
  subtotal_fen      INTEGER NOT NULL DEFAULT 0,  -- 0017
  mall_discount_fen  INTEGER NOT NULL DEFAULT 0,
  tejia_discount_fen INTEGER NOT NULL DEFAULT 0,
  manjian_discount_fen INTEGER NOT NULL DEFAULT 0,
  discount_total_fen INTEGER NOT NULL DEFAULT 0,
  picking_at         TEXT,                      -- 0018
  shipped_at         TEXT,
  completed_at       TEXT,
  cancelled_at       TEXT,
  cancel_reason      TEXT,
  cancelled_by       TEXT CHECK (cancelled_by IS NULL OR cancelled_by IN ('user', 'system', 'admin')),
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at            TEXT
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_created_idx ON orders (status, created_at);
CREATE INDEX IF NOT EXISTS orders_pii_retention_idx ON orders (status, completed_at, cancelled_at);

CREATE TABLE IF NOT EXISTS order_items (
  id               TEXT PRIMARY KEY,
  order_id         TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id       TEXT NOT NULL,
  title            TEXT NOT NULL,
  price_fen        INTEGER NOT NULL,
  quantity         INTEGER NOT NULL CHECK (quantity > 0),
  subtotal_fen     INTEGER,
  pack_unit        TEXT,                        -- 0007
  pack_qty         INTEGER,
  price_li         INTEGER,
  stock_unconfirmed INTEGER NOT NULL DEFAULT 0, -- 0012
  line_status      TEXT NOT NULL DEFAULT 'A' CHECK (line_status IN ('R', 'L', 'A', 'X'))  -- 0017
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_stock_unconfirmed ON order_items (stock_unconfirmed);

-- 下单幂等：同一用户 + Idempotency-Key 只落一张订单（0004）
CREATE TABLE IF NOT EXISTS order_requests (
  user_id   TEXT NOT NULL,
  key       TEXT NOT NULL,
  order_no  TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, key)
);

-- 满减梯度档位（0017）；percent 为百分比数值（1.00 = 1%），max_fen 为空表示无上限
CREATE TABLE IF NOT EXISTS mall_manjian_tiers (
  id         TEXT PRIMARY KEY,
  min_fen    INTEGER NOT NULL CHECK (min_fen >= 0),
  max_fen    INTEGER,
  percent    REAL NOT NULL CHECK (percent >= 0 AND percent <= 100),
  label      TEXT NOT NULL DEFAULT '',
  enabled    INTEGER NOT NULL DEFAULT 1,
  sort_no    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (max_fen IS NULL OR max_fen > min_fen)
);

CREATE TABLE IF NOT EXISTS mall_addresses (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_name  TEXT NOT NULL,
  receiver_phone TEXT NOT NULL,
  province       TEXT NOT NULL,
  city           TEXT NOT NULL,
  district       TEXT NOT NULL,
  detail         TEXT NOT NULL,
  is_default     INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS mall_addresses_user_idx ON mall_addresses (user_id, is_default DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS mall_favorite_folders (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 40),
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS mall_favorite_folders_user_idx ON mall_favorite_folders (user_id, created_at);
-- 部分唯一索引：同一用户至多一个默认收藏夹
CREATE UNIQUE INDEX IF NOT EXISTS mall_favorite_folders_default_uq
  ON mall_favorite_folders (user_id) WHERE is_default = 1;

CREATE TABLE IF NOT EXISTS mall_favorite_items (
  id         TEXT PRIMARY KEY,
  folder_id  TEXT NOT NULL REFERENCES mall_favorite_folders(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(folder_id, product_id)
);
CREATE INDEX IF NOT EXISTS mall_favorite_items_folder_idx ON mall_favorite_items (folder_id, created_at DESC);
CREATE INDEX IF NOT EXISTS mall_favorite_items_user_product_idx ON mall_favorite_items (user_id, product_id);

CREATE TABLE IF NOT EXISTS product_comments (
  id          TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type = 'product'),
  target_id   TEXT NOT NULL CHECK (length(trim(target_id)) BETWEEN 1 AND 64),
  author_id   TEXT REFERENCES users(id) ON DELETE SET NULL,
  nickname    TEXT NOT NULL DEFAULT '',
  body        TEXT NOT NULL CHECK (length(trim(body)) BETWEEN 2 AND 500),
  status      TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS product_comments_target_idx ON product_comments (target_type, target_id, created_at DESC);

-- ──────────────────────────────────────────────────────────────────────────
-- 目录 / 同步域（0008 / 0009）
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS catalog_categories (
  id            TEXT PRIMARY KEY,
  source        TEXT NOT NULL DEFAULT 'egluosi',
  level         INTEGER NOT NULL CHECK (level BETWEEN 1 AND 3),
  code          TEXT NOT NULL,
  name          TEXT NOT NULL,
  parent_id     TEXT REFERENCES catalog_categories(id),
  path_names    TEXT,                          -- text[] → TEXT JSON 数组
  sort_no       INTEGER NOT NULL DEFAULT 0,
  product_count INTEGER NOT NULL DEFAULT 0,
  is_active     INTEGER NOT NULL DEFAULT 1,
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  synced_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS catalog_categories_level_code_idx ON catalog_categories (source, level, code);
CREATE INDEX IF NOT EXISTS catalog_categories_parent_idx ON catalog_categories (parent_id);
CREATE INDEX IF NOT EXISTS catalog_categories_level_idx ON catalog_categories (level, is_active);

-- 字段级变更流水（0008）；id 用自增主键
CREATE TABLE IF NOT EXISTS product_change_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id     TEXT NOT NULL,
  product_id TEXT,
  source_key TEXT NOT NULL,
  field      TEXT NOT NULL,
  old_value  TEXT,                            -- jsonb → TEXT JSON
  new_value  TEXT,
  changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS product_change_log_key_idx ON product_change_log (source_key, changed_at DESC);
CREATE INDEX IF NOT EXISTS product_change_log_run_idx ON product_change_log (run_id);

CREATE TABLE IF NOT EXISTS catalog_sync_runs (
  run_id      TEXT PRIMARY KEY,
  started_at  TEXT NOT NULL,
  finished_at TEXT,
  status      TEXT NOT NULL DEFAULT 'running',
  stats       TEXT NOT NULL DEFAULT '{}',
  report_path TEXT,
  error       TEXT
);

-- ──────────────────────────────────────────────────────────────────────────
-- 后台域（0020）
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id          TEXT PRIMARY KEY,
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id   TEXT NOT NULL,
  summary     TEXT NOT NULL DEFAULT '',
  before      TEXT,                           -- jsonb → TEXT JSON
  after       TEXT,
  actor       TEXT NOT NULL DEFAULT 'admin',
  ip          TEXT NOT NULL DEFAULT '',
  user_agent  TEXT NOT NULL DEFAULT '',
  request_id  TEXT NOT NULL DEFAULT '',
  batch_id    TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS admin_audit_logs_created_idx ON admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_logs_target_idx ON admin_audit_logs (target_type, target_id, created_at DESC);
