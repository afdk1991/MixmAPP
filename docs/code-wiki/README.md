# MixmAPP Code Wiki

> 面向开发、维护和接手人员的源码导览。本文档基于 **2026-11-28 的当前工作区快照**进行静态分析，根版本文件为 `0.0.2 / release`。工作区代码不必然等于线上已部署版本；本轮未重新执行安装、测试、构建或部署。

## 1. 项目是什么

MixmAPP 是一个以账号体系、商城、订单、收藏、AI 助手和运营管理为主要能力的 monorepo。业务界面只在 uni-app 项目中维护，Fastify 提供 HTTP API，PostgreSQL 是正式持久化路径，共享包统一前后端输入契约、DTO、领域常量与 ID 生成规则。

| 能力 | 当前实现 |
| --- | --- |
| 业务前端 | `apps/app`：uni-app + Vue 3.4 + TypeScript |
| Android 容器 | `apps/mobile`：Capacitor 7，只加载 H5 构建产物 |
| HTTP API | `services/api`：Fastify 5 + Zod + jose + pg，ESM |
| 共享契约 | `packages/contracts`：Zod schema、输入类型、DTO、领域常量 |
| ID 生成 | `packages/ids`：Snowflake、ULID、UUIDv7、Crockford Base32 账号号 |
| 数据库 | PostgreSQL；另有显式开启的 MemoryStore 和 CloudBase PG SQL Gateway |
| 商品数据工程 | `scripts/catalog` 与 `tools/*-importer`、`tools/product-enrichment` |
| 构建与质量 | pnpm scripts、ESLint、TypeScript、Node 测试、GitHub Actions |
| 生产运行 | systemd + Nginx + releases/current 原子发布；同时提供 Dockerfile |

## 2. 文档导航

建议先读架构，再按工作范围进入专题。

| 文档 | 内容 | 适合读者 |
| --- | --- | --- |
| [总体架构](./architecture.md) | 系统边界、分层、依赖方向、请求与构建链路、设计取舍 | 所有人，首先阅读 |
| [前端与移动端](./frontend.md) | 18 个页面、导航、状态、API client、主题、PWA/SEO、Capacitor | 前端、客户端开发者 |
| [后端 API 与业务模块](./backend.md) | 启动装配、路由、鉴权、关键服务、下单与支付、后台接口 | 后端开发者 |
| [数据、契约与领域规则](./data-and-contracts.md) | Store、迁移、表分组、Zod/DTO、ID、购物车与订单状态 | 全栈、数据开发者 |
| [外部集成与商品数据链路](./integrations-and-catalog.md) | OAuth、支付、短信、地图、存储、推送、AI、采集导入 | 集成与数据工程开发者 |
| [本地开发与质量验证](./development.md) | 环境准备、配置、命令、测试、构建、新增功能路径 | 日常开发者 |
| [部署、发布与运维](./deployment.md) | Nginx、systemd、Docker、CI/CD、原子发布、备份与回滚 | 发布和运维人员 |

## 3. 仓库地图

```text
MixmAPP/
├─ apps/
│  ├─ app/                  # 唯一业务 UI 源码，构建 H5/小程序/App/HarmonyOS
│  └─ mobile/               # Capacitor Android 壳，消费 app 的 H5 产物
├─ services/
│  └─ api/                  # Fastify API、业务模块、适配器、Store、测试
├─ packages/
│  ├─ contracts/            # 前后端共享 Zod schema、DTO 和领域常量
│  └─ ids/                  # ID 生成与解析
├─ infra/
│  ├─ sql/                  # 0001–0024 顺序迁移
│  ├─ nginx/                # Web/API/媒体服务配置
│  └─ systemd/              # API 生产服务单元
├─ scripts/
│  ├─ catalog/              # 双货源目录同步、断点续跑、只读对账
│  ├─ build-h5.mjs          # 带 API Base 校验与产物后处理的 H5 构建
│  ├─ build-ssg.mjs         # 独立商品 SSG 构建
│  └─ verify.mjs            # lint → typecheck → test → API/H5 build
├─ tools/                   # 货源导入、商品富化等独立工具
├─ deploy/                  # 原子发布脚本
├─ .github/workflows/       # CI、部署、Android、巡检、回滚等
└─ docs/code-wiki/          # 本 Wiki
```

Workspace 只包含 `apps/*`、`services/*`、`packages/*`，定义见 [pnpm-workspace.yaml](../../pnpm-workspace.yaml)。`tools` 和根 `scripts` 是仓库级工程能力，不应误当成运行时 workspace 包。

## 4. 五条主链路

### 4.1 页面请求

```text
页面 → api/client.ts 或领域 API 模块 → Fastify route
    → Zod parse → requireAuth（私有接口）→ modules/* → Store → PostgreSQL
    → { data } / { error } → 前端状态与视图
```

### 4.2 登录续期

```text
请求收到 401 → 合并并发刷新 → refresh token 轮换
→ 重放原请求；只有凭据失效才清理本地登录态
```

详见[前端 API client](./frontend.md#5-api-访问与登录续期)和[后端鉴权](./backend.md#5-鉴权与令牌生命周期)。

### 4.3 商城下单

```text
购物车/商品校验 → createOrder → demo 预览或真实下单
真实下单：幂等 claim → 地址快照/优惠/库存 → 落单 → attach → 部分清购物车
```

详见[下单业务](./backend.md#8-商城核心mallservice)和[领域状态](./data-and-contracts.md#7-商城领域规则)。

### 4.4 商品数据进入系统

```text
货源目录/详情采集 → 变更比对与报告 → 幂等导入
→ products / catalog_categories / 同步记录 → 公开商品读
```

商品公开读可由数据库提供；无真实数据库目录时，内嵌只读 `CatalogSource` 可以接管。详见[商品数据链路](./integrations-and-catalog.md#7-商品采集导入与富化)。

### 4.5 发布

```text
GitHub Actions 构建与验证 → release 产物 → 服务器解包
→ 数据库迁移 → current 原子切换 → systemd restart → 健康检查/失败回滚
```

详见[部署、发布与运维](./deployment.md)。

## 5. 核心源码入口

| 目的 | 入口 |
| --- | --- |
| 根脚本与依赖 | [package.json](../../package.json) |
| API 进程启动 | [services/api/src/index.ts](../../services/api/src/index.ts) |
| Fastify 依赖装配 | [services/api/src/app.ts](../../services/api/src/app.ts) |
| 配置加载 | [services/api/src/config.ts](../../services/api/src/config.ts) |
| HTTP 错误约定 | [services/api/src/lib/errors.ts](../../services/api/src/lib/errors.ts) |
| 数据库共同契约 | [services/api/src/db/types.ts](../../services/api/src/db/types.ts) |
| 前端应用入口 | [apps/app/src/main.ts](../../apps/app/src/main.ts) |
| 应用生命周期 | [apps/app/src/App.vue](../../apps/app/src/App.vue) |
| 页面注册 | [apps/app/src/pages.json](../../apps/app/src/pages.json) |
| 页面路径唯一表 | [apps/app/src/routes.ts](../../apps/app/src/routes.ts) |
| 前端请求与令牌 | [apps/app/src/api/client.ts](../../apps/app/src/api/client.ts) |
| 共享 schema/DTO | [packages/contracts/src/index.ts](../../packages/contracts/src/index.ts) |
| ID 入口 | [packages/ids/src/index.ts](../../packages/ids/src/index.ts) |
| 环境变量样例 | [.env.example](../../.env.example) |
| CI | [.github/workflows/ci.yml](../../.github/workflows/ci.yml) |

## 6. 阅读时必须保留的边界

1. **Android 壳不是第二套业务实现。** 页面和交互应修改 `apps/app`，而不是在 `apps/mobile` 复制页面。
2. **PostgreSQL 是正式持久化路径。** 未配置数据库连接且未配置 CloudBase PG Gateway 时，API 拒绝启动；只有显式 `ALLOW_MEMORY_STORE=1` 才使用内存实现。
3. **商城演示模式不是已成交。** `MALL_DEMO_MODE=on` 只返回 `DEMO-` 前缀的预览结果，不写订单、不扣库存、不清购物车、不发起支付。
4. **Deep Research 当前是前端 mock。** [research.ts](../../apps/app/src/api/research.ts) 没有对应的真实 `/ai/research` 后端；不要与真实的 `/ai/chat` 路由混淆。
5. **Provider 可用性由配置决定。** 生产缺少第三方凭据时应得到明确的 `PROVIDER_DISABLED`，不能把开发适配器或 mock 当作生产能力。
6. **两个管理面用途不同。** `/admin/*` 是 `x-admin-token` 运维接口，`/admin/console/*` 是 Cookie 会话运营后台。
7. **PWA 已在当前工作区接线。** 是否注册 Service Worker 取决于生产 HTTPS、非 Capacitor、非 localhost 等条件；旧 README 中“不构成 PWA”的描述不适用于此快照。
8. **文档不是运行验证报告。** 本 Wiki 描述代码所定义的行为，不声称本轮测试或部署已经通过。

## 7. 推荐接手顺序

1. 阅读[总体架构](./architecture.md)，确认依赖方向和运行边界。
2. 根据任务阅读[前端](./frontend.md)、[后端](./backend.md)或[数据契约](./data-and-contracts.md)。
3. 在根目录准备环境并运行最小开发链路，步骤见[本地开发](./development.md)。
4. 修改前定位最近的 route、service、Store 子接口、schema 和页面，不绕过现有分层。
5. 修改后运行针对性测试，再执行 `pnpm verify`；发布前另读[部署运维](./deployment.md)。

## 8. 文档维护约定

- 代码行为发生变化时，同步更新对应主题页；历史交付报告不是本 Wiki 的事实来源。
- 优先链接到具体源码文件和符号；行号会随代码漂移，路径与符号名更稳定。
- 新增页面时同步 `pages.json` 与 `routes.ts`；新增接口时同步 contracts、route、service、Store 和客户端。
- 文档中区分“源码已实现”“依赖配置才可用”“演示/开发能力”“尚未接入后端”四种状态。
