# 后端 API 与业务模块

[返回 Wiki 首页](./README.md)

## 1. 技术栈与目录职责

后端位于 [services/api](../../services/api)，使用 Fastify 5、Zod、jose、pg 和 TypeScript ESM。

```text
services/api/src/
├─ index.ts          # 进程启动、迁移、监听、定时器、优雅退出
├─ app.ts            # Fastify 装配和横切能力
├─ config.ts         # Config、loadConfig、capabilitySnapshot
├─ module-api.ts     # 给 CLI/导入器复用的模块入口
├─ routes/           # HTTP 路径、参数校验、鉴权、响应
├─ modules/          # 账号、商城、支付、后台等领域逻辑
├─ adapters/         # 短信、OAuth、支付、地图、存储、推送、AI
├─ db/               # Store、PgStore、MemoryStore、Gateway、迁移与切换
└─ lib/              # AppError、parse、Fastify 类型扩展等
```

## 2. 进程入口：`main()`

[index.ts](../../services/api/src/index.ts) 是生产进程入口。启动顺序具有实际意义：

1. `loadConfig()` 读取并校验环境。
2. 通过 capability snapshot 检查/报告 Provider 状态。
3. 数据库配置 fail-fast。
4. 建立 Store 和 `StoreSwitcher`。
5. `runMigrations()` 执行 SQL 迁移。
6. `buildApp()` 创建 Fastify 实例。
7. 监听请求并注册优雅退出。
8. 可选执行 `MALL_IMPORT_CATALOG`。
9. 启动过期订单扫描与留存清理的独立定时器。

订单扫描约每分钟调用 `app.mall.sweepExpiredOrders()`；留存任务按配置调用 `app.retention.sweep()`。二者不要合并为互相阻塞的单一定时流程。

## 3. 应用装配：`buildApp(deps)`

[app.ts](../../services/api/src/app.ts) 导出 `AppDeps` 和 `buildApp(deps): Promise<FastifyInstance>`。它负责实例化并 decorate 下列主要能力：

| 装饰名/类别 | 实现或职责 |
| --- | --- |
| `config` | 当前完整服务配置 |
| `store` | 稳定的可切换 Store Proxy |
| `catalog` | 公开目录数据来源 |
| `dbSwitcher` | 数据库状态与热切换 |
| SMS / OAuth / OneKey | 登录与身份 Provider |
| map / storage / push / AI | 地图、媒体、推送和 AI Provider |
| `auth` | `AuthService` |
| `deviceContext` | `DeviceContextService` |
| `accountDeletion` | `AccountDeletionService` |
| `retention` | `RetentionService` |
| `pay` | `PayService` |
| `address` | `AddressService` |
| `mall` | `MallService` |
| `adminConsole` | `AdminConsoleService` |

[lib/validate.ts](../../services/api/src/lib/validate.ts) 中的 Fastify module augmentation 集中声明这些装饰属性，避免在各路由重复定义服务类型。

### 横切处理

- request ID 与脱敏日志；
- 仅信任回环代理；
- 默认 body 2MB、上传 25MB、支付宝表单专门 parser；
- CORS、安全响应头；
- 固定窗口单 IP 限流；
- 健康检查和明确公开 GET 的限流豁免；
- 所有业务路由挂在 `/api/v1`；
- 使用本地存储时额外挂载 `/media/*`。

## 4. 输入、输出和错误

### 4.1 输入

[lib/validate.ts](../../services/api/src/lib/validate.ts) 的泛型函数：

```ts
parse<S extends ZodSchema>(schema, data)
```

schema 来自 `@mixmapp/contracts`。校验失败转为 `AppError.validation`，对应 HTTP 422。route 应在调用业务服务前解析 path、query 和 body。

### 4.2 输出

成功：

```json
{ "data": {} }
```

失败：

```json
{
  "error": {
    "code": "SOME_CODE",
    "message": "说明",
    "requestId": "req_...",
    "details": {}
  }
}
```

`details` 可选。[lib/errors.ts](../../services/api/src/lib/errors.ts) 定义 `AppError`、`ErrorCode` 及错误码到 HTTP 状态的映射。新增错误应复用该映射，不在各 route 随意返回另一套结构。

## 5. 鉴权与令牌生命周期

### 5.1 `requireAuth`

`requireAuth` 验证 HS256 Bearer access token，将用户 ID 写入 `request.userId`，并在响应中返回 `x-account-no`。私有 route 必须显式使用该守卫；公开商品 GET 与私有购物车/订单接口不是同一权限级别。

### 5.2 `AuthService`

[modules/auth.ts](../../services/api/src/modules/auth.ts) 是账号领域核心，覆盖：

- 短信验证码；
- 手机、邮箱、用户名、游客等注册方式；
- 一键登录；
- 密码、短信、OAuth 登录；
- 手机/邮箱/用户名/OAuth 绑定与解绑；
- 资料更新；
- 账号合并入口；
- access/refresh token 签发、刷新和注销。

关键方法：

| 方法 | 位置（近似） | 行为 |
| --- | --- | --- |
| `issueTokens()` | [auth.ts](../../services/api/src/modules/auth.ts#L672) 附近 | 签发 HS256 access JWT 和原始 refresh token；数据库仅保存 refresh SHA-256，可同时记录设备快照 |
| `refresh()` | [auth.ts](../../services/api/src/modules/auth.ts#L722) 附近 | 校验哈希、吊销和过期状态，签发新令牌，通过 `replacedBy` 轮换旧令牌 |

原始 refresh token 只交给客户端，数据库不保存可逆明文。刷新不是简单“再签一个 token”，还包括旧令牌轮换关系，支持识别和吊销。

## 6. 路由分组

所有下列业务组默认位于 `/api/v1` 下。具体路径和 schema 以对应源码为准。

| 文件 | 路由组 | 主要职责 |
| --- | --- | --- |
| [routes/auth.ts](../../services/api/src/routes/auth.ts) | `/auth/*` | 验证码、注册、一键登录、密码/短信/OAuth 登录、refresh/logout |
| [routes/oauth.ts](../../services/api/src/routes/oauth.ts) | `/auth/oauth/*` | Provider 列表、授权 start、一次性 state callback |
| [routes/me.ts](../../services/api/src/routes/me.ts) | `/me/*` | 资料、身份绑定、push token/test |
| [routes/mall.ts](../../services/api/src/routes/mall.ts) | `/mall/*` | 分类、规格、商品、购物车、订单、收藏 |
| [routes/home.ts](../../services/api/src/routes/home.ts) | `/home/*` | `/home/ggs`、`/home/rcs` 运营位 |
| [routes/address.ts](../../services/api/src/routes/address.ts) | 地址相关 | CRUD、默认地址、可达性和配送选项 |
| [routes/integrations.ts](../../services/api/src/routes/integrations.ts) | 支付/地图/存储/AI | 支付下单与查询、支付通知、地图、预签名上传、`/ai/chat` |
| [routes/account-delete.ts](../../services/api/src/routes/account-delete.ts) | 账号注销 | 挑战、确认和注销流程 |
| [routes/device.ts](../../services/api/src/routes/device.ts) | 设备 | 设备上下文记录与查询 |
| [routes/meta.ts](../../services/api/src/routes/meta.ts) | 元信息 | 版本、能力等运行元数据 |
| [routes/media.ts](../../services/api/src/routes/media.ts) | 媒体 | 本地媒体读取等 |
| [routes/admin.ts](../../services/api/src/routes/admin.ts) | `/admin/*` | token 保护的运维接口 |
| [routes/admin-console.ts](../../services/api/src/routes/admin-console.ts) | `/admin/console/*` | Cookie 会话运营后台 |

## 7. OAuth 路由协议

[routes/oauth.ts](../../services/api/src/routes/oauth.ts) 暴露三类端点：

- `GET /auth/oauth/providers`
- `GET /auth/oauth/:provider/start`
- `GET /auth/oauth/:provider/callback`

```mermaid
sequenceDiagram
  participant U as 前端
  participant R as OAuth routes
  participant P as 第三方 Provider
  participant A as AuthService

  U->>R: start(provider, 回跳地址)
  R->>R: 白名单校验 + 一次性 state 入库
  R-->>U: 跳转第三方授权 URL
  U->>P: 用户授权
  P->>R: callback(code, state)
  R->>R: 原子 claim state
  R-->>U: 只把 code 带回允许的前端地址
  U->>A: POST /auth/login/oauth(code)
  A-->>U: MixmAPP access/refresh token
```

callback 不直接发放 MixmAPP 会话；最终仍由 OAuth 登录接口换令牌。

## 8. 商城核心：`MallService`

[modules/mall.ts](../../services/api/src/modules/mall.ts) 同时承载商品目录、导入、购物车、订单和收藏规则。

| 方法 | 位置（近似） | 职责 |
| --- | --- | --- |
| `listProducts()` | [mall.ts](../../services/api/src/modules/mall.ts#L424) | 商品公开查询与视图 |
| `importCatalog()` | [mall.ts](../../services/api/src/modules/mall.ts#L513) | 目录幂等导入 |
| `getCart()` | [mall.ts](../../services/api/src/modules/mall.ts#L759) | 购物车与状态视图 |
| `addToCart()` | [mall.ts](../../services/api/src/modules/mall.ts#L849) | 加购与行合并规则 |
| `createOrder()` | [mall.ts](../../services/api/src/modules/mall.ts#L921) | demo 分支与幂等入口 |
| `placeDemoOrder()` | [mall.ts](../../services/api/src/modules/mall.ts#L951) | 只校验和预览，不产生交易副作用 |
| `placeOrder()` | [mall.ts](../../services/api/src/modules/mall.ts#L1098) | 地址、配送、优惠、库存、订单和购物车结算 |
| `sweepExpiredOrders()` | [mall.ts](../../services/api/src/modules/mall.ts#L1323) | 过期订单处理 |
| `cancelOrder()` | [mall.ts](../../services/api/src/modules/mall.ts#L1349) | 取消资格与后续状态处理 |
| 收藏夹方法 | [mall.ts](../../services/api/src/modules/mall.ts#L1423-L1567) | 收藏文件夹与收藏项管理 |

### 8.1 演示与真实下单

```mermaid
flowchart TD
  C[createOrder] --> D{MALL_DEMO_MODE}
  D -->|on| DEMO[placeDemoOrder]
  DEMO --> R1[DEMO- 前缀 + demo=true]
  D -->|off| CLAIM[按 Idempotency-Key claim]
  CLAIM --> PLACE[placeOrder]
  PLACE --> OK[落单成功]
  OK --> ATTACH[attach 请求记录]
  PLACE --> FAIL[失败]
  FAIL --> RELEASE[release 请求记录]
```

demo 模式不会写订单、扣库存、清购物车或调用支付。真实模式才进入以下过程：

1. 解析并保存地址快照，校验配送可达性。
2. 拆分无效行、合并相同结算项数量。
3. 计算商城优惠、特价优惠和满减；商城与特价取优而非叠加。
4. 扣减库存，后续失败时补偿已扣库存。
5. 写入订单和订单项。
6. 只清理购物车中本次实际结算的数量，不误删结算后新增数量。
7. 将结果 attach 到幂等请求；失败则释放或按实现记录失败状态。

金额和状态细节见[数据与领域规则](./data-and-contracts.md#7-商城领域规则)。

## 9. 支付：`PayService`

[modules/pay.ts](../../services/api/src/modules/pay.ts) 负责支付单与渠道通知。

### `createOrder()`

- 校验商户订单号；
- 生产缺少支付凭据时直接拒绝，不能返回假支付单；
- 调用微信或支付宝上游；
- 将支付单落到 `payments`；
- 非生产环境可明确返回 `mode=dev` 的 mock 结果。

### 通知处理

`handleWechatNotify()` 和 `handleAlipayNotify()` 分别处理渠道回调：

1. 验签；
2. 核对 appid、商户、支付渠道与金额；
3. 处理重复通知的幂等；
4. 检查交易号冲突；
5. 更新支付/订单相关状态。

支付成功不能仅由客户端回跳决定，服务端可信通知才是关键依据。

## 10. 两个管理面

### 10.1 `/admin/*`：运维接口

[routes/admin.ts](../../services/api/src/routes/admin.ts) 使用 `x-admin-token`，提供：

- 数据库状态与切换；
- 账号合并候选与回滚；
- OAuth Provider 开关；
- 过期订单扫描；
- 目录导入。

这是脚本/管理员运维面，不等同于普通登录用户的高权限角色。

### 10.2 `/admin/console/*`：运营后台

[routes/admin-console.ts](../../services/api/src/routes/admin-console.ts) 与 [AdminConsoleService](../../services/api/src/modules/admin-console.ts) 提供：

- 短期后台会话；
- 概览；
- 商品上下架；
- 订单推进与取消；
- 用户、会话、内容和收藏管理；
- 满减配置和审计。

安全约束：

- Cookie 为 HttpOnly、SameSite=Strict，HTTPS 下带 Secure；
- 写操作额外要求 `x-mixm-console: 1`；
- 所有后台响应 `no-store`；
- 未配置或未认证时按 404 隐藏管理面。

## 11. 其他业务服务

| 服务 | 主要职责 |
| --- | --- |
| `AddressService` | 地址、默认地址、配送区域和配送选项 |
| `DeviceContextService` | 设备号、系统、网络、运营商、IP 等快照 |
| `AccountDeletionService` | 注销挑战、确认与账号数据生命周期 |
| `RetentionService` | 到期数据清理和留存策略执行 |
| `AdminConsoleService` | 运营查询、写操作与审计 |

## 12. 后台任务与 CLI 复用

- 进程内订单扫描与留存清理由 `index.ts` 启动，路由不主动承载定时循环。
- [module-api.ts](../../services/api/src/module-api.ts) 暴露 `buildApp`、config、switcher 和 `MallService` 等能力，供 CLI 和导入器复用。
- 运维导入应走该入口，避免绕过 `MallService.importCatalog()` 直接发明另一套商品写规则。

## 13. 新增后端能力的推荐路径

1. 在 `packages/contracts` 定义输入 schema 和必要 DTO。
2. 如需持久化，在 `Store` 子接口声明操作，并同时实现 PgStore、MemoryStore；需要时实现 Gateway 映射。
3. 新增迁移并保持幂等，更新 SQL 映射。
4. 在 `modules/*` 实现业务规则、事务和错误。
5. 在 `routes/*` 注册路径、`parse()` 和鉴权。
6. 若依赖第三方，新增/复用 adapter，并纳入 capability 配置与生产禁用行为。
7. 在 `api/client.ts` 或领域 API 文件接入客户端。
8. 添加路由、服务、持久化测试；涉及 PG 语义时增加 integration 测试。
9. 更新本 Wiki 与环境变量说明，最后运行质量门禁。
