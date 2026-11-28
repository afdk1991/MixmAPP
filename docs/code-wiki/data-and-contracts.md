# 数据、契约与领域规则

[返回 Wiki 首页](./README.md)

## 1. 三个共享层次

MixmAPP 的数据相关代码分为三层，职责不要混淆：

| 层 | 位置 | 作用 |
| --- | --- | --- |
| 传输契约 | [packages/contracts](../../packages/contracts) | 校验 HTTP 输入、定义 DTO、共享跨端常量 |
| 领域与持久化契约 | [services/api/src/db/types.ts](../../services/api/src/db/types.ts) | 声明后端服务需要的 Store 操作和持久化记录 |
| 数据库实现 | `services/api/src/db/*` + [infra/sql](../../infra/sql) | PostgreSQL SQL、内存实现、Gateway、迁移与连接管理 |

ID 生成则由独立的 [packages/ids](../../packages/ids) 提供。

## 2. `@mixmapp/contracts`

[packages/contracts/src/index.ts](../../packages/contracts/src/index.ts) 是前后端共享的唯一契约入口。

### 2.1 输入 schema

已覆盖的主要输入类别：

- 注册、登录、令牌与设备；
- 用户资料和身份绑定；
- 支付、地图、存储、AI；
- 商品查询和目录导入；
- 购物车、地址、订单；
- 收藏文件夹和收藏项。

后端通过 `parse(schema, data)` 使用这些 schema。校验失败为 HTTP 422，不应在 route 中再复制一套临时规则。

### 2.2 输出 DTO

主要 DTO 包括：

| DTO | 用途 |
| --- | --- |
| `UserDto` | 当前用户、账号号、绑定等公开给客户端的用户视图 |
| `AuthResult` | 用户与访问/刷新令牌的认证结果 |
| `HealthReport` | 健康和能力信息 |
| `ProductDto` | 商品公开视图 |
| `CartDto` | 购物车及行状态 |
| `OrderDto` | 订单、订单项、金额和状态 |
| 收藏 DTO | 收藏夹与收藏项 |
| 首页运营位 DTO | `/home/ggs`、`/home/rcs` 等运营内容 |

DTO 是服务边界，不等于数据库行。数据库可以保存内部字段、哈希、审计信息和状态，而 DTO 只暴露客户端需要的数据。

### 2.3 共享常量与函数

| 符号 | 含义 |
| --- | --- |
| `OAUTH_PROVIDER_KEYS` | 支持的 OAuth Provider key |
| `PAGE_SIZE_OPTIONS = [20, 50, 100]` | 分页大小选项 |
| `CART_LINE_STATUS_TEXT` | 购物车四态展示文案 |
| `ORDER_STATUSES` | 订单状态集合 |
| `matchManjianTier(amountFen, tiers)` | 按整数分金额匹配满减档位 |

`matchManjianTier()` 使用 `[min, max)` 区间；同时命中多档时选择 `percent` 最大者。边界金额属于下限、不属于上限，避免档位重叠时重复计算。

## 3. Store 持久化抽象

### 3.1 共同契约

[db/types.ts](../../services/api/src/db/types.ts#L486) 中的 `Store` 是后端服务面向的持久化总接口，子接口包括：

| 子接口 | 数据职责 |
| --- | --- |
| `users` | 用户账号与资料 |
| `accountChallenges` | 账号流程挑战 |
| `accountDeletion` | 注销流程与状态 |
| `bindings` | 手机、邮箱、用户名、OAuth 等身份绑定 |
| `oauthStates` | 一次性 OAuth state |
| `refreshTokens` | refresh token 哈希、轮换和吊销 |
| `userDevices` | 用户设备快照 |
| `smsCodes` | 短信验证码 |
| `payments` | 支付单与渠道交易信息 |
| `pushTokens` | 推送 token |
| `mall.products` | 商品与目录 |
| `mall.carts` | 购物车 |
| `mall.addresses` | 地址 |
| `mall.manjianTiers` | 满减档位 |
| `mall.orders` | 订单与订单项 |
| `mall.orderRequests` | 下单幂等请求 |
| `mall.favorites` | 收藏夹与收藏项 |
| `merges` | 账号合并及回滚信息 |
| `admin` | 后台会话、操作与审计 |

新增业务字段通常需要同时修改：SQL 迁移、记录类型、Store 子接口、PgStore 映射、MemoryStore、相关 service 和 DTO。只改 PostgreSQL schema 不足以保证所有实现一致。

### 3.2 实现矩阵

| 实现 | 文件 | 用途与限制 |
| --- | --- | --- |
| `PgStore` | [postgres.ts](../../services/api/src/db/postgres.ts) | 正式 PostgreSQL 实现，大体量手写 SQL 映射，无 ORM |
| `MemoryStore` | [memory.ts](../../services/api/src/db/memory.ts) | 开发/测试替身，必须显式 `ALLOW_MEMORY_STORE=1` |
| `CloudBasePgGateway` | [gateway.ts](../../services/api/src/db/gateway.ts) | 通过 CloudBase `public.mix_exec` SQL 桥访问 PG |
| `StoreSwitcher` | [switchable.ts](../../services/api/src/db/switchable.ts) | 用稳定 Proxy 包装当前 Store，支持原子热切换 |

MemoryStore 不是数据库故障时的自动生产降级。没有连接串、没有 Gateway 且未显式允许内存模式时，进程应拒绝启动。

### 3.3 热切换协议

```mermaid
sequenceDiagram
  participant A as 管理/运维调用
  participant S as StoreSwitcher
  participant N as 新 Store
  participant O as 旧 Store
  participant B as 业务服务

  A->>S: 请求切换
  S->>N: 建立连接
  S->>N: ping
  N-->>S: 正常
  S->>S: 原子替换内部指针
  B->>S: 后续 Store 调用
  S->>N: 转发
  S->>O: 关闭旧连接
```

业务服务持有稳定 Proxy，因此切换时不需要重建 Fastify 服务实例。新连接未通过 ping 前不能替换当前指针。

## 4. 迁移机制

[db/migrate.ts](../../services/api/src/db/migrate.ts) 的 `runMigrations()` 按文件名顺序执行 [infra/sql](../../infra/sql) 中的 SQL 文件：

1. 通过 `schema_migrations` 判断文件是否已执行。
2. 每个新文件在事务内执行。
3. 成功后记录迁移版本。
4. SQL 文件自身也要求幂等，以适应仓库的初始化和重入场景。

当前迁移序列覆盖 `0001` 到 `0024`，按主题包括：

- 初始账号与商城结构；
- 多种注册方式；
- 幂等下单与订单函数；
- 商品导入、详情、分类和同步；
- OAuth state；
- 账号合并；
- 地址与配送；
- 满减和订单状态；
- 收藏；
- 运营后台；
- 用户设备；
- 注销、留存与合并脱敏；
- 商品富化。

不要手工调整历史迁移的执行顺序。新变更应新增递增文件，并在真实 PostgreSQL 上验证，而不仅用 MemoryStore 测试。

## 5. 主要表分组

以下是源码迁移所覆盖的核心表，不替代数据库实际 `\dt` 或 information_schema 检查。

### 5.1 账号、认证与设备

| 表 | 作用 |
| --- | --- |
| `users` | 用户主体、资料和账号状态 |
| `bindings` | 登录标识与第三方身份绑定 |
| `refresh_tokens` | refresh token 哈希、轮换、吊销和设备关联 |
| `sms_codes` | 短信验证码及使用状态 |
| `oauth_states` | OAuth 一次性授权 state |
| `push_tokens` | 推送通道 token |
| `user_devices` | 设备与网络上下文快照 |
| `payments` | 支付单和渠道交易号 |
| `deletion_challenges` | 注销挑战与确认 |

### 5.2 商城交易

| 表 | 作用 |
| --- | --- |
| `products` | 商品、价格、库存、上下架和导入字段 |
| `carts` | 用户购物车行及四态 |
| `mall_addresses` | 收货地址和配送相关字段 |
| `orders` | 订单主记录、金额、地址快照和状态 |
| `order_items` | 订单商品快照、数量、单价与优惠 |
| `order_requests` | `Idempotency-Key` 的 claim/attach/release |
| `mall_manjian_tiers` | 满减档位 |
| `mall_favorite_folders` | 收藏文件夹 |
| `mall_favorite_items` | 收藏项 |

### 5.3 目录、账号治理与后台

| 表 | 作用 |
| --- | --- |
| `catalog_categories` | 货源分类和目录映射 |
| `product_change_log` | 商品变更记录 |
| `catalog_sync_runs` | 目录同步批次和状态 |
| `account_merges` | 账号合并、脱敏和回滚信息 |
| `admin_audit_logs` | 运营后台审计 |
| `schema_migrations` | SQL 文件执行记录 |

## 6. ID 与账号号

### 6.1 `IdFactory`

[packages/ids/src/index.ts](../../packages/ids/src/index.ts) 的 `IdFactory.next(): GeneratedIds` 一次生成：

```text
id / snowflake / accountNo / ulid / uuidV7
```

主键 `id` 的形态由 `snowflake | ulid | uuidv7` 策略决定，其余形态仍可同时生成，便于不同领域选用。

### 6.2 Snowflake

[packages/ids/src/snowflake.ts](../../packages/ids/src/snowflake.ts) 使用：

- 41 位毫秒时间；
- 10 位 worker，范围 0–1023；
- 12 位序列。

时钟回拨时沿用上次时间戳，避免直接生成倒退 ID。`parse()` 可反解时间、worker 和 sequence。部署多实例时必须正确分配 worker 标识，不能依赖所有实例默认相同。

### 6.3 其他形态

- ULID：可按时间排序且便于文本传输。
- UUIDv7：时间有序 UUID。
- 对外账号号：使用 Crockford Base32 体系，与内部数据库主键分离。

## 7. 商城领域规则

### 7.1 金额单位

- 订单和优惠计算使用整数分，避免浮点误差。
- `priceLi` 表示“厘/支”等更精确单价，防止精确单价先被四舍五入到分。
- 展示层必须明确单位后再格式化，不能把分和厘混用。
- 商城优惠与特价优惠取优，不相互叠加；满减在此基础上按档位规则处理。

### 7.2 购物车四态

| 状态 | 含义 | 是否可结算 |
| --- | --- | --- |
| `R` | 需求 | 否 |
| `L` | 缺货 | 否 |
| `A` | 到货 | 是 |
| `X` | 下架 | 否 |

只有 `A` 行可进入结算。下单时还会拆分无效行、合并相同项数量；成功后只清理本次实际结算数量，避免误删下单过程中新加的数量。

### 7.3 订单状态机

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> paid
  paid --> picking
  picking --> shipped
  shipped --> completed
  pending --> cancelled
  paid --> cancelled
  completed --> [*]
  cancelled --> [*]
```

正常主链：

```text
pending → paid → picking → shipped → completed
```

只有 `pending`、`paid` 可转 `cancelled`；进入 `picking` 后不可取消。客户端展示按钮不能替代服务端状态校验，`cancelOrder()` 和后台推进逻辑必须再次检查当前状态。

### 7.4 下单幂等

真实下单支持 `Idempotency-Key`，记录落在 `order_requests`：

```text
claim 请求键
  ├─ 已有完成结果：按幂等语义返回
  └─ 新请求：placeOrder
       ├─ 成功：attach 订单结果
       └─ 失败：release，并补偿已扣库存
```

幂等键不是库存补偿的替代品。库存扣减后任何落单失败都要走补偿；重试也不能生成重复订单。

### 7.5 演示单

`MALL_DEMO_MODE=on` 返回 `DEMO-` 前缀且 `demo=true` 的预览。它不进入上述真实订单持久化、库存和支付链路，因此不能出现在“真实订单已完成”的统计或验收结论中。

## 8. 商品公开读的数据来源

公开商品读与账号私有写是两条不同路径：

- 正常情况由数据库 `products`、分类和相关记录提供目录。
- 数据库没有真实目录时，`CatalogSource` 可以用内嵌只读快照接管公开商品读。
- 用户、购物车、订单、支付和收藏并不因此转入快照。
- 快照是只读目录能力，不应被用于验证真实下单或数据库迁移成功。

目录导入由 `MallService.importCatalog()` 和独立 CLI 完成，详见[外部集成与商品数据](./integrations-and-catalog.md#7-商品采集导入与富化)。

## 9. 账号合并、注销与留存

这些能力共享账号数据但目标不同：

| 能力 | 关键记录 | 关注重点 |
| --- | --- | --- |
| 账号合并 | `account_merges`、用户和绑定数据 | 合并候选、数据归属、脱敏和可回滚性 |
| 注销 | `deletion_challenges`、用户相关数据 | 强确认、挑战有效期、执行边界 |
| 留存清理 | 多类过期记录 | 按策略定期 sweep，避免无限保留 |
| 设备上下文 | `user_devices` | 登录和设备关联、采集时间与隐私边界 |

具体业务由 `AuthService`、`AccountDeletionService`、`RetentionService` 和对应 Store 方法协作。修改数据清理规则时，应同时检查审计、合并回滚和法定期限要求，不能简单级联删除所有记录。

## 10. 数据修改检查清单

1. 是否新增了递增且事务可执行的 SQL 文件？
2. `Store` 类型与 PgStore、MemoryStore、必要的 Gateway 是否一致？
3. DTO 是否避免暴露哈希、内部审计或第三方秘密？
4. 金额是否全程使用整数单位，`priceLi` 是否被错误换算？
5. 购物车和订单状态是否在服务端重新校验？
6. 真实下单是否保持 claim/place/attach/release 与库存补偿？
7. 是否添加 PostgreSQL integration 测试验证真实 SQL、约束和事务？
8. 是否更新本 Wiki 的表、状态或契约说明？
