# 总体架构

[返回 Wiki 首页](./README.md)

## 1. 架构目标

MixmAPP 采用“一个业务前端、多类构建目标；一个 Fastify 服务、多组业务模块；一个 Store 契约、多种持久化驱动”的结构。核心目标是：

- 复用 uni-app 业务源码，不在 Android 壳中复制功能。
- 用共享 Zod schema 约束前后端输入，用 DTO 约束输出形态。
- 将 HTTP 协议处理与业务规则、第三方服务、持久化分开。
- 第三方能力可配置、可禁用、可替换，生产缺失配置时显式失败。
- 商城的公开目录读与用户私有写分离，并支持独立的数据导入链路。
- 构建、数据库迁移、健康检查和原子发布形成完整交付路径。

## 2. 系统上下文

```mermaid
flowchart LR
  subgraph Clients[客户端]
    H5[H5 / PWA]
    MP[微信小程序]
    APP[uni-app App / HarmonyOS]
    AND[Capacitor Android 壳]
  end

  subgraph Runtime[MixmAPP 运行面]
    WEB[Nginx 静态 H5 / SSG]
    API[Fastify API /api/v1]
    DB[(PostgreSQL)]
    CAT[CatalogSource 内嵌只读目录]
  end

  subgraph External[外部能力]
    AUTH[短信 / OAuth / 一键登录]
    PAY[微信支付 / 支付宝]
    MEDIA[S3 兼容存储 / 地图]
    OTHER[JPush / FCM / OpenAI 兼容服务]
    SRC[egluosi / hznzcn 货源]
  end

  H5 --> WEB
  H5 --> API
  MP --> API
  APP --> API
  AND --> H5
  API --> DB
  API -.数据库无真实目录时公开读回退.-> CAT
  API --> AUTH
  API --> PAY
  API --> MEDIA
  API --> OTHER
  SRC -->|离线采集与幂等导入| DB
```

说明：

- Nginx、systemd 是仓库定义的生产拓扑；Docker 是另一种封装方式。
- Android Capacitor 的 `webDir` 指向 `apps/app/dist/build/h5`，不是独立 HTTP 业务前端。
- `CatalogSource` 是公开商品读的数据来源选择，不是订单、用户等私有数据的通用降级存储。

## 3. 代码分层与依赖方向

```mermaid
flowchart TD
  ENTRY[index.ts 进程入口] --> APP[app.ts 应用装配]
  APP --> ROUTES[routes/* HTTP 协议层]
  ROUTES --> CONTRACTS[@mixmapp/contracts 输入校验与 DTO]
  ROUTES --> SERVICES[modules/* 业务服务]
  SERVICES --> ADAPTERS[adapters/* 第三方适配器]
  SERVICES --> STORE[db/types.ts Store 契约]
  STORE --> PG[postgres.ts PgStore]
  STORE --> MEM[memory.ts MemoryStore]
  STORE --> GW[gateway.ts CloudBasePgGateway]
  PG --> SQL[(PostgreSQL)]
  GW --> SQL
  ENTRY --> MIGRATE[migrate.ts + infra/sql]
  CLI[导入器 / CLI] --> MODULEAPI[module-api.ts]
  MODULEAPI --> APP
```

### 各层职责

| 层 | 主要文件 | 应负责 | 不应负责 |
| --- | --- | --- | --- |
| 进程入口 | `services/api/src/index.ts` | 加载配置、数据库 fail-fast、迁移、监听、定时任务、优雅退出 | 具体 HTTP 参数解析 |
| 应用装配 | `services/api/src/app.ts` | Fastify 插件、横切能力、服务实例、路由注册 | 商品或账号具体业务规则 |
| 路由 | `services/api/src/routes/*` | 请求方法/路径、Zod 校验、鉴权、调用服务、响应 | 手写 SQL、直接拼接第三方支付逻辑 |
| 业务服务 | `services/api/src/modules/*` | 事务边界、状态机、幂等、权限后的领域操作 | 依赖具体 Fastify request 对象 |
| 适配器 | `services/api/src/adapters/*` | 第三方协议、签名、开发和禁用实现 | 用户订单状态流转 |
| 持久化 | `services/api/src/db/*` | Store 契约、SQL 映射、连接、迁移、切换 | HTTP 响应格式 |
| 共享契约 | `packages/contracts` | 输入 schema、DTO、跨端常量 | Fastify/Vue 运行时依赖 |
| 前端 | `apps/app/src` | 页面、交互、会话、请求、媒体展示 | 复制后端优惠和库存规则 |

### 依赖原则

1. route 依赖 service 和 contracts，service 不反向依赖 route。
2. service 依赖 `Store` 接口，不直接依赖某个数据库驱动。
3. 业务规则应在 service 中收敛，前端只做展示和基础输入反馈。
4. CLI/导入器通过 [module-api.ts](../../services/api/src/module-api.ts) 复用应用装配和 `MallService`，避免第二份导入规则。
5. `@mixmapp/ids` 提供 ID 算法；数据库与服务决定何时生成、保存哪一种 ID。

## 4. 进程启动与请求生命周期

### 4.1 API 启动

[index.ts](../../services/api/src/index.ts) 的 `main()` 依次承担：

1. 加载环境变量与 `Config`。
2. 输出 Provider 能力自检信息。
3. 校验数据库配置；无正式连接且未显式允许内存模式时终止。
4. 创建数据库连接与 `StoreSwitcher`。
5. 执行 `infra/sql/*.sql` 迁移。
6. 调用 `buildApp(deps)` 装配 Fastify。
7. 监听端口并注册优雅退出。
8. 视配置导入商城目录，启动过期订单扫描和数据留存清理两个独立定时器。

因此，健康实例不仅意味着 HTTP 端口打开，还意味着配置、Store 和迁移初始化已经通过。`/healthz` 与 `/readyz` 的用途见[部署运维](./deployment.md#6-健康检查巡检与备份)。

### 4.2 普通 API 请求

```mermaid
sequenceDiagram
  participant C as 前端 apiRequest
  participant F as Fastify app.ts
  participant R as routes/*
  participant A as requireAuth
  participant S as modules/*
  participant D as Store

  C->>F: HTTP + requestId + 可选 Bearer
  F->>F: 日志脱敏 / CORS / 安全头 / 限流
  F->>R: /api/v1 路由匹配
  R->>R: Zod parse（失败为 422）
  opt 私有接口
    R->>A: 校验 HS256 access token
    A-->>R: request.userId + x-account-no
  end
  R->>S: 调用领域方法
  S->>D: Store 操作
  D-->>S: 持久化结果
  S-->>R: DTO 所需数据
  R-->>C: { data: ... }
```

异常由统一错误处理器转换为：

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "可读说明",
    "requestId": "请求关联 ID",
    "details": "可选校验细节"
  }
}
```

成功响应为 `{ "data": ... }`。客户端不应绕过该包装直接猜测响应体。

### 4.3 横切能力

[app.ts](../../services/api/src/app.ts) 集中配置：

- request ID 和脱敏日志；
- 仅信任回环代理；
- 默认 2MB 请求体、25MB 上传 parser，以及支付宝表单 parser；
- CORS 和安全响应头；
- 固定窗口单 IP 限流；
- 健康检查和明确列举的公开 GET 放行；
- `/api/v1` 业务路由，以及本地存储模式下的 `/media/*`。

限流放行不是“整个 `/mall` 都匿名开放”，公开范围以代码中明确列举的 GET 为准。

## 5. 前端运行与构建拓扑

```mermaid
flowchart LR
  SRC[apps/app/src] --> H5[uni-app H5 构建]
  SRC --> MP[微信小程序构建]
  SRC --> APP[App-Plus 构建]
  SRC --> HARM[HarmonyOS 构建]
  H5 --> WRAP[scripts/build-h5.mjs 后处理]
  WRAP --> PWA[manifest + 条件式 Service Worker]
  WRAP --> CAP[apps/mobile webDir]
  WRAP --> NGINX[Nginx 静态站点]
  SRC --> SSG[scripts/build-ssg.mjs 商品静态页]
```

- [main.ts](../../apps/app/src/main.ts) 使用 `createSSRApp`，H5 额外安装 SEO、主题、备案页脚和滚动按钮。
- [App.vue](../../apps/app/src/App.vue) 负责启动恢复 session、记录冷启动信息、可选隐私启动门禁和 404 兜底。
- 根 [build-h5.mjs](../../scripts/build-h5.mjs) 在构建前强制校验 API Base，在构建后复制静态资源、替换 SW 版本并注入 API/MEDIA Base。
- [build-ssg.mjs](../../scripts/build-ssg.mjs) 是独立 SSG 流程，默认选择 Top 500 商品，不静态化价格；它不是普通 SPA 构建的隐式替代品。

## 6. 数据架构

### Store 双语义

“Store”在本仓库主要指后端持久化接口，不是 Vue 状态库：

- [db/types.ts](../../services/api/src/db/types.ts) 定义用户、挑战、绑定、令牌、设备、支付、商城、收藏、合并和后台等子接口。
- [postgres.ts](../../services/api/src/db/postgres.ts) 的 `PgStore` 使用手写 SQL 映射，不依赖 ORM。
- [memory.ts](../../services/api/src/db/memory.ts) 提供显式开发/测试实现。
- [gateway.ts](../../services/api/src/db/gateway.ts) 通过 CloudBase `public.mix_exec` SQL 桥访问 PostgreSQL。
- [switchable.ts](../../services/api/src/db/switchable.ts) 用稳定 Proxy 保持业务服务引用不变。

前端 `stores/` 则是少量基于 `reactive`、`ref` 和 `computed` 的轻量状态模块，不是 Pinia。

### 热切换

```text
创建新连接 → ping 新 Store → 原子替换 Proxy 内指针 → 关闭旧连接
```

切换期间业务服务无需重建。详细约束见[数据与契约](./data-and-contracts.md#3-store-持久化抽象)。

## 7. 关键设计取舍

| 设计 | 收益 | 需要承担的约束 |
| --- | --- | --- |
| uni-app 唯一业务源码 | H5、小程序、App、HarmonyOS 复用 | 修改需考虑多端 API 和样式差异 |
| Capacitor 只作 Android 壳 | 避免双前端漂移 | H5 构建和 API Base 必须先正确 |
| Zod contracts 共享 | 前后端输入语义一致 | 修改输入需同步客户端、route 和测试 |
| 手写 SQL + Store 接口 | SQL 可控、测试替身清晰 | 新字段需要显式维护映射和迁移 |
| 适配器 + capability snapshot | 第三方能力可观测、可替换 | 不能把 dev/mock 当生产成功 |
| 商城 demo 与真实下单分支 | 展示环境不产生交易副作用 | 验收必须检查 `demo` 和订单号前缀 |
| 整数分 + `priceLi` | 金额确定、保留精确单价 | 展示与计算必须明确单位 |
| 目录同步独立 CLI | 可断点续跑、对账、节流 | 数据导入不等于普通用户 HTTP 请求 |
| SSG 不固化价格 | 商品内容利于收录，动态价格仍由 API 决定 | 页面需要处理静态内容与动态状态衔接 |

## 8. 安全与可靠性边界

- access token 是 HS256 Bearer JWT；refresh token 只以 SHA-256 哈希入库并支持轮换、吊销和设备关联。
- OAuth state 一次性存库并原子 claim，回跳地址必须经过白名单校验。
- 支付通知需要验签并核对 appid、商户、渠道和金额，不能只相信回调中的成功标志。
- 真实下单用 `Idempotency-Key` 防止重复提交，并在库存/落单失败时执行补偿。
- 运营后台写操作除了 Cookie 会话，还要求 `x-mixm-console: 1`；后台响应禁止缓存。
- 本地 release 前端会清理旧的本地 API Base 覆盖，防止同一构建被改向未知服务。
- 生产 Provider 缺配置时明确拒绝，不能以伪成功掩盖故障。

## 9. 进一步阅读

- 页面、请求刷新、PWA 与 Android：[前端与移动端](./frontend.md)
- `AuthService`、`MallService`、`PayService` 与路由：[后端 API](./backend.md)
- 数据模型、状态机和 ID：[数据与契约](./data-and-contracts.md)
- Provider 与目录同步：[外部集成与商品数据](./integrations-and-catalog.md)
- 本地启动与质量门禁：[开发运行](./development.md)
