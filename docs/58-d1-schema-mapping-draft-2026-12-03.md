# 58 · D1 Schema 映射草案与阶段 2 离线评估（2026-12-03）

> 承接 `57-free-cloudflare-migration-2026-12-03.md`。阶段 1 纯静态只读目录站骨架已闭环；本文是**阶段 2（Workers + D1 补登录/交易写链路）的离线蓝本**：把 `infra/sql/0001–0026` 的 PostgreSQL 14+ 结构映射到 SQLite/D1 方言，标注可直接保留、必须应用层重写、以及待真机实测的风险点。
>
> **边界**：本文与配套 `deploy/d1/schema.sql` 不连库、不执行迁移、不伪造联调；D1 实例、账号凭据、`JWT_SECRET`/`ADMIN_TOKEN` 仍待阶段 2 凭据就绪后生成。目录主数据（15,045 条商品 + 规格长文本 + 图片）不进 D1，留 R2 / Pages 静态分片（见 57 §3.1）。

## 1. 现状结构盘点（26 个迁移，24 张业务表）

按域归并后的业务表：

| 域 | 表 | 来源迁移 |
| --- | --- | --- |
| 账号 | `users` | 0001、0003、0013、0022 |
| 账号 | `bindings` | 0001、0003、0010、0011 |
| 账号 | `refresh_tokens` | 0001、0021、0022 |
| 账号 | `sms_codes` | 0001、0022 |
| 账号 | `payments` | 0001、0022 |
| 账号 | `push_tokens` | 0001 |
| 账号 | `oauth_states` | 0010 |
| 账号 | `account_merges` | 0011、0023 |
| 账号 | `user_devices` | 0021、0022 |
| 账号 | `deletion_challenges` | 0022 |
| 商城 | `products`（D1 影子表） | 0002、0006、0007、0008、0009、0016、0024、0026 |
| 商城 | `carts` | 0002、0007、0017、0022 |
| 商城 | `orders` | 0002、0015、0017、0018、0022 |
| 商城 | `order_items` | 0002、0007、0012、0017 |
| 商城 | `order_requests` | 0004 |
| 商城 | `mall_manjian_tiers` | 0017 |
| 商城 | `mall_addresses` | 0014 |
| 商城 | `mall_favorite_folders` | 0019 |
| 商城 | `mall_favorite_items` | 0019 |
| 商城 | `product_comments` | 0025 |
| 目录/同步 | `catalog_categories` | 0009 |
| 目录/同步 | `product_change_log` | 0008 |
| 目录/同步 | `catalog_sync_runs` | 0008 |
| 后台 | `admin_audit_logs` | 0020 |

## 2. PG → SQLite(D1) 类型映射

| PostgreSQL | D1 / SQLite | 说明 |
| --- | --- | --- |
| `text` / `varchar` | `TEXT` | 主键、外键、字符串 |
| `integer` | `INTEGER` | 金额（分）、数量、计数 |
| `bigserial` | `INTEGER PRIMARY KEY AUTOINCREMENT` | 仅 `product_change_log.id`；SQLite 亦可用 rowid |
| `smallint` | `INTEGER` | 如 `catalog_categories.level` |
| `boolean` | `INTEGER` 0/1 | SQLite 无原生 BOOL；读写驱动做布尔转换 |
| `numeric(p,2)` 金额 | `INTEGER`（最小单位「分」） | 金额禁止浮点累加；订单/购物车/满减均按分 |
| `numeric(p,2)` 百分比 | `REAL` | 如满减 `percent`：1.00 表示 1%，语义贴近 PG 原值 |
| `timestamptz` | `TEXT`（ISO8601 UTC） | 默认值 `datetime('now')`；字典序排序等价于时间序 |
| `jsonb` | `TEXT`（JSON 字符串） | 读写 `JSON.parse/stringify`；取值用 `json_extract`，不再用 `->>` |
| `text[]` | `TEXT`（JSON 数组字符串） | 如 `catalog_categories.path_names` |
| `uuid` | `TEXT` | 本库主键均为服务端生成的 text，`uuid_v7` 列存字符串 |

## 3. 可直接保留的约束 / 索引

- **CHECK 约束**：SQLite 原生支持，值域、枚举、长度区间校验原样保留（如 `status IN (...)`、`quantity > 0`、`length(trim(name)) BETWEEN 1 AND 40`）。
- **UNIQUE / 复合唯一**：保留（如 `bindings(provider, open_id)`、`carts(user_id, product_id)`、`mall_favorite_items(folder_id, product_id)`）。
- **外键**：`REFERENCES ... ON DELETE CASCADE / SET NULL` SQLite 支持；**需在 D1 连接层保证 `PRAGMA foreign_keys = ON`**（待真机确认 D1 默认开关与驱动透传）。
- **部分索引**：SQLite 支持 `WHERE` 条件索引，原样保留：
  - `mall_favorite_folders_default_uq ON (user_id) WHERE is_default = 1`（同一用户至多一个默认收藏夹）；
  - `bindings(provider, union_id) / (union_id) WHERE union_id IS NOT NULL`；
  - `products(is_demo) WHERE is_demo = 1`。
- **UPSERT**：`ON CONFLICT (id) DO NOTHING` SQLite 支持；幂等种子数据可沿用。

## 4. 必须在应用层（Workers）重写的 PG 特性（不兼容清单）

| PG 特性 | 出现位置 | D1 处置 |
| --- | --- | --- |
| PL/pgSQL 存储过程 | `delete_account`（0022/0023）、`place_order`（0005/0017） | D1 无存储过程/触发器；迁为 Workers 内顺序 D1 语句，依赖 D1 单写者串行保证一致性 |
| `->>` / `jsonb_to_recordset` / `jsonb_build_object` / `jsonb_agg` / `array_agg` | 0017 下单函数、0022/0023 注销脱敏 | 改 JS 层：`JSON.parse`、数组 `map/aggregate`、对象组装；不再走 SQL JSON 算子 |
| `::integer` / `::jsonb` 强转 | 0017 折扣取值 | 改 JS `parseInt` / `JSON.stringify`；DDL 列类型按 §2 落定 |
| `GET DIAGNOSTICS row_count` | 0022/0023 注销计数 | 用 D1 语句返回的 `meta.changes` / 批量结果计数替代 |
| `DO $$ ... pg_constraint ...` 幂等块 | 0017 行状态约束 | 迁移脚本按版本管理约束，不查 PG 系统目录 |
| `COMMENT ON` | 0014/0019/0020/0021/0025 等 | D1 无注释语法；口径说明沉淀在本文与代码注释 |
| GIN 索引 / 原生全文检索 / `tsvector` | 本库未使用（实测无 GIN/FTS 依赖） | 目录关键词检索沿用阶段 1 静态分片 + `search.js` 纯函数；D1 用户内容量级小，按普通索引 + 应用层过滤 |
| LISTEN/NOTIFY | 未使用 | 通知类需求改轮询 / KV，阶段 2 不承诺推送实时性 |
| 跨语句多语句事务 | 旧 CloudBase PG 网关无跨语句事务，靠单函数原子化 | D1 用 batch 单事务提交；订单主单 + 明细、注销级联需重新验证原子语义 |

> 方言依赖计数复核（57 §4.2）：`postgres.ts` 446 个 `$n` 占位符、43 处 `::` 强转、5 处 jsonb 引用；迁 D1 驱动时统一改为 SQLite 绑定参数与 JS 层转换。

## 5. 存储过程迁移对照

### 5.1 `place_order`（0005 基础版 / 0017 扩展三层优惠）

- **PG 行为**：单事务内先插 `orders`，再从 `jsonb_to_recordset(p_items)` 展开明细插 `order_items`；0017 追加 `p_discounts` 三层优惠快照与行状态。
- **D1 处置**：Workers 下单事务内：
  1. 校验购物车有效行（行状态 `A`、库存/询价口径）；
  2. `INSERT INTO orders (...)` 落主单（含优惠快照列）；
  3. 明细数组在 JS 层 `map` 后批量 `INSERT INTO order_items`；
  4. 扣减库存、清理 `order_requests` 幂等占位同事务完成；
  5. 失败回滚。D1 单写者串行，需验证并发下单不超卖。

### 5.2 `delete_account(p_user_id)`（0022 基础版 / 0023 合并审计脱敏）

- **PG 行为**：订单/支付留行脱敏（`user_id` 置空、清空收货人/电话/地址/备注/地址引用）；解绑绑定、会话、设备、地址、收藏、购物车、推送、下单请求；最后删账号行；0023 追加把命中账号的 `account_merges.snapshot` 覆写为最小墓碑 `{"redacted":true,"redactedAt":...}`，审计骨架保留。
- **D1 处置**：拆为 Workers 一个注销事务，按相同顺序执行 `UPDATE ... SET user_id=NULL ...` 与 `DELETE`；合并审计行在 JS 层组装墓碑 JSON 后 `UPDATE account_merges`。计数取自各语句 `changes`。**级联删除顺序**需复核：收藏先条目后收藏夹；订单/支付不依赖外键级联，靠置空保留对账行。

## 6. 目录索引体积优化评估（#99 结论）

阶段 1 只读层现状：`loadCatalog` 一次性拉取 `meta.json` + 全量 `index.json`（重建后 **12.15 MB**，15,045 条）到隔离实例内存，列表/搜索/过滤均在全量卡片上完成。字段体积占比实测：

| 字段 | 体积 | 占比 | 处置结论 |
| --- | --- | --- | --- |
| `_search.text` | 3.69 MB | 29.3% | 关键词/规格文本匹配必需，保留 |
| `_search.itemNos` | 0.44 MB | 3.5% | 项目号 12 位/6 位匹配契约，保留 |
| `_search.specKeys` | 0.18 MB | 1.4% | 规格等价匹配契约，保留 |
| 卡片 `specs`（白名单七键） | 1.06 MB | 8.4% | 列表过滤 + 卡片规格行渲染必需 |
| `categoryPath` | 1.00 MB | 7.9% | 卡片面包屑 `breadcrumbLabel` 渲染必需，保留 |
| `cover` | 0.89 MB | 7.0% | 卡片首图，路径已短 |
| `title` / `subtitle` | 1.17 MB | 9.3% | 卡片渲染必需 |
| `categoryName` | 0.23 MB | 1.8% | **前端组件零消费**，本轮已从卡片索引剔除 |

**本轮已落地的低风险裁剪**：卡片索引剔除未消费的 `categoryName`；`index.json` 12.61 → **12.15 MB**，详情分片 20.07 MB 不变；回归基线（总量 15,045、分类计数、`EG` 7168、等级 `12.9` 3980、材质 `ML40Cr` 3459、`内六角` 3938、详情完整 DTO、白名单规格键）全部通过。

**阶段 2 可再评估的架构级优化**（不在阶段 1 已闭环的只读层上动大手术，回归风险与真机收益需在边缘实例验证）：

1. **按分类分片懒加载卡片索引**：`index/<code>.json` 替代全量 `index.json`；带分类的列表只拉对应分片；跨分类关键词检索再按需合并。代价：全库搜索需多片请求，受 D1/静态子请求预算约束。
2. **倒排/分词索引外置**：把 `_search.text` 的分词命中位抽成轻量倒排（词 → id 列表），卡片详情按 id 回补；避免每条携带完整可搜索长文本。
3. **封面映射外置**：卡片只带图片 basename，首图 URL 在分片或 R2 映射表补，缩短重复路径字符串。
4. **`_search.text` 分词压缩**：评估停用词/同义词归并与编码压缩，压低 3.69 MB 文本大头。

> 遗留观察项：最大分类分片约 9 MB（详情长文本），边缘单次取片只加载命中分类，暂不构成首屏阻塞；阶段 2 结合真机冷启动/内存实测再定是否二次拆分。

## 7. D1 方言风险与待真机实测项

| 风险 | 说明 | 阶段 2 验证动作 |
| --- | --- | --- |
| 外键默认开关 | D1 驱动是否默认 `foreign_keys=ON` 待确认 | 建库后用违例外键用例实测；必要时连接层显式 PRAGMA |
| 单写者串行 | D1 单库单写者，写并发串行化 | 下单扣库存、收藏幂等、会话并发在压测下验证不超卖/不重复 |
| 50 读子请求/调用 | 单次 Worker 调用 ≤50 读子请求 | 列表 + 详情 + 聚合的查询量做预算，超量走缓存/KV |
| JSON 列查询 | 无 jsonb 索引，`json_extract` 不能走索引 | 高频过滤字段尽量拍平为独立列；JSON 仅存快照/明细 |
| 无 FTS5 打包 | 不依赖原生全文 | 目录搜索走静态分片纯函数；用户内容检索应用层过滤 |
| 金额/精度 | 禁用浮点 | 全链路分（integer）；百分比单独用 REAL，展示层再换算 |
| 时间口径 | 统一 UTC ISO8601 | 写入由服务端产生，不采信客户端时间；排序/留存扫描按 TEXT 字典序 |
| 不可导入 PG dump | 旧库数据未取回，新库从零 | 不做 PG 备份还原；种子/演示数据经迁移脚本或接口写入 |

## 8. 阶段 2 落地步骤建议（凭据就绪后）

1. **建库与迁移**：`wrangler d1 create` 建库；以 `deploy/d1/schema.sql` 为蓝本按版本落迁移；先在本地 `--local` 库跑通建表/约束/外键用例。
2. **D1 驱动**：实现第三套 `Store` 驱动（现有 `memory.ts` / `postgres.ts` + `switchable.ts` Proxy 抽象）；先覆盖用户/会话/地址/购物车/订单/收藏/评论，再补合并/注销/后台审计。
3. **Workers 入口**：Fastify 路由层打包为 Pages Functions / Workers 处理器；JWT 改 WebCrypto；限流、幂等、库存扣减、状态流转在 D1 单写者语义下重新验证。
4. **目录仍留 R2**：商品主数据不进 D1；D1 只存用户生成内容与运营上下架标记。
5. **回归基线**：以现有 MemoryStore 单测 + PG 集成测试口径补齐 D1 驱动测试；门禁（lint / typecheck / test / build）保持全绿。

## 9. 未决项（需用户拍板或凭据就绪）

- 是否先只维持阶段 1 纯静态只读上线，阶段 2 写链路延后。
- CF 账号与 `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` / `CF_PAGES_PROJECT` 由谁提供、在哪个账号建项目。
- 新环境 `JWT_SECRET` / `ADMIN_TOKEN` 重新生成后的存放位置（GitHub Secrets / Workers 绑定 Secret）。
- 自定义域：NS 委派到 Cloudflare，还是子域 CNAME 到 Pages 域（旧子域 A 记录仍指到期 CVM `115.159.159.11`）。`mixm.top` 为主域；`laal.top` 已决策为同一 Pages 项目的第二接入域/别名，接入口径见 docs/57 §6.1 与 `deploy/domains.json` → `secondaryZones`。
- 阶段 2 是否引入 KV 做热点目录/会话缓存，以缓解 D1 单写者与读子请求预算。

## 10. 参考来源

- Cloudflare D1 限制（单库 500 MB、账号 5 GB、50 读子请求/调用、SQLite 方言）：https://developers.cloudflare.com/d1/platform/limits/
- D1 导入限制（不可直接导入 PG dump、外键顺序、事务语句处理）：https://developers.cloudflare.com/d1/best-practices/import-export-data/
- SQLite 方言能力：外键 `PRAGMA foreign_keys`、部分索引、CHECK、AUTOINCREMENT、`json_extract`：https://www.sqlite.org/docs.html
