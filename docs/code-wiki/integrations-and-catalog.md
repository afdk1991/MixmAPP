# 外部集成与商品数据链路

[返回 Wiki 首页](./README.md)

## 1. 集成设计原则

第三方能力集中在 [services/api/src/adapters](../../services/api/src/adapters)，由 [config.ts](../../services/api/src/config.ts) 加载配置并在 [app.ts](../../services/api/src/app.ts) 装配。

共同原则：

1. 业务模块依赖适配器接口，不直接散落第三方 SDK 调用。
2. `capabilitySnapshot()` 暴露能力配置状态，便于启动自检和诊断。
3. 开发实现必须显式标识 dev/mock，不与生产成功混淆。
4. 生产缺少必要凭据时返回 `PROVIDER_DISABLED` 或明确启动/请求错误。
5. 密钥只从环境或部署 Secret 获取，不写入前端、仓库或 Wiki。

## 2. 适配器总览

| 能力 | 主要实现 | 生产不可用时的预期 |
| --- | --- | --- |
| 短信 | `AliyunSms`、`ConsoleSms`、`DisabledSms` | 不用 Console 输出伪装真实送达 |
| OAuth | 内置 Provider、`createGenericOAuthProvider()`、`ProviderRegistry` | 未启用/未配置的 Provider 不可登录 |
| 一键登录 | `HttpOneKeyProvider`、`DevOneKeyProvider` | 开发换号结果不能充当运营商标识 |
| 支付 | 微信 APIv3、支付宝 RSA2 辅助与 `PayService` | 缺凭据直接拒绝，不返回假支付参数 |
| 地图 | `AmapProvider`、`DevMapProvider`、`DisabledMapProvider` | 配送/地理能力明确降级或禁用 |
| 存储 | `S3Storage`、`LocalStorage`、`DevStorage` | 按环境选择，本地媒体另走 `/media/*` |
| 推送 | `JPushProvider`、`FcmProvider`、`DevPush`、`DisabledPush` | 未配置时不宣称推送成功 |
| AI | `OpenAiCompatProvider`、`DevAi` | `/ai/chat` 依赖配置；Research 仍是前端 mock |

完整变量名、凭据组合和样例以 [.env.example](../../.env.example) 为准，不要根据适配器名称猜测环境变量。

## 3. 短信、OAuth 与一键登录

### 3.1 短信

`AuthService` 负责验证码生成、存储、校验和登录/注册语义，SMS adapter 只负责发送。`sms_codes` 保存验证码流程状态，使用时应检查过期和已消费状态。

- `AliyunSms` 对应生产阿里云短信。
- `ConsoleSms` 用于开发观察。
- `DisabledSms` 用于明确禁用。

### 3.2 OAuth

OAuth 由三部分协作：

```text
routes/oauth.ts：providers/start/callback 与 state 一次性消费
适配器：授权 URL、code 换第三方身份
AuthService：绑定查找/创建用户并签发 MixmAPP 令牌
```

state 存库并原子 claim，回跳地址经过白名单校验。callback 只把 code 带回前端，最终通过 `POST /auth/login/oauth` 换 MixmAPP 会话。详见[后端 OAuth 协议](./backend.md#7-oauth-路由协议)。

`ProviderRegistry` 和通用 Provider 工厂用于统一不同提供方；运维面可控制 Provider 开关。修改 Provider 配置后应同时检查 capability、start、callback、绑定和解绑路径。

### 3.3 一键登录

`HttpOneKeyProvider` 通过 HTTP 服务交换真实身份，`DevOneKeyProvider` 只支持开发流程。一键登录最终仍进入 `AuthService` 的统一用户与令牌逻辑，不应另建平行账号体系。

## 4. 支付集成

### 4.1 创建支付单

[PayService](../../services/api/src/modules/pay.ts) 的 `createOrder()` 校验商户单号、订单和渠道配置，再调用微信或支付宝上游并写入 `payments`。

- 生产缺凭据：明确失败。
- 非生产 dev：可返回带 `mode=dev` 的 mock，调用方能够识别。
- 商城 demo：不会进入真实支付。

### 4.2 回调信任边界

```mermaid
flowchart LR
  W[微信支付通知] --> V1[APIv3 验签与解密/解析]
  A[支付宝通知] --> V2[RSA2 验签]
  V1 --> C[核对 appid / 商户 / 渠道 / 金额]
  V2 --> C
  C --> I[重复通知幂等]
  I --> T[交易号冲突检查]
  T --> U[更新支付与订单状态]
```

回调处理器是 `handleWechatNotify()` 和 `handleAlipayNotify()`。客户端“支付成功”回跳、第三方通知中的单字段成功状态都不能单独成为入账依据。

## 5. 地图、存储与推送

### 5.1 地图

`AmapProvider` 提供真实高德能力，`DevMapProvider` 用于开发，`DisabledMapProvider` 显式关闭。地址服务和配送选项通过这些适配器获取地理能力；配送是否可达仍由业务服务结合地址和商城规则判断。

### 5.2 存储与媒体

| 实现 | 典型场景 |
| --- | --- |
| `S3Storage` | S3 兼容对象存储、预签名上传 |
| `LocalStorage` | 本机媒体写入，通过 API 的 `/media/*` 读取 |
| `DevStorage` | 明确开发用途 |

 integrations 路由提供预签名和上传相关端点。前端通过 `mediaUrl()`、`thumbUrl()` 和 `productCover()` 统一处理媒体地址与缩略图，避免各页面自行拼接域名。

Service Worker 不缓存 API 与媒体响应；媒体可用性应由存储/CDN/网络自身保证。

### 5.3 推送

- `JPushProvider`：极光推送。
- `FcmProvider`：Firebase Cloud Messaging。
- `DevPush`：开发观察。
- `DisabledPush`：显式禁用。

用户 push token 由 me 路由和 Store 管理。发送适配器与 token 归属是两件事，解绑、注销或合并账号时需要检查 token 清理和迁移语义。

## 6. AI 助手与 Deep Research

### 6.1 AI 助手

`/ai/chat` 是真实后端路由，进入已装配的 AI Provider：

```text
assistant 页面 → integrationsApi → /ai/chat → OpenAiCompatProvider / DevAi
```

生产能否使用取决于 OpenAI 兼容服务的地址、模型和凭据等配置。API 路由存在不代表第三方服务一定已启用。

### 6.2 Deep Research

[apps/app/src/api/research.ts](../../apps/app/src/api/research.ts) 明确使用 mock：

- `researchApi.listResearch()`：mock 列表；
- `researchApi.createResearch()`：mock 创建；
- `researchApi.getResearch()`：mock 详情；
- 当前没有真实 `/ai/research` 后端。

要将其产品化，需要新增 contracts、后端路由、研究任务/结果持久化、任务状态、Provider 与前端替换，不能只把 `research.ts` 中 base URL 改掉。

## 7. 商品采集、导入与富化

商品数据工程独立于普通 HTTP API 请求，入口包括：

- [scripts/catalog/cli.mjs](../../scripts/catalog/cli.mjs)
- [scripts/catalog/config.mjs](../../scripts/catalog/config.mjs)
- [tools/egluosi-importer](../../tools/egluosi-importer)
- [tools/hznzcn-importer](../../tools/hznzcn-importer)
- [tools/product-enrichment](../../tools/product-enrichment)

### 7.1 总体流程

```mermaid
flowchart TD
  SRC1[egluosi 默认货源] --> SYNC[catalog sync]
  SRC2[hznzcn 手动按需货源] --> SYNC
  SYNC --> CAT[目录/筛选抓取]
  CAT --> DETAIL[详情抓取]
  DETAIL --> DIFF[与本地状态/数据库比对]
  DIFF --> REPORT[partial/paused/完成状态与报告]
  DIFF --> IMPORT[按 source_key 幂等入库]
  IMPORT --> MALL[MallService.importCatalog]
  MALL --> DB[(products/categories/change log/sync runs)]
  ENRICH[product-enrichment] --> DB
  DB --> READ[公开商品读]
  SNAP[CatalogSource 内嵌只读快照] -.无真实 DB 目录时.-> READ
```

### 7.2 `sync`

[cli.mjs](../../scripts/catalog/cli.mjs) 的 `sync` 负责：

1. 抓目录、筛选和详情；
2. 与已有状态/数据库比对；
3. 按 `source_key` 幂等入库；
4. 写同步状态和报告。

可靠性能力：

- 锁避免并发同步；
- 状态可保留 14 天用于断点续跑；
- 单轮时间预算；
- `partial`、`paused` 等非完整状态；
- dry-run 和只读报告；
- 货源独立节流。

基本命令：

```powershell
pnpm catalog:sync
node scripts/catalog/cli.mjs sync --dry-run
node scripts/catalog/cli.mjs sync --resume
```

### 7.3 `inspect`

`inspect` 是只读对账，不应修改商品或同步状态：

```powershell
pnpm catalog:inspect
node scripts/catalog/cli.mjs inspect
```

### 7.4 常用参数

| 参数 | 作用 |
| --- | --- |
| `--dry-run` | 只分析和输出，不写正式数据 |
| `--resume` | 从既有检查点继续 |
| `--limit` | 限制本轮处理量 |
| `--catalog-only` | 仅目录阶段 |
| `--filters-only` | 仅筛选阶段 |
| `--no-delist` | 不执行下架处理 |
| `--max-runtime-min` | 单轮时间预算 |
| `--site` | 指定货源 |
| `--state-dir` | 同步状态目录 |
| `--storage-dir` | 数据/媒体存储目录 |

### 7.5 双货源策略

[config.mjs](../../scripts/catalog/config.mjs) 默认使用 egluosi。hznzcn 只手动按需运行，并强制更高延迟，不能把双货源理解为每次默认并发抓取。

### 7.6 导入器复用业务规则

导入器通过 [module-api.ts](../../services/api/src/module-api.ts) 复用应用配置、StoreSwitcher 和 `MallService`。这样导入与运行时使用同一套 `importCatalog()` 规则，而不是直接发明另一套商品写库逻辑。

更细的货源协议见：

- [egluosi CONTRACT](../../tools/egluosi-importer/CONTRACT.md)
- [egluosi IMPORT-DESIGN](../../tools/egluosi-importer/IMPORT-DESIGN.md)
- [hznzcn README](../../tools/hznzcn-importer/README.md)

## 8. `CatalogSource` 快照边界

当数据库没有真实目录时，内嵌只读 `CatalogSource` 可接管公开商品读，使目录和详情仍有内容可展示。但它：

- 不是通用数据库；
- 不承接账号、购物车、订单和支付；
- 不证明商品导入或 PostgreSQL 已可用；
- 不应被用来隐瞒同步失败。

诊断“页面有商品但无法真实下单”时，应先确认商品读来自 DB 还是快照，再检查 `MALL_DEMO_MODE`、Store 和库存状态。

## 9. 集成修改检查清单

1. 是否通过 adapter 接口而不是在 route 直接调用第三方？
2. 是否纳入 `Config` 和 `capabilitySnapshot()`？
3. `.env.example` 是否说明变量组合，但未写真实秘密？
4. 生产缺凭据是否明确失败？
5. dev/mock 返回值是否有可识别标记？
6. OAuth 是否保持一次性 state 与回跳白名单？
7. 支付通知是否验签、核对金额并处理重复与冲突？
8. 商品同步是否保持锁、断点、节流、报告和 `source_key` 幂等？
9. 是否错误地把 Research mock 或 CatalogSource 快照描述为生产能力？
10. 是否添加对应 adapter、route 和业务测试？
