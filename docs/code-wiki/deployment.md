# 部署、发布与运维

[返回 Wiki 首页](./README.md)

## 1. 生产拓扑

仓库定义的主要生产形态为 Nginx + Fastify + PostgreSQL，API 由 systemd 管理，H5/SSG 作为静态产物发布。

```mermaid
flowchart LR
  U[浏览器 / Android H5] --> N[Nginx]
  N -->|静态页面与 SEO 产物| H[H5 / SSG files]
  N -->|/api 反向代理| A[Fastify /opt/mixmapp/current/dist/index.js]
  N -->|媒体域名| M[媒体 / 对象存储]
  A --> D[(PostgreSQL)]
  A --> X[短信/OAuth/支付/地图/存储/推送/AI]
  S[systemd mixmapp-api.service] --> A
  R[releases/current 原子切换] --> A
  O[巡检与备份] --> A
  O --> D
```

当前 Android 默认 API 为 `https://api.mixm.top/mixmapp/api/v1`，媒体 Base 为 `https://img.mixm.top`，见 [apps/mobile/api-base.json](../../apps/mobile/api-base.json)。具体公开 Web 域名和 Nginx server 配置以当前部署配置为准。

## 2. 生产文件与服务

### 2.1 API 进程

[infra/systemd/mixmapp-api.service](../../infra/systemd/mixmapp-api.service) 定义：

| 项目 | 约定 |
| --- | --- |
| 工作目录/代码 | `/opt/mixmapp/current` |
| 启动入口 | `/opt/mixmapp/current/dist/index.js` |
| 环境文件 | `/etc/mixmapp/api.env` |
| 进程管理 | systemd restart、运行用户、加固与日志配置 |

`current` 指向某次 release。不要直接在 `current` 中手工改 JS 或环境文件后认为完成正式发布；代码应通过产物和原子切换更新，环境变更应受控并可审计。

### 2.2 Nginx

[infra/nginx](../../infra/nginx) 中的配置承担：

- H5/静态资源服务；
- API 反向代理；
- 媒体域名与静态媒体服务；
- HTTPS 和对应域名的入口。

PWA 注册依赖生产 HTTPS。API、媒体和静态导航有不同缓存边界，不应给 API 或媒体盲目配置长期 immutable 缓存。

## 3. 发布产物

部署工作流产生或消费：

| 产物 | 内容 |
| --- | --- |
| API 包 | 编译后的 `dist`、生产依赖、迁移和运行所需文件 |
| H5 包 | uni-app H5、manifest、Service Worker、SEO 后处理结果 |
| catalog 包（可选） | 发布需要的目录数据 |
| SSG 产物 | 独立脚本输出到 `release/ssg`，默认 Top 500 商品且不固化价格 |

构建前会检查版本和域名/API Base。H5 与 Android 共用业务产物，但它们的发布动作不同：Web 更新不会自动更新用户已经安装的原生包。

## 4. CI 与工作流

### 4.1 主 CI

[.github/workflows/ci.yml](../../.github/workflows/ci.yml) 触发于：

- push 到 `main`、`develop`；
- push `v*` tag；
- 面向 `main` 的 pull request。

主要阶段：

```text
版本/域名检查
→ lint
→ typecheck
→ PostgreSQL 16 迁移
→ test
→ 显式 PG integration
→ API/H5 构建
→ readyz / healthz / meta 健康与元信息检查
→ 微信小程序构建
→ artifact
```

CI 使用 Node 22。它不仅运行 MemoryStore 单元测试，也验证真实数据库和构建链路。

### 4.2 部署

[.github/workflows/deploy.yml](../../.github/workflows/deploy.yml) 在 `main` push 或手动触发时运行，分为 build 与 api 等阶段：

1. 构建 API、H5 和可选 catalog 包；
2. 具备 SSH secrets 时执行远端发布；
3. 缺少部署 secrets 时明确跳过部署，而不是假装成功；
4. 发布后执行版本断言，以及可选健康/目录验收。

### 4.3 夜间巡检

[.github/workflows/ops-nightly.yml](../../.github/workflows/ops-nightly.yml) 计划为每天 UTC 18:20，即北京时间 02:20：

- 远端健康巡检；
- 远端备份；
- 缺少变量或凭据时跳过相应动作。

### 4.4 其他专用工作流

| 文件 | 用途入口 |
| --- | --- |
| [android.yml](../../.github/workflows/android.yml) | Android 专用构建/发布流程 |
| [rollback.yml](../../.github/workflows/rollback.yml) | 回滚专用入口 |
| [image.yml](../../.github/workflows/image.yml) | 镜像相关流程 |
| [pages.yml](../../.github/workflows/pages.yml) | Pages 发布流程 |

使用这些工作流前应阅读当前文件中的触发条件、输入、 secrets 和产物，不应根据文件名推断已经具备所有凭据或环境。

## 5. 原子发布

[deploy/atomic-release.sh](../../deploy/atomic-release.sh) 是核心发布脚本。其流程可概括为：

```mermaid
flowchart TD
  U[上传并解包到新 releases 目录] --> V[校验 API/H5 等产物]
  V --> M[执行数据库迁移]
  M --> C[原子切换 current]
  C --> R[systemd restart]
  R --> H[healthz 检查]
  H -->|成功| D[保留新版本]
  H -->|失败| B[恢复旧 current / 回滚服务]
```

关键性质：

- 新版本先落在独立 release，不覆盖正在运行的目录。
- 产物校验和迁移发生在切换前后流程中的明确阶段。
- `current` 原子切换避免半新半旧代码。
- 重启后必须做健康检查。
- 失败路径有回滚逻辑。

数据库迁移可能与旧代码回滚存在兼容性约束。发布破坏性 schema 变更前必须设计向前/向后兼容步骤，不能假设“切回旧 current”就能撤销数据变化。

## 6. 健康检查、巡检与备份

### 6.1 健康端点

| 端点 | 用途 |
| --- | --- |
| `/healthz` | 基础存活/健康检查，发布脚本和容器会使用 |
| `/readyz` | 就绪检查，CI、Docker HEALTHCHECK 等使用 |
| meta 端点 | 版本和运行元信息验收，具体路径以 route 为准 |

健康检查通过只说明当时检查的实例和依赖满足端点条件，不代表所有第三方 Provider 已完成真实业务验收。

### 6.2 巡检

根 `ops:health` 和 nightly workflow 是自动巡检入口。巡检应关注：

- HTTP 状态与响应结构；
- 版本是否符合发布预期；
- 数据库/Store ready 状态；
- 关键域名和 TLS；
- 必要时的目录验收。

### 6.3 备份

根 `ops:backup` 和 nightly workflow 提供备份入口。备份有效性不仅取决于命令退出码，还应检查：

- 备份文件实际生成并传输到目标位置；
- 保留周期和容量；
- 敏感数据访问权限；
- 定期进行恢复演练；
- 恢复后迁移版本与代码版本兼容。

## 7. Docker 运行方式

根 [Dockerfile](../../Dockerfile) 使用多阶段 `node:22-alpine`：

1. 安装/构建 workspace；
2. 通过 pnpm deploy 提取独立生产依赖；
3. 运行 API 产物；
4. 暴露 8080；
5. 以 `/readyz` 配置 HEALTHCHECK。

容器运行仍需从环境注入数据库、JWT 和 Provider 配置。镜像中包含代码不等于包含可用数据库或生产秘密；正式持久化仍是 PostgreSQL/Gateway，MemoryStore 只能显式用于特定非生产场景。

## 8. 回滚

回滚要区分三层：

| 层 | 回滚对象 | 主要风险 |
| --- | --- | --- |
| API/H5 代码 | `current` 指向旧 release、重启服务、恢复静态产物 | 新旧数据库契约兼容 |
| 配置 | 恢复 `/etc/mixmapp/api.env` 或部署变量 | 秘密、域名和 Provider 组合 |
| 数据 | 备份恢复或补偿迁移 | 可能丢失新数据，不能默认自动执行 |

优先使用受控 release/rollback workflow。数据库回滚不能简单跟随代码回滚；涉及支付、订单和账号合并时尤其需要保留审计并评估数据一致性。

## 9. 发布前检查清单

1. 当前分支和工作区是否就是准备发布的源码？
2. `version.json`、API/H5 产物版本和域名检查是否一致？
3. `MIXMAPP_API_BASE`、媒体 Base 是否为可信生产 HTTPS 地址？
4. `MALL_DEMO_MODE` 是否符合本次环境意图？
5. 数据库/Gateway、JWT、Snowflake worker 和 Provider 配置是否完整？
6. 新迁移是否在 PostgreSQL 上验证，并考虑旧版本回滚兼容？
7. `pnpm verify` 与 CI 是否新鲜通过，而非引用历史报告？
8. 商品导入是否确需随发布执行，是否可能产生真实数据变更？
9. 备份是否成功且可恢复？
10. 健康、版本和必要业务验收是否安排？
11. Research mock、开发 Provider 和 CatalogSource 快照是否被误当作生产能力？
12. 回滚目标和数据兼容方案是否明确？

## 10. 发布后核对

- `current` 指向预期 release；
- systemd 服务稳定，无持续重启；
- `/healthz`、`/readyz` 和版本元信息正确；
- H5 静态资源、SW 版本和 API Base 正确；
- 匿名与登录商品读符合预期；
- 若验收真实下单，确认不是 `DEMO-` 单，并检查订单、库存、幂等和购物车副作用；
- 支付只在受控测试/真实流程中核对服务端通知，不以前端回跳代替；
- 日志无敏感信息泄漏；
- 夜间巡检和备份配置仍有效。

> 本 Wiki 未执行部署、远端健康检查、备份或回滚。本章是对仓库脚本和服务配置的源码说明。
