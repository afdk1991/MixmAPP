# 57 · 纯免费 Cloudflare 迁移方案：放弃到期 CVM 后的承接路线（2026-12-03）

> **本轮定位**：旧生产实例腾讯云 CVM `115.159.159.11` 已到期不续费、停机不可达（22/80/443/8080/3306 TCP 全不通，ICMP 通属主机残留）。用户决策：**不再续费该主机，用 Cloudflare 免费组件重新托管上线**。本文盘点现状资产与后端耦合，给出分阶段、可落地的免费迁移路线，标注免费额度边界、方言差异与被凭据/账号阻断的事项。
> **口径约束**：不伪造第三方真实联调（支付/短信/地图/推送/AI/OAuth 缺凭据继续保持 `off / dev / console` 保守口径）；不改公共契约、不破坏既有门禁；生产运行时数据本地无副本，新库从零开始。
> **结论先行**：
> 1. **纯静态只读站点（首页/分类/商品列表/详情/规格/评论只读）可在 Cloudflare 免费层完整落地**：H5 产物 → Pages，目录快照 → R2 / 静态 JSON，商品图 → R2 公开桶。
> 2. **完整交易链路（注册登录、购物车、下单、收藏、写评论、账号合并/注销）在免费层复刻属于大工程**：现有后端是 Fastify + PostgreSQL，`Store` 接口 100+ 方法，PG 方言深度耦合；迁 Workers + D1 需要新写一套 SQLite 驱动并把应用打包到 Workers 运行时，不是配置迁移。
> 3. **当前被阻断的环节**：本地与 GitHub Secrets 均无 `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`，无法创建 Pages 项目、绑定 R2/D1/KV 或发布；自定义域 `mixm.top`（主）与 `laal.top`（第二接入域/别名）的 DNS 现仍指向旧 IP，需在域名侧改接 Cloudflare。

---

## 1. 背景与现状排查结论

| 项 | 实测/基线 | 说明 |
| --- | --- | --- |
| 旧 CVM IP | `115.159.159.11`（腾讯云段） | 到期不续费，停机/回收中 |
| 端口探测 | 22 / 80 / 443 / 8080 / 3306 全 False，复测两次一致 | 主机不可 SSH、不可 HTTP 自救 |
| DNS 现状 | `api / www / mixm.top / img / cloud / gray / preview / test` 子域 A 记录仍指向 `115.159.159.11` | 主机回收后记录失效，需改接新托管 |
| 最近 CI | GitHub Actions 全 success；`ops-nightly` 12-02 15:08 `healthz` 仍 200，故障发生在其后 | 非代码/流水线问题 |
| 旧生产基线 | `https://api.mixm.top/mixmapp/api/v1/healthz` → `{"status":"ok"}`；`meta.version=0.0.2`、`env=production`、`mall.demoMode=false`；第三方 `ai=disabled`、`sms=console`、`map=dev`、`push=dev`、`wechatPay=off`、`alipay=off` | 停机前快照，新环境沿用保守降级口径 |
| 本地通道 | 无 SSH 私钥、无云端控制台凭据、无生产库连接串 | 无法从本地回连旧机导出数据 |

---

## 2. 资产盘点：本地可恢复 vs 仅存旧机（已不可取回）

### 2.1 本地/仓库已有的可恢复资产

| 资产 | 位置 | 规模（本轮实测） | 迁 CF 用途 |
| --- | --- | --- | --- |
| 全部源码与契约 | 仓库 `apps/app`、`services/api`、`packages/contracts` | API 源码 57 文件 / 15,881 行 | 复用前端与只读层逻辑 |
| 建表迁移链 | `infra/sql/0001–0026` | 26 个幂等脚本 | D1 schema 映射蓝本（需改 SQLite 方言） |
| 商品目录快照 | `release/prod-catalog/catalog.json` | **15,045** 商品、7 个一级分类节点 | 阶段 1 只读数据源（静态 JSON / R2） |
| 商品图片 | `release/prod-catalog/products/` | **1,096** 张、**76.2 MB**；`images-manifest.json` 在册 | 批量上传 R2 公开桶 |
| 部署/运维脚本 | `scripts/`、`deploy/`、`infra/nginx`、`infra/systemd` | 含 `deploy-static.mjs`（wrangler pages deploy 预留通路） | Pages 发布与路由蓝本 |
| Android 签名 | `.secrets/release.keystore`、`keystore.properties` | 2,762 字节 keystore | App 端不受托管迁移影响，保留 |
| 历史文档 | `docs/07 / 08 / 24 / 50 / 56` 等 | 既有 CF 接线核查口径 | 复用凭据清单与 CNAME 结论 |

### 2.2 仅存于旧 CVM、本地无副本（新库从零，不可恢复）

| 数据 | 旧机位置 | 现状 |
| --- | --- | --- |
| 生产 PG 运行时数据 | 数据库实例 | 用户/订单/支付/评论/收藏/地址/会话/OAuth 绑定/注销与合并记录，**本地无 `.sql.gz/.dump/.backup/.pgdump` 导出** |
| 本机滚动备份 | `/var/lib/mixmapp/backups`（pg_dump gzip，保留 14 天） | 未异地上传，随主机回收 |
| 服务环境 | `/etc/mixmapp/api.env` | `DATABASE_URL`、`JWT_SECRET`、第三方凭据、`ADMIN_TOKEN` 均在旧机，本地无副本 |

> **唯一数据抢救窗口**（若后续改口）：需在腾讯云控制台短期续费/打快照后用 WebShell 导出 pg_dump；本地无任何通道可直连。当前决策按"放弃旧数据"推进。新环境的 `JWT_SECRET`、`ADMIN_TOKEN` 需重新生成，不得沿用旧机猜测值。

---

## 3. Cloudflare 免费组件对照与承接面

额度以 Cloudflare 官方文档当期为准（来源见 §9）；下表数值为免费档公开口径，落地前需在控制台复核当前限额。

| CF 免费组件 | 承接的现状能力 | 改造量 | 免费额度（公开口径） | 关键限制 |
| --- | --- | --- | --- | --- |
| **Pages** | H5 静态产物托管、全球 CDN、自动 HTTPS、自定义域；可挂 Pages Functions（只读 API / 同源 `/api/v1`） | 小：仓库已预留 `deploy-static.mjs` wrangler 通路；需补 SPA `_redirects` 回退 | 静态托管免费；站点数/带宽不限（免费档） | Functions 受 Workers 免费请求额约束 |
| **R2** | 商品图片对象存储；目录快照 JSON；替代旧 `img.mixm.top` 磁盘/媒体 CDN | 中：新增 R2 桶 + 批量上传脚本；前端媒体基址改 R2 公开域 | 标准存储 **10 GB-month**；出站到 Cloudflare 网络免费；操作次数以官方当期为准 | 对象 key 规划需稳定（商品图按 `<sha1>-480.jpg` 档位映射） |
| **KV** | 小体量配置、运营位、推荐分类、会话/令牌缓存（阶段 2 可选） | 中 | 读 **100,000/天**；写/删/列 **1,000/天**；存储 **1 GB** | 写限额低，不适合放目录快照或高频写；最终一致 |
| **Workers / Pages Functions** | 只读 API（阶段 1）；交易后端（阶段 2，可选） | 阶段 1 小–中；阶段 2 **大** | **100,000 请求/天**；免费脚本数 ≤100；CPU 时间受单请求上限约束 | 无常驻进程、无 WebSocket 长连；V8 隔离环境；无本地文件系统 |
| **D1** | 阶段 2 的关系型库：账号/会话/购物车/订单/收藏/评论/地址/合并审计 | 大：新写 D1 驱动 | 数据库 **≤10 个/账号**；单库 **≤500 MB**；账号总存储 **≤5 GB**；单次 Worker 调用 **≤50** 读子请求 | SQLite 方言；单写者串行；无 PG JSONB / LISTEN/NOTIFY / GIN 索引；FTS5 不打包；不能直接导入 PG dump |

### 3.1 商品目录为何不进 D1

15,045 条目录 + 规格文本体量远超 D1 免费单库 500 MB 的合理边界，且目录以只读为主。**目录快照放 R2（或随 Pages 静态 JSON），D1 只存用户生成内容**（账号、会话、购物车、订单、收藏、评论、地址、合并记录），量级小，500 MB 充裕。

---

## 4. 后端耦合度实测（判断 Workers/D1 复刻成本）

### 4.1 现有存储抽象

`services/api/src/db/` 已存在统一 `Store` 接口（`types.ts`，872 行），两个实现：

- `memory.ts`（1,245 行，内存驱动，本地/演示用）
- `postgres.ts`（2,533 行，PG 驱动）
- `switchable.ts`（89 行，Proxy 热切换代理）

`Store` 覆盖模块（方法合计 100+）：

`users` / `accountChallenges` / `accountDeletion` / `bindings` / `oauthStates` / `refreshTokens` / `userDevices` / `smsCodes` / `payments` / `pushTokens` /
`mall.products` / `mall.carts` / `mall.addresses` / `mall.manjianTiers` / `mall.orders` / `mall.orderRequests` / `mall.favorites` / `mall.comments` /
`merges` / `admin`（概览计数、商品/订单/用户检索、会话视图、收藏夹汇总、满减档位、审计日志）。

> 架构上存在"补第三个 D1 实现"的抽象空间，但接口面很大，且服务层（`modules/auth.ts` 30KB、`mall.ts` 72KB、`account-merge.ts` 15KB、`admin-console.ts` 19KB 等）直接持有这些方法。

### 4.2 PostgreSQL 方言依赖计数（本轮实测）

| 位置 | 特征 | 计数 | 迁 D1 需改写 |
| --- | --- | --- | --- |
| `postgres.ts` | `$n` 协议占位符 | 446 | 改为 SQLite/D1 绑定参数风格 |
| `postgres.ts` | `::` 类型强转 | 43 | 去掉强转，类型适配移到应用层 |
| `postgres.ts` | `array_agg` | 2 | 改为应用层聚合 |
| `postgres.ts` | `jsonb` 引用 | 5 | 改为 JSON1 函数 / TEXT 存 JSON |
| 迁移 SQL | `jsonb` 列 | 50 | 改 TEXT + `json_extract` 取值 |
| 迁移 SQL | `timestamptz` | 65 | 改 TEXT(ISO8601) 或 INTEGER 毫秒时间戳 |
| 迁移 SQL | `gin` 索引 | 13 | 去掉（JSON/全文检索移到应用层或 KV） |
| 迁移 SQL | `uuid` 类型 | 2 | 改 TEXT（现有 id 本就是字符串 snowflake/ulid/uuidV7） |

### 4.3 复刻成本判断

- **可直接复用**：Zod 契约与 DTO 形状、前端请求封装（`apps/app/src/api/client.ts`）、`CatalogSource` 只读目录层（纯内存筛选，见 §5.2）、价格/库存/优惠/幂等/库存回滚等领域规则（以 MemoryStore 单测与 PG 集成测试为口径基准）。
- **必须新写**：D1 驱动实现整套 `Store` 接口；Workers 运行时入口（替代 Fastify 服务端）；JWT 改用 WebCrypto；会话/令牌/验证码/订单幂等在 D1 上的并发与原子语义；后台审计与合并审计落地。
- **方言风险点**：部分唯一索引（默认收藏夹/唯一绑定）、条件状态流转的并发安全、订单条目与主单的事务一致性、注销级联脱敏——这些在 PG 靠索引/事务函数保证，D1 单写者 + 应用层补偿需要重新验证。

---

## 5. 分阶段路线

### 阶段 1 · 纯静态只读上线（免费、本地可准备，推荐先落地）

**目标**：公开可读的商品站点上线 Pages，写链路降级为演示/未开通，第三方入口按现状隐藏。

**承接映射**：

| 能力 | 落地方式 |
| --- | --- |
| H5 前端 | `pnpm build:h5` → Pages 项目；复用 `deploy-static.mjs` 的注入与发布逻辑 |
| 目录公开读（列表/详情/分类树/规格候选/首页推荐分类/广告位/评论只读） | 方案 A（推荐）：Pages Functions 只读层读 R2/静态 JSON，按现有 DTO 形状返回，前端 `API_BASE` 同源指向 `/api/v1`，前端改动最小；方案 B：前端直连静态 JSON，需改数据源适配层 |
| 商品图片 | R2 公开桶，按 `images-manifest.json` 批量上传；前端 `__MIXMAPP_MEDIA_BASE__` 指向 R2 公开域 |
| SEO / SSG | 复用 `build-ssg.mjs` 预渲染首页/分类/Top N 详情；媒体域从旧 `img.mixm.top` 改为 R2 域；`MIXMAPP_SITE_BASE` 配正式域 |
| 写链路（登录/加购/下单/收藏/写评论/地址/后台） | 阶段 1 不开放真实写；前端按 `meta.thirdParty` / `isDemoOrderMode()` 保守降级，入口隐藏或提示"演示环境暂未开通" |

**阶段 1 改造点清单（本地可先做）**：

1. **Pages 路由回退**：新增 `_redirects`（SPA history 回退到 `/index.html`，蓝本为旧 nginx `try_files`）；静态资源与函数路径不被回退吞掉。
2. **只读 Functions 目录源**：把 `modules/catalog-source.ts` 的索引/筛选/分类/规格逻辑移植为 Pages Functions（`functions/api/v1/...`），数据源从 `fs.readFileSync` 改为读 R2 对象或随包静态 JSON；输出 DTO 对齐 `packages/contracts`。
3. **R2 上传脚本**：新增脚本读取 `images-manifest.json` + `products/`，按稳定 key 上传 R2，回填公开域；保留 480/960 缩略档位映射口径（旧图本地未预生成缩略图时，R2 层或前端兜底回退原图）。
4. **前端基址注入**：发布时注入 `window.__MIXMAPP_API_BASE__`（同源 `/api/v1` 或 Functions 绝对域）与 `window.__MIXMAPP_MEDIA_BASE__`（R2 公开域）；`deploy-static.mjs` 现有"API 源必须绝对地址 + `/api/v1` 后缀"校验在同源函数场景需放宽为支持相对路径。
5. **meta 降级**：只读层 `/meta` 返回保守 `thirdParty` 快照与 `mall.demoMode=true`；未开放的写接口统一返回未开通口径，不报错破页。
6. **目录快照裁剪**：15,045 条全量 JSON 较大，可按列表/详情/分类/规格拆成若干分片对象（首屏分类 + 热门商品 + 分页切片），避免单次请求拉全量。

#### 阶段 1 落地状态（2026-12-03，代码骨架已闭环并推双远端 `33cf4ee`）

**已落地的工程件**（源码入库；组装产物 `deploy/cf/_site/`、wrangler 缓存 `.wrangler/` 已 gitignore）：

| 件 | 路径 | 说明 |
| --- | --- | --- |
| 只读 Functions | `deploy/cf/functions/api/v1/` | `meta`/`healthz`/`mall/products`/`products/summary`/`products/:id`/`categories`/`specs`/`home/ggs`/`home/rcs`/`mall/comments`，响应形状逐项对齐后端公开读契约 |
| 边缘目录库 / 搜索归一 | `deploy/cf/functions/_lib/` | `catalog.js`（分片适配查询/过滤/排序/分类/规格/推荐）、`search.js`（归一/分词/分类/匹配，移植自 `services/api/src/lib/search.ts`）、`http.js`（响应/分页/查询解析） |
| 目录分片预编译 | `scripts/cf/prepare-catalog.mjs` | 快照 → `data/meta.json` + `index.json`（卡片索引）+ `products/<code>.json`（完整 DTO 分片） |
| 站点组装 / 发布 / R2 上传 | `scripts/cf/build-pages.mjs`、`deploy-pages.mjs`、`upload-r2.mjs` | 组装 `_site`、缺凭据 SKIP 发布、R2 图片批量上传草案 |
| Pages 配置 / 回退 | `deploy/cf/wrangler.toml`、`_redirects` | 静态目录 `_site`、Functions 自动识别；SPA history 回退，静态资产与函数路径优先 |
| CI 草案 | `.github/workflows/cf-pages.yml` | push/dispatch 触发；缺快照或缺 CF 凭据均 SKIP 不染红 |
| 命令 | `package.json` | `cf:prepare` / `cf:build` / `cf:dev` / `cf:deploy` / `cf:upload-r2` |

**本地真机验证（`wrangler pages dev`）结论**：15,045 条与分类计数一致；列表/分页/关键词/分类过滤 200；详情取片完整 DTO，不存在 404；分类/规格/推荐/广告位/评论 200 空兜底；静态 data、首页 HTML、静态资源 200，API 基址已注入同源 `/api/v1`。`repo-lint`、`typecheck` 全绿。

**分片体积优化结论**：卡片索引 `specs` 仅保留过滤/展示白名单键（规格/标准/等级/材质/牙别/表面处理/品牌），包装/库存状态/千支面价/折扣等只留详情分片；`index.json` 由 14.10 MB 裁到 12.61 MB，详情分片 20.07 MB 不变。搜索索引行仍纳入完整规格键值，保持与后端搜索口径一致。遗留大头：`_search.text` 约 3.7 MB，阶段 2 再评估分词倒排或索引外置。

**仍阻断在外部凭据**（本机无、无法代跑）：CF 账号与 `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`/`CF_PAGES_PROJECT`；R2 建桶后传 1,096 张商品图（76.2 MB）；自定义域 NS 委派或子域 CNAME（旧子域 A 记录仍指到期 CVM `115.159.159.11`）。

### 阶段 2 · 免费后端补交易（Workers + D1，大工程，可选）

**前提**：阶段 1 只读站点稳定；确认需要在免费层开放注册/下单/收藏等真实写状态。

1. **D1 schema**：从 `infra/sql/0001–0026` 映射为 SQLite DDL（类型/索引/约束改写，见 §4.2）；用 `wrangler d1 migrations` 顺序执行。
2. **D1 驱动**：实现第三套 `Store` 驱动；先覆盖用户/会话/购物车/订单/收藏/评论/地址，再补合并/注销/后台审计。
3. **Workers 入口**：Fastify 路由层打包为 Workers/Pages Functions 处理器；JWT 用 WebCrypto；限流/幂等/库存扣减/状态流转在 D1 单写者语义下重新验证。
4. **目录仍留 R2**：商品主数据不进 D1；D1 只存用户生成内容与运营上下架标记。
5. **回归基线**：以现有 MemoryStore 单测 + PG 集成测试口径为准补齐 D1 驱动测试；门禁（lint/typecheck/test/build）保持全绿。

### 阶段 3 · 渠道与上架（延续现有边界）

- 支付（微信/支付宝）、短信、地图、推送、AI、OAuth：**无免费真实渠道可接**，继续占位 `off/dev/console`；后续有商户凭据再按现有 adapter 接入。
- Android AAB：签名 keystore 保留，上架商店/过审核是独立边界，不受 Web 托管迁移影响。
- 研究页本地 mock 占位保持现状。

---

## 6. 域名与 DNS 接线

现状：`mixm.top` 及子域 A 记录仍指向旧 `115.159.159.11`（域名 DNS 在 DNSPod 侧管理）。

| 阶段 | 接线方式 | 说明 |
| --- | --- | --- |
| 阶段 1 上线 Pages | 二选一：① **NS 委派**：`mixm.top` NS 改到 Cloudflare 分配的 nameserver，全站走 CF 代理；② **CNAME**：`www` 等子域 CNAME 到 `<pages-project>.pages.dev`，Pages 控制台添加自定义域并通过校验 | 裸域 `mixm.top` 若不走 NS 委派，需用平台根域兜底记录；旧 `api/img/cloud/gray/preview/test` vhost 在阶段 1 无对应后端，先不解析或指向 Pages 占位 |
| 阶段 2 接 Workers | `api.mixm.top`（或同源 `/api/v1` 路由）绑定到 Workers/Functions；CORS 白名单加入 Pages 域 | 现有 adapter/路由以旧 nginx 反代 `/mixmapp/` 为蓝本，需在 CF 路由层对齐前缀 |

### 6.1 第二接入域 `laal.top`（2026-12-03 决策）

`laal.top` 经决策作为**同一 CF Pages 项目的第二接入域/别名**接入，与 `mixm.top` 同站同源；不单独起后端、不单独绑 R2/D1。主入口仍是 `www.mixm.top`。

- **实测 DNS（2026-12-03）**：裸域 / `www` / `api` / `mall` A 记录均指向旧停机 CVM `115.159.159.11`；`app` / `m` 无解析；NS 仍在 DNSPod（`gregary/david.dnspod.net`）；80/443 超时不通。
- **接线**：子域（如 `www.laal.top`）CNAME → `<pages-project>.pages.dev`；裸域 `laal.top` 优先 NS 委派到 Cloudflare（与主域同区托管，证书/路由最顺），若保留 DNSPod NS 则用 CNAME flattening 到 pages.dev。Pages 绑定域后自动签发边缘证书，需先通过域所有权验证。
- **绑定落点**：`scripts/cf/deploy-pages.mjs` 在发布后经 Cloudflare REST API `POST /accounts/:account/pages/projects/:project/domains` 绑定；域列表由环境变量 `CF_PAGES_DOMAINS`（逗号分隔）传入，CI 经 `vars.CF_PAGES_DOMAINS` 注入。已存在的域自动跳过，绑定失败只警告不阻断本次发布。
- **CORS**：阶段 1 同源 `/api/v1`；若从 `laal.top` 跨域访问 API，阶段 2 写链路联调时在白名单补 `https://www.laal.top` 与 `https://laal.top`。
- **前置条件**：CF 凭据齐备、Pages 项目已发布一次取得 pages.dev 目标、域所有权验证通过、DNS 接线完成。原始 DNSPod 表内 45 条 `laal.top` 主机记录保留作注册表，实际只绑定上述入口域，其余占位主机不启用。详细口径见 `deploy/domains.json` → `domainArchitecture.secondaryZones`。

> 注意：Cloudflare 代理开启后，旧机 3306/22 等端口本就不应对公网开放；迁移完成后应确认无残留指向旧 IP 的记录。

---

## 7. 被阻断的事项与前置凭据清单

### 7.1 当前本地/仓库缺失、需用户在 Cloudflare 侧准备

| 凭据/资源 | 用途 | 现状 |
| --- | --- | --- |
| Cloudflare 账号 | 创建 Pages / R2 / D1 / KV、绑定域 | 本地未登录 `wrangler`，无账号信息 |
| `CLOUDFLARE_API_TOKEN` | `deploy-static.mjs` / wrangler 发布鉴权 | 本地与 GitHub Secrets 均无 |
| `CLOUDFLARE_ACCOUNT_ID` | wrangler 归属账号 | 无 |
| `CF_PAGES_PROJECT` | Pages 项目名（脚本默认 `mixmapp`） | 待确认 |
| R2 桶名 / 公开访问策略 | 商品图与目录快照落地 | 待创建 |
| （阶段 2）D1 数据库 | 用户生成内容 | 待创建 |

### 7.2 随旧机失效、需在新环境重建

| 项 | 说明 |
| --- | --- |
| 旧 SSH 部署凭据 `DEPLOY_HOST / DEPLOY_USER / DEPLOY_SSH_KEY_B64` | 指向旧 CVM，已失效；`deploy.yml` 主发布通道在 CF 方案下改为 Pages/Functions 发布，不再走 SSH |
| `JWT_SECRET` | 新环境重新生成强随机值；旧会话全部失效（与数据从零一致） |
| `ADMIN_TOKEN` | 新环境重新生成；未配置时后台接口按既有口径整体 404 |
| 第三方凭据（支付/短信/地图/推送/AI/OAuth） | 旧机 `api.env` 未取回；保持占位，不伪造联调 |

### 7.3 本地可立即推进（不依赖 CF 账号）

- ✅ 阶段 1 代码改造点：只读 Functions 目录源移植、R2 上传脚本、`_redirects`、前端基址注入适配、目录分片方案（详见 §5 落地状态）。
- ✅ 复核 `catalog.json` 字段 → `MallProductDto` 映射（`sourceKey/name/brand/categoryCode/specs/priceFen/stock/images[].staged/description`），卡片索引补齐 `stock/inStock/unit/packQty/categoryPath`。
- ✅ 准备 D1 schema 映射草案（0001–0026 → SQLite 方言）：见 `deploy/d1/schema.sql` 与 `docs/58-d1-schema-mapping-draft-2026-12-03.md`；D1 驱动与 Workers 入口待阶段 2 凭据就绪后实现。
- ✅ CI 草案：`.github/workflows/cf-pages.yml` 缺凭据 SKIP 不染红；旧 SSH 发布段保留在 `deploy.yml`，阶段 1 不走该通道。

---

## 8. 风险与降级口径

| 风险 | 影响 | 处置口径 |
| --- | --- | --- |
| D1 免费单库 500 MB、单写者串行 | 阶段 2 高并发写/复杂查询受限 | 目录留 R2；D1 只放用户内容；写操作批量合并；热点查询读 R2/KV |
| 免费 Workers 100,000 请求/天 | 流量超额当日函数报错 | 阶段 1 静态资源走 Pages CDN 不占 Workers 请求；只读函数做缓存/分片；监控用量 |
| 无 PG JSONB/GIN/LISTEN/NOTIFY/原生全文 | 复杂检索与实时通知需替代方案 | 检索移到应用层或 KV；目录搜索限定在已加载快照内；不承诺 PG 级全文体验 |
| 生产数据从零 | 老用户/订单/收藏/评论不可恢复 | 新库空起；公开商品目录以快照为准；不保留旧用户关系 |
| 第三方渠道缺凭据 | 支付/短信/地图/推送/AI/OAuth 不可用 | 前端按 `providerLive()` 隐藏入口；不展示假可用状态 |
| 旧图仅本地 76.2 MB | R2 上传前站点图片暂缺 | 先用 SVG 矢量占位（`placeholderArt`）兜底；上传后自动让位真实图 |

---

## 9. 参考来源（免费额度与 D1 边界）

- Cloudflare Workers / KV 定价与免费额度：https://developers.cloudflare.com/workers/platform/pricing
- Cloudflare D1 限制（单库 500 MB、账号 5 GB、50 读子请求/调用、SQLite 方言）：https://developers.cloudflare.com/d1/platform/limits/
- Cloudflare 套餐与 R2/Pages 概览：https://www.cloudflare.com/plans/
- D1 导入限制（不可直接导入 PG dump、外键顺序、事务语句处理）：https://developers.cloudflare.com/d1/best-practices/import-export-data/

---

## 10. 待决策与下一步

1. **是否先只做阶段 1 纯静态只读上线**（推荐：免费、改造可控、快速恢复公网可访问的商品站点），交易链路留待阶段 2。
2. Cloudflare 账号与 `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` 由谁提供、在哪个账号下建项目。
3. 自定义域接入方式：**NS 委派**（推荐，全站走 CF）还是**子域 CNAME**（仅 `www` 等）。
4. 阶段 1 目录公开读走 **Pages Functions 只读层**（方案 A，前端改动小）还是**前端直连静态 JSON**（方案 B）。
5. 若确认放弃旧数据：新环境 `JWT_SECRET` / `ADMIN_TOKEN` 重新生成的口径与存放位置（本地 `.secrets/` 或 CF 变量/Secret）。
