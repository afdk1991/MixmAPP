# 本地开发与质量验证

[返回 Wiki 首页](./README.md)

## 1. 环境要求

| 工具 | 要求/建议 |
| --- | --- |
| Node.js | 根 `package.json` 要求 `>=20.11.0`；CI 使用 Node 22，建议本地保持一致 |
| pnpm | 仓库指定 pnpm 9.12.0 |
| PostgreSQL | 正式开发/集成验证使用；CI 以 PostgreSQL 16 为参考环境 |
| Git | 获取代码和查看变更 |
| Android 工具链 | 仅在构建/调试 Capacitor Android 壳时需要 |

Workspace 和脚本：

- [pnpm-workspace.yaml](../../pnpm-workspace.yaml)：`apps/*`、`services/*`、`packages/*`
- [package.json](../../package.json)：统一脚本和包管理器版本
- [tsconfig.base.json](../../tsconfig.base.json)：ES2022、Bundler resolution、strict、`noUncheckedIndexedAccess`

## 2. 首次启动

### 2.1 安装依赖

在仓库根目录执行：

```powershell
pnpm install
```

不要在各子包混用 npm/yarn 安装，避免生成多份 lockfile 和依赖解析结果。

### 2.2 准备环境变量

以 [.env.example](../../.env.example) 为模板创建本地 `.env`。全新环境可使用：

```powershell
Copy-Item .env.example .env
```

如果 `.env` 已存在，不要覆盖；只合入新增样例并保留本地秘密。

至少明确以下选择：

- 正式本地开发：配置 `DATABASE_URL` 或仓库支持的 CloudBase PG Gateway；
- 隔离开发/测试：显式设置 `ALLOW_MEMORY_STORE=1`；
- 商城：明确 `MALL_DEMO_MODE=on` 或 `off`；
- H5/Android：配置正确的 `MIXMAPP_API_BASE` 或 `apps/mobile/api-base.json`。

MemoryStore 不验证 SQL、约束、事务和迁移，也不能作为生产可用性的证据。

### 2.3 准备数据库

显式执行迁移：

```powershell
pnpm db:migrate
```

API 正常启动也会运行迁移。若需验证真实数据库行为，应使用独立开发库，不要对生产库直接试验未审核迁移。

### 2.4 启动 API 与 H5

分别在两个终端执行：

```powershell
pnpm dev:api
```

```powershell
pnpm dev:h5
```

实际监听地址以终端输出和当前配置为准。API 业务路径统一在 `/api/v1`，健康检查使用 `/healthz` 和 `/readyz`。

## 3. 配置分组

[config.ts](../../services/api/src/config.ts) 的 `Config` 是运行时完整配置类型，`loadConfig()` 负责加载，`capabilitySnapshot()` 提供能力视图。环境变量可按以下组别理解：

| 组别 | 代表变量/内容 | 注意事项 |
| --- | --- | --- |
| 基础服务 | 监听、环境、版本和公开地址等 | 以样例和 Config 字段为准 |
| JWT | access/refresh 相关秘密和有效期 | 生产必须替换开发秘密 |
| 数据库 | `DATABASE_URL`、CloudBase PG Gateway、`ALLOW_MEMORY_STORE` | 无正式配置时默认 fail-fast |
| 发号 | ID 策略、Snowflake worker 等 | 多实例 worker 不应冲突 |
| Provider 自检 | 能力快照和开关 | 配置存在不等于凭据有效，需实际验证 |
| 短信 | 阿里云或开发 SMS | Console 仅开发 |
| OAuth | Provider client、secret、callback 等 | callback/前端回跳需白名单 |
| 一键登录 | HTTP Provider 或开发实现 | 不使用开发身份冒充运营商结果 |
| 支付 | 微信 APIv3、支付宝 RSA2 凭据 | 秘密和私钥不得入库进 Git |
| 地图 | 高德相关凭据 | 服务端与前端 key 用途不要混淆 |
| 存储 | S3 兼容、本地或开发存储 | 本地模式需要 `/media/*` |
| 推送 | JPush、FCM | token 与 Provider 凭据分开管理 |
| AI | OpenAI 兼容服务 | 只影响真实 `/ai/chat`，不自动接通 Research |
| 商城 | `MALL_DEMO_MODE`、`MALL_IMPORT_CATALOG` 等 | demo 不写交易；导入可能产生真实数据 |
| 留存 | 数据清理周期和保留策略 | 修改前确认注销、合并和审计要求 |
| 前端构建 | `MIXMAPP_API_BASE`、媒体 Base | release 构建须指向可信 HTTPS 服务 |

完整键名以 `.env.example` 和 `config.ts` 为准；本表不复制秘密值。

## 4. 常用命令

以下命令均在仓库根目录运行。

| 命令 | 用途 |
| --- | --- |
| `pnpm dev:api` | 启动 API 开发进程 |
| `pnpm dev:h5` | 启动 uni-app H5 开发服务 |
| `pnpm build:api` | 构建 API 到运行产物 |
| `pnpm build:h5` | 构建 H5，并执行 API Base 校验和产物后处理 |
| `pnpm build` | 执行根构建组合，具体范围见根脚本 |
| `pnpm test` | 运行仓库测试 |
| `pnpm typecheck` | TypeScript 类型检查 |
| `pnpm lint` | ESLint/仓库约定检查 |
| `pnpm verify` | 完整本地质量门禁 |
| `pnpm db:migrate` | 执行 SQL 迁移 |
| `pnpm catalog:sync` | 商品目录同步 |
| `pnpm catalog:inspect` | 商品目录只读对账 |
| `pnpm ops:health` | 运维健康检查 |
| `pnpm ops:backup` | 运维备份入口 |
| `pnpm deploy:*` | 部署相关脚本，使用前读对应脚本与运行手册 |
| `pnpm version:*` | 版本检查和写入等入口 |
| `pnpm domains:*` | 域名配置检查/生成相关入口 |

通配符表示根 `package.json` 中的一组脚本，不是 PowerShell 自动展开的单个命令。执行前查看实际脚本名和参数。

## 5. 构建矩阵

### 5.1 uni-app 目标

[apps/app/scripts/build.mjs](../../apps/app/scripts/build.mjs) 封装四种构建：

| 目标 | 输出用途 |
| --- | --- |
| H5 | 浏览器、PWA、Nginx，也供 Capacitor Android 使用 |
| 微信小程序 | 微信开发者工具和发布流程 |
| App-Plus | uni-app 原生 App 目标 |
| HarmonyOS | HarmonyOS 目标 |

H5 后处理会尝试 SEO 生成，SEO 失败不阻断 SPA 主构建。

### 5.2 根 H5 构建包装

[scripts/build-h5.mjs](../../scripts/build-h5.mjs) 额外执行：

1. 强制校验 API Base，来源为 `MIXMAPP_API_BASE` 或 `apps/mobile/api-base.json`；
2. 调用 uni-app H5 构建；
3. 复制 `public` 资源；
4. 替换 Service Worker 版本；
5. 注入 API/MEDIA Base。

### 5.3 商品 SSG

[scripts/build-ssg.mjs](../../scripts/build-ssg.mjs) 读取本地 catalog，默认 Top 500 商品，输出到 `release/ssg`。它不静态化价格，不能替代动态 API，也不等于常规 H5 SPA 构建。

## 6. 测试与质量门禁

### 6.1 `pnpm verify`

[scripts/verify.mjs](../../scripts/verify.mjs) 顺序执行：

```text
lint → typecheck → test → build:api → build:h5
```

任一步失败即停止，后续步骤不会被描述为通过。

### 6.2 测试分布

- [services/api/test](../../services/api/test)：认证、OAuth、Provider、支付、商城、目录、账号合并/注销/留存、后台、搜索、PostgreSQL integration 等。
- [packages/ids/test/ids.test.ts](../../packages/ids/test/ids.test.ts)：ID 生成与解析。

MemoryStore 测试适合业务分支和接口替身；涉及 SQL、唯一约束、事务、并发和迁移的修改，需要真实 PostgreSQL integration 测试。

### 6.3 CI 的真实数据库

[ci.yml](../../.github/workflows/ci.yml) 使用 PostgreSQL 16，并包含迁移、显式 PG integration、API/H5 构建、健康检查和微信小程序构建。不要把“单元测试通过”写成“完整 CI 等价验证”。

> 本 Wiki 的生成过程未重新执行 `pnpm install`、`pnpm test`、`pnpm verify` 或构建。上述内容描述脚本定义，不是本轮执行结果。

## 7. 常见开发任务路径

### 7.1 新增页面

1. 在 `apps/app/src/pages` 创建页面。
2. 注册 `pages.json`。
3. 在 `routes.ts` 增加唯一定义。
4. 使用 `navigation.goTo()` 跳转。
5. 复用 `mx-*` 组件和主题令牌。
6. 检查 tab、404、登录回跳和 H5 SEO 影响。

### 7.2 新增私有 API

1. contracts 定义输入和 DTO。
2. service 实现规则。
3. route 使用 `parse()` 和 `requireAuth`。
4. 前端通过 `apiRequest` 调用，继承 401 刷新。
5. 添加匿名、合法、非法输入和权限测试。

### 7.3 修改订单或优惠

1. 先阅读 [MallService](../../services/api/src/modules/mall.ts) 与订单 SQL。
2. 保持整数分/`priceLi` 单位。
3. 保持商城/特价取优、满减档位和购物车四态。
4. 验证幂等、库存补偿、部分清购物车和取消状态。
5. 分别验证 demo 与真实模式，不能互相替代。

### 7.4 新增 Provider

1. 在 adapters 定义接口实现、dev 和 disabled 行为。
2. 扩展 Config、`.env.example` 和 capability。
3. 在 app.ts 装配。
4. 业务 service 通过接口使用。
5. 测试缺配置、上游失败和真实协议边界。

## 8. 排查入口

| 现象 | 优先检查 |
| --- | --- |
| API 拒绝启动 | 数据库/Gateway 配置、是否误开内存模式、迁移错误、Provider 自检 |
| 页面有商品但不能真实下单 | CatalogSource 是否接管公开读、`MALL_DEMO_MODE`、库存、地址、订单 API |
| 重复下单 | 客户端是否传 `Idempotency-Key`、`order_requests` claim/attach/release |
| 频繁退出登录 | access/refresh 配置、refresh 哈希轮换、客户端刷新错误分类 |
| H5 请求到错误环境 | 运行时 Base、构建 Base、非 release 本地覆盖、release 清理逻辑 |
| Android 页面不更新 | 是否重新生成 H5 并同步到 Capacitor `webDir` |
| AI 助手不可用 | `/ai/chat` Provider 配置和上游错误，不要检查 Research mock |
| Research 数据不持久 | 当前实现本来就是前端 mock |
| PWA 不注册 | HTTPS、生产环境、Capacitor/localhost 排除条件 |
| Provider 返回 `PROVIDER_DISABLED` | 当前环境是否缺少完整凭据，是否误用了 disabled adapter |

## 9. 修改纪律

- 只修改任务需要的文件，不顺手整理无关代码。
- 不将 `.env`、私钥、token 或生产备份提交到仓库。
- 不用文档中的历史“已通过”替代当前分支的新鲜验证。
- 不为了通过测试绕过 schema、鉴权、支付验签或数据库 fail-fast。
- 不将 demo/mock 结果写成真实订单、真实短信、真实支付或真实研究任务。
