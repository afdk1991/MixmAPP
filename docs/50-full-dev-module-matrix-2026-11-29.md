# 全量模块矩阵与统一功能结构方案（2026-11-29）

> 角色：盘点 + MVP 落地 + QA 验收。本轮在既有工作树在途改动之上新增评论链路、媒体协商、SSG/SEO 收口、安全缺陷修复；最终已提交并推送 `main`，经 CI / deploy / Android 工作流发布到 `https://www.mixm.top/`，未改 DNS/NS。
> 口径基线：`.tmp/full-dev-spec.md`（§1 基线、§2 路由、§4 类别口径、§5 验收、§6 参考文件）。
> 状态枚举：`live`（真实链路可用）/ `inquiry`（询价/缺货占位）/ `demo`（前端 mock 或只读演示，未接后端）/ `disabled`（缺凭据，503 PROVIDER_DISABLED）/ `planned`（未开通，仅标注）/ `unavailable`（本项目不做）。
> 证据规则：每条结论挂仓库文件 `路径:行号` 或命令输出；未实测的能力不写成已上线。
> QA 证据日志：`.tmp/qa-2026-11-29/`（lint / typecheck / test / verify-jamstack / provider-readiness 逐步日志与 `summary.json`）。

---

## 1. 结论先行

1. **项目定位**：工业五金 B2B 商城。已落地的真实链路集中在「商城公开读 + 账号体系 + 订单/购物车/收藏 + 后台受限管理面」；跨行业能力（医疗、金融授信/理财/保险、生活休闲）在本项目 **unavailable**，不做假页面、假凭据、假第三方能力。
2. **前端 18 个路由**，与 `apps/app/src/routes.ts` 一一对应（`routes.ts:10-29`、`pages.json:2-85`）；tabBar 4 项：首页 / 商城 / 购物车 / 通行证（`pages.json:105-130`、`navigation.ts:8-13`）。
3. **后端 14 个路由文件 / 13 个模块**（含评论链路；规范 §1 基线记的是 13 路由 / 12 模块，计数漂移已在 §7.1 R4 复核）。双驱动存储（memory / postgres），迁移 `infra/sql/0001..0025`。
4. **动静分工**：类目 / 规格 / 商品名图规格描述 / 运营位 / 推荐分类走公开读，具备 SSG 静态化条件；登录、购物车、订单、收藏、地址簿、评论写、支付、推送、设备快照、AI 对话走动态 API。首页首屏 20 条 + 触底翻页，更多内容走分页或商城页。
5. **评论链路（MVP live，memory 驱动实测）**：契约 schema/DTO、`modules/comments.ts`、`routes/comments.ts`、迁移 `infra/sql/0025_comments.sql`、memory/PG 双驱动、前端数据层 `api/comments.ts`、详情页评论区 UI 全部落地；定向单测 6 例通过，全量测试 249 passed / 9 skipped。PG 活库集成测试在无库环境跳过（与基线口径一致）；后台审核队列、注销级联脱敏、per-user 评论限流为遗留项（§7）。
6. **外部渠道口径**：支付、短信、地图、推送缺凭据时返回 503 `PROVIDER_DISABLED`，不伪造成功（`docs/49-provider-readiness-2026-11-26.md`）；支付仅是交易通道，不做授信 / 理财建议。
7. **工程缺口收口情况**：`release/ssg/` 已构建（509 文件：首页 1 + 分类 6 + 商品 500 + sitemap/robots）；`media.ts` 已具备 WebP Accept 协商 / `Vary: Accept` / immutable 缓存；`generate-seo.mjs` 已接入根 `build:h5.mjs` 末尾兜底步骤；`verify-jamstack.mjs` 本轮 **35 通过 / 0 失败**。遗留：SSG 干净 URL 的 nginx 映射、两套站点基址统一、Top 500 之外商品未出静态页（§7）。

### 1.1 类别状态分布（本轮盘点口径）

主类别 13 个；其中「账号与办公管理」按任务要求拆为「办公管理」「账号与管理」两行，共 **14 行**。

| 状态 | 行数 | 类别 |
| --- | --- | --- |
| live（含内部受限 / 子集 / 仅披露） | 9 | 办公管理、账号与管理、营销增长（子集）、电商（主体）、电商-评论子项（MVP）、效率工具、法律政务（仅合规披露）、产品研发（内部）、工程选型（info） |
| live 骨架 + 渠道 disabled | 1 | 财税支付（下单/回调/凭证链路在；支付与短信/地图/推送渠道缺凭据 503） |
| demo / info | 2 | 内容创作、教育科研 |
| unavailable | 3 | 金融（贷款/保险/理财）、医疗医药、生活休闲 |

> 说明：`inquiry` 不是独立类别，而是电商行内商品级状态（询价 / 0 元 / 缺货商品被服务端拦截，见 §2.5）。

---

## 2. 类别矩阵

口径严格按规范 §4：医疗、金融建议、生活休闲在本项目 unavailable；支付只是交易通道；研究 / 助手是 demo/mock。

### 2.1 办公管理（后台运营 / 运维内部）

| 维度 | 现状 |
| --- | --- |
| 对应页面 | `pages/admin/index.vue`（管理面入口，x-admin-token 录入）；后台运营台无独立前端页面，`/admin/console/*` 仅被前端会话摘要只读接口引用（`client.ts:845-849`） |
| API 路由 | `/admin/db`、`/admin/db/switch`、`/admin/orders/sweep`、`/admin/merges/candidates`、`/admin/merges`、`/admin/merges/:id`、`/admin/merges/:id/rollback`、`/admin/oauth/providers`、`/admin/oauth/providers/:key`、`/admin/mall/import`（`routes/admin.ts:35-60+`）；`/admin/console/session`(GET/POST)、`/session/logout`、`/overview`、`/products`、`/products/listing`、`/orders`、`/orders/:id`、`/orders/:id/transition`、`/orders/:id/cancel`、`/users`、`/users/:id`、`/users/:id/sessions`、`/content`、`/favorites`、`/manjian`、`/audit`（`routes/admin-console.ts:104-267`） |
| 静态内容 | 无；管理面数据一律 `no-store`（`admin-console.ts:86-88`） |
| 动态交互 | DB 落点查看与热切换、账号合并审计与回滚、订单清扫、OAuth 渠道开关、目录导入；运营台商品上下架 / 订单状态推进 / 取消 / 用户与会话查看 / 审计 |
| 状态 | **live（内部，双重门禁）**：未配置 `ADMIN_TOKEN` 或令牌不符一律 404，不暴露管理面存在（`admin.ts:17-22`）；运营台走 HttpOnly Cookie 短期会话，写操作要求 `x-mixm-console: 1` 头 + SameSite=Strict（`admin-console.ts:91-100`） |
| 缺口 | 运营台全套页面未在前端落地（当前仅 legacy `x-admin-token` 管理面 + 一个会话摘要只读调用）；`/admin/console/*` 前端控制台页面待补 |
| 证据 | `services/api/src/routes/admin.ts:14-22`；`services/api/src/routes/admin-console.ts:83-100,104-267`；`services/api/src/app.ts:301-303`；`apps/app/src/pages/admin/index.vue:266-311`；`apps/app/src/api/client.ts:782-849` |

### 2.2 账号与管理

| 维度 | 现状 |
| --- | --- |
| 对应页面 | `auth/login.vue`、`auth/register.vue`、`me/index.vue`、`me/favorites.vue`（收藏归电商）、`settings/account-delete.vue`；地址簿无独立页面，在商城结算流内使用（`api/address.ts` 被 `mall/index.vue` 引用） |
| API 路由 | 注册：`/auth/register/phone|email|username|guest`、`/auth/onekey`；登录：`/auth/login/password|sms|oauth`；`/auth/sms/code`、`/auth/refresh`、`/auth/logout`；OAuth：`/auth/oauth/providers`、`/auth/oauth/:provider/start`、`/auth/oauth/:provider/callback`；账号：`GET/PATCH /me`、`/me/bind/phone|email|username|oauth`、`DELETE /me/bind/oauth/:provider`；设备：`POST/GET /device/context`；地址：`GET /mall/addresses`、`POST /mall/addresses`、`POST /mall/addresses/check`、`PATCH/DELETE /mall/addresses/:id`、`POST /mall/addresses/:id/default`；注销：`GET /me/account/deletion-options`、`POST /me/account/delete` |
| 静态内容 | 无（账号数据全部私有动态） |
| 动态交互 | 手机号 / 邮箱 / 用户名 / 访客 / 一键注册；密码 / 短信 / OAuth 登录；令牌刷新与登出；资料与绑定管理；设备上下文上报；地址簿增删改查与默认地址；账号注销分级校验 + 级联清除 / 脱敏 |
| 状态 | **live**；短信渠道缺凭据时下发验证码接口 503（见 §2.12），账号体系其余链路本机 / memory 可跑通 |
| 缺口 | 短信真实下发未验（缺阿里云凭据，`docs/49` §4.1）；多副本下短信限额计数仍在单进程内存（`docs/49` §8） |
| 证据 | `services/api/src/routes/auth.ts`；`routes/oauth.ts`；`routes/me.ts`；`routes/device.ts`；`routes/address.ts`；`routes/account-delete.ts`；`services/api/src/modules/auth.ts`、`account-deletion.ts`、`address.ts`、`device.ts`；`apps/app/src/pages/auth/login.vue:181-254`；`pages/me/index.vue:546-854`；`pages/settings/account-delete.vue:280-297` |

### 2.3 金融（贷款 / 保险 / 理财）

| 维度 | 现状 |
| --- | --- |
| 对应页面 | 无 |
| API 路由 | 无授信 / 贷款 / 保险 / 理财 / 风控评估类路由；`/pay/*` 仅为交易下单与回调通道 |
| 静态内容 | 无 |
| 动态交互 | 无 |
| 状态 | **unavailable**：本项目不做贷款、保险、理财建议与授信；支付通道不构成金融服务 |
| 缺口 | 不适用；后续如引入，需单独立项并标注合规边界 |
| 证据 | 全仓 `services/api/src`、`apps/app/src`、`packages/contracts/src` 检索「贷款/保险/理财」无业务命中（命令：`Get-ChildItem -Recurse -Include *.ts,*.vue | Select-String 贷款|保险|理财`）；支付模块 `modules/pay.ts:99-126` 仅处理下单与回调 |

### 2.4 营销增长

| 维度 | 现状 |
| --- | --- |
| 对应页面 | 首页 `index/index.vue`（运营位、推荐分类、特价折扣展示）；收藏入口在 `me/index.vue` 与 `me/favorites.vue` |
| API 路由 | `GET /home/ggs`（广告位）、`GET /home/rcs`（推荐分类，默认 6、上限 12）；收藏夹 / 收藏项全套 `/mall/favorites/*`；商品折扣字段 `discountPct`、`tejiaDiscountPct`、满减 `ManjianTierDto` 随商品 / 购物车下发 |
| 静态内容 | 运营位与推荐分类可随 SSG 快照预渲染（`release/ssg/` 已构建，见 §4） |
| 动态交互 | 广告位点击跳转商城 / 通行证；推荐分类按一级节点过滤商品；特价折扣划线展示；收藏加购 / 收藏夹分组 / 移动 / 复制 |
| 状态 | **live 子集**：仅有运营位、推荐分类、特价 / 折扣 / 满减展示与收藏入口；**无优惠券模块、无活动营销 / 拼团 / 秒杀 / 分销模块** |
| 缺口 | 优惠券、活动会场、营销投放归因均未实现；满减为购物车计价规则，不是营销活动配置台 |
| 证据 | `routes/home.ts:14-17`；`modules/mall.ts:134-144,319-323,379-382`；`contracts/src/index.ts`（`ManjianTierDto`、`matchManjianTier`、`HomeAdDto`、`HomeRecommendedCategoryDto`）；`apps/app/src/pages/index/index.vue:99-134,563-604`；全仓检索「优惠券/促销活动」无业务命中 |

### 2.5 电商

| 维度 | 现状 |
| --- | --- |
| 对应页面 | `mall/index.vue`（列表 / 搜索 / 分类树 / 排序 / 每页条数）、`mall/detail.vue`（详情 / 规格 / 评论区 UI）、`cart/index.vue`、`orders/index.vue`、`me/favorites.vue` |
| API 路由 | 公开读：`GET /mall/categories`、`/mall/specs`、`/mall/products`、`/mall/products/summary`、`/mall/products/:id`；私有：`GET/POST /mall/cart`、`PATCH/DELETE /mall/cart/:productId`、`DELETE /mall/cart`；`POST/GET /mall/orders`、`/mall/orders/summary`、`/mall/orders/:orderNo`、`/mall/orders/:orderNo/cancel`；收藏：`/mall/favorites/folders`、`/items`、`/folders/:folderId/items`、`/items/:productId`、`/folders/:folderId/copy|default`、`/folders`、`/folders/:folderId`、`/items/:productId/move`、`/favorites/state/:productId`、`/favorites/summary` |
| 静态内容 | 商品名 / 图 / 规格 / 描述 / 类目 / 规格口径可静态化；**价格、库存、可用性与个人化数据不静态化**，走动态 API 实时查询（§4.1 扫描命中 0） |
| 动态交互 | 列表分页（page / pageSize / loadingMore）、搜索防抖、三级分类树、排序、购物车增改删、下单 / 订单列表 / 摘要 / 详情 / 取消、收藏分组全操作；询价与 0 元商品被服务端拦截，前端展示「询价 · 联系报价」，不可直接加购 / 下单 |
| 状态 | **live（主体）**；评论子项 **live（MVP，memory 驱动实测；PG 活库集成跳过）**，见 §2.5.1 |
| 缺口 | 评论后台审核队列、注销级联脱敏、per-user 评论限流未做；真实库存 / 折后价对匿名登录可见性按 viewer gate 收敛；SSG 仅 Top 500 商品出静态页（§4、§7） |
| 证据 | `routes/mall.ts`；`modules/mall.ts:198-253,272-347,678-681`；`contracts/src/index.ts`（`productQuerySchema`、`ProductDto`、`CartDto`、`OrderDto`、收藏 schema）；`apps/app/src/pages/mall/index.vue:373-385,458-756`；`pages/mall/detail.vue:264-314`；`api/mall.ts:224,298-321` |

#### 2.5.1 评论子项（MVP live）

| 维度 | 现状 |
| --- | --- |
| 页面 / 前端 | `mall/detail.vue` 评论区 UI（骨架 / 错误态可重试 / 空态 / 登录引导 / 发表框 2–500 字 / 字数统计 / 加载更多）；数据层 `api/comments.ts`：`listComments(targetId,page,limit)` 公开读 `auth:false`，`postComment` 走登录态；类型与白名单直接复用 `@mixmapp/contracts` 评论段（`CommentDto` / `CommentListDto` / `COMMENT_PAGE_SIZE_OPTIONS`） |
| API 路由 | `GET /mall/comments?target=product&targetId=&page=&limit=`（公开读，带合法令牌时记 viewerId 标 `mine`）；`POST /mall/comments`（requireAuth）；路由在 `/api/v1` 作用域注册（`app.ts:30,301`） |
| 契约 / 存储 | `commentQuerySchema`、`commentCreateSchema`、`CommentDto`、`CommentListDto`（contracts `:1043-1101`）；迁移 `infra/sql/0025_comments.sql`（表 `product_comments`，索引 `(target_type,target_id,created_at desc)`）；memory 数组与 PG 双驱动均已接入 |
| 状态 | **live（MVP）**：定向单测 6 例通过（公开读只出 approved / 未登录 401 / 非法入参 422 / 本人 `mine=true` / 分页与总数 / HTML 剥离）；全量 `pnpm test` 249 passed / 9 skipped；`pnpm typecheck` 全工作区通过。PG 活库集成测试在无库环境跳过（与基线口径一致，非失败） |
| 缺口 | ① 后台审核队列未做：`pending` 状态在契约与 DB check 约束保留，写入路径恒为 approved；② 注销级联未接入评论（PG `author_id on delete set null` 兜底留行，memory 驱动未清除/脱敏）；③ 评论 POST 无独立 per-user 阈值，共享全局 60 次/分/IP 桶；④ 详情页评论翻页为点按「加载更多」，未接 `onReachBottom` 自动追加；⑤ PG 评论路径未在真实库跑通 |
| 证据 | `routes/comments.ts:9-37`；`modules/comments.ts:16-22,54-94`；`db/types.ts`；`db/memory.ts`；`db/postgres.ts`；`app.ts:30,301`；`api/comments.ts:1-47`；`infra/sql/0025_comments.sql:1-25`；`services/api/test/comments.test.ts`（6 tests，见 `.tmp/qa-2026-11-29/test.log`） |

### 2.6 内容创作

| 维度 | 现状 |
| --- | --- |
| 对应页面 | `research/index.vue`、`research/detail.vue`（深度研究）；`assistant/index.vue`（AI 助手对话） |
| API 路由 | 研究报告：**后端无 `/ai/research` 路由**；助手：`POST /ai/chat`（requireAuth，`routes/integrations.ts:190-199`） |
| 静态内容 | 研究报告章节 / 来源 / 步骤由前端本地工厂生成；来源域名为 RFC 2606 保留示例域占位（`api/research.ts:148-180`） |
| 动态交互 | 研究：新建任务、步骤时间线逐步 reveal、历史列表、详情跳转，全部本地 mock；助手：对话消息列表调用 `/ai/chat`，AI 缺 Key 时适配器回退 `DevAi` 回显（非真实模型） |
| 状态 | **demo**：研究 = 纯前端 mock（`research.ts:6-9,270-283`）；助手 = 路由存在但 AI 通道 dev 回退，未接真实模型；页面显式标注演示口径（`research/index.vue:12`） |
| 缺口 | 无真实检索源 / 无报告落库 / 无 `/ai/research` 端点；AI 凭据 `AI_PROVIDER / AI_API_KEY` 未配置（`.env.example:187-190`）；助手入口按 `providerLive('ai')` 条件渲染（`me/index.vue:513`） |
| 证据 | `apps/app/src/api/research.ts:1-10,83-192,269-283`；`adapters/ai.ts:27,58-73`；`routes/integrations.ts:190-199`；`pages/assistant/index.vue:53-77`；`pages/me/index.vue:377,513`；`packages/contracts/src/index.ts`（`aiChatSchema`、`AiChatInput`） |

### 2.7 教育科研

| 维度 | 现状 |
| --- | --- |
| 对应页面 | 复用 `research/index.vue`、`research/detail.vue` 做中性研究内容展示 |
| API 路由 | 无课程 / 培训 / 题库 / 作业 / 证书类路由 |
| 静态内容 | 研究报告为中性梳理文本模板，不含教学体系 |
| 动态交互 | 仅 demo 级报告浏览，无学习进度 / 打卡 / 付费课程交互 |
| 状态 | **demo / info**：研究报告中性展示；**无课程 / 培训平台** |
| 缺口 | 不适用本项目方向；教育类接入属新类别立项（§5 模板） |
| 证据 | `api/research.ts:86-146`（报告章节模板）；全仓检索「课程/培训」无业务命中 |

### 2.8 效率工具

| 维度 | 现状 |
| --- | --- |
| 对应页面 | `me/index.vue`（设备快照上报入口）、`settings/local-data.vue`（本机存储自助清理）；账号合并在管理面；ID 发号为后端基础能力 |
| API 路由 | `POST/GET /device/context`；账号合并审计 `/admin/merges/*`；ID 策略由 `/meta` 下发（`ids.strategies / current`）；留存清理由后端定时器驱动（`index.ts:97-108`） |
| 静态内容 | 无；本机数据清理页**不请求网络**，占用按字符串长度估算（`local-data.vue:7-12`） |
| 动态交互 | 设备快照（设备号 / IP / 网络 / 系统 / 采集时间）上报与读取；本机登录态 / 同意记录等分类扫描与清理；重复账号合并与快照回滚；雪花 / ULID / UUIDv7 发号 |
| 状态 | **live（内部 / 本机）** |
| 缺口 | 本机清理占用为估算口径，与系统实际占用可能有偏差（页面已注明）；留存清理阈值按配置定时扫描 |
| 证据 | `routes/device.ts`；`modules/device.ts`；`modules/account-merge.ts`；`modules/retention.ts:3-12`；`packages/ids/src/index.ts:7-16`；`pages/settings/local-data.vue:68-80`；`pages/me/index.vue:648`；`services/api/src/index.ts:97-108` |

### 2.9 法律政务

| 维度 | 现状 |
| --- | --- |
| 对应页面 | `legal/privacy.vue`（隐私政策与权限说明）；`settings/account-delete.vue`（注销生命周期）；`settings/local-data.vue`（本机数据清理） |
| API 路由 | 隐私同意记录随注册 / 绑定链路落库（`privacyConsentSchema`）；注销选项与注销请求 `/me/account/*`；留存策略 `RetentionService` 定时清理 |
| 静态内容 | 隐私政策文本为前端静态披露页；同意留痕、注销生命周期、数据留存口径有后端链路 |
| 动态交互 | 注册同意勾选留痕；注销分级校验 + 短信验证 + 级联清除 / 脱敏；留存到期扫描；页面提供注销与本机清理入口跳转 |
| 状态 | **live（仅合规披露）**：只做政策说明、同意留痕与数据生命周期管理，**不出具法律意见** |
| 缺口 | 无政务办事 / 法律咨询 / 合同审查类能力；隐私政策版本归档与变更记录可再完善 |
| 证据 | `pages/legal/privacy.vue:405,432-436`；`contracts/src/index.ts`（`privacyConsentSchema`）；`modules/account-deletion.ts`、`modules/retention.ts`；`docs/46-account-data-lifecycle-2026-11-24.md`；`docs/45-privacy-policy-revision-2026-11-24.md` |

### 2.10 产品研发（内部工程能力）

| 维度 | 现状 |
| --- | --- |
| 对应页面 | 无独立研发台页面；能力由后端模块、契约包、IDs 包与脚本链路承载 |
| API 路由 | 目录源状态 `/meta`（`catalogSource`）；目录导入 `/admin/mall/import`；商品富化走导入 / 脚本链路；后台运营台内容 / 收藏 / 满减只读 |
| 静态内容 | 内嵌只读目录快照 `tools/egluosi-importer/source/catalog.json`（36,896,116 字节；规范 §1 测试口径 15,037 条商品），DB 无真实目录时接管商城公开读（`app.ts:127-129`） |
| 动态交互 | 目录同步 run 记录（管理端健康检查可见）；商品字段富化；契约 zod 校验收口；多策略 ID 发号；双驱动存储切换 |
| 状态 | **live（内部）** |
| 缺口 | 富化结果核验脚本与产物在 `tools/product-enrichment`、`.tmp` 证据目录；SSG / SEO 未进构建链路（§4） |
| 证据 | `modules/catalog-source.ts`；`modules/admin-console.ts`；`packages/contracts/src/index.ts`；`packages/ids/src/`；`tools/egluosi-importer/source/catalog.json`；`scripts/verify-jamstack.mjs`；`docs/47-product-enrichment-delivery-2026-11-25.md` |

### 2.11 医疗医药

| 维度 | 现状 |
| --- | --- |
| 对应页面 | 无 |
| API 路由 | 无挂号 / 问诊 / 药品 / 处方 / 健康档案类路由 |
| 静态内容 | 无 |
| 动态交互 | 无 |
| 状态 | **unavailable**：本项目不做医疗医药相关能力 |
| 缺口 | 不适用 |
| 证据 | 全仓 `services/api/src`、`apps/app/src`、`packages/contracts/src` 检索「医疗/医药」无业务命中 |

### 2.12 财税支付

| 维度 | 现状 |
| --- | --- |
| 对应页面 | 结算流内嵌于 `mall/index.vue` / `cart/index.vue` / `orders/index.vue`；无独立收银台页面 |
| API 路由 | `POST /pay/orders`（requireAuth，幂等单号）、`GET /pay/orders/:outTradeNo`、`POST /pay/notify/wechat`、`POST /pay/notify/alipay`；订单凭证随 `/mall/orders/:orderNo` 下发 |
| 静态内容 | 无 |
| 动态交互 | 下单预支付单、订单状态查询、微信 / 支付宝异步回调验签、金额 / 币种 / 渠道一致性校验、重复回调幂等、换交易号重复支付 409；回调后订单 `paid` |
| 状态 | **skeleton live，渠道 disabled**：下单 / 回调 / 凭证链路与校验在；未配置商户凭据时生产直接 503 `PROVIDER_DISABLED` 且**不落单**（`pay.ts:99-103`）；短信 / 地图 / 推送同口径缺凭据 503 |
| 缺口 | 微信 / 支付宝真实小额支付未验；退款链路不在当前范围（`docs/49` §8）；`PROVIDER_SELF_CHECK` 待凭据齐备后切 `strict` 发版门禁 |
| 证据 | `routes/integrations.ts:57-137`；`modules/pay.ts:99-126,177,239`；`adapters/pay/wechat.ts`、`alipay.ts`；`lib/provider-check.ts:13,47-85`；`.env.example:146-157,53-55`；`docs/49-provider-readiness-2026-11-26.md` §4.2、§8 |

### 2.13 工程选型（类目 / 规格 / 库存口径 / 询价）

| 维度 | 现状 |
| --- | --- |
| 对应页面 | `mall/index.vue` 分类树与规格筛选；`mall/detail.vue` 规格与库存口径展示 |
| API 路由 | `GET /mall/categories`、`/mall/specs`、`/mall/products`、`/mall/products/:id`；配送方式 `GET /mall/delivery-options` |
| 静态内容 | 类目树、规格选项、商品工况描述具备静态化条件 |
| 动态交互 | 三级分类浏览、规格选项聚合、库存分级拦截（tier / off / strict）、库存置信度标注、询价商品联系报价引导 |
| 状态 | **info live**：选型信息与口径公开可读；库存 / 价格按 viewer gate 收敛 |
| 缺口 | 选型对比表、参数横向对照未做；库存推断值标注 `inferred`，不替代出厂检验 |
| 证据 | `routes/mall.ts`（categories/specs/products）；`modules/mall.ts:198-253,272-347`；`contracts/src/index.ts`（`ProductEnrichment`、`stockConfidence`）；`api/mall.ts:114-136` |

### 2.14 生活休闲

| 维度 | 现状 |
| --- | --- |
| 对应页面 | 无休闲 / 旅游 / 美食 / 娱乐类目页面 |
| API 路由 | 无 |
| 静态内容 | 无；`db/demo-seed.ts:260,267` 出现的「休闲」字样仅为演示商品夹具标签（帽饰 / 卫衣），不构成休闲类目模块 |
| 动态交互 | 无 |
| 状态 | **unavailable**（仅可作信息入口占位，见 §5 模板第一步） |
| 缺口 | 不适用本项目方向 |
| 证据 | 全仓检索「休闲/旅游/美食/游戏」仅命中 `demo-seed.ts` 演示夹具两条；无对应路由 / 页面 / 契约 |

---

## 3. 路由 / API 现状表

前缀 `/api/v1`（`app.ts:289-306`）。鉴权列：公开 / requireAuth / admin 门禁。

### 3.1 前端路由（18，`routes.ts:10-29` ↔ `pages.json:2-85` 一一对应）

| 路由键 | 页面路径 | 层级 | 数据来源 |
| --- | --- | --- | --- |
| home | `/pages/index/index` | tabBar | 动态 API（公开读）+ 本地交互 |
| mall | `/pages/mall/index` | tabBar | 动态 API（公开读） |
| cart | `/pages/cart/index` | tabBar | 动态 API（requireAuth） |
| me | `/pages/me/index` | tabBar | 动态 API（requireAuth） |
| mallDetail | `/pages/mall/detail` | 二级页 | 动态 API（公开读 + 评论公开读 / 写） |
| orders | `/pages/orders/index` | 二级页 | 动态 API（requireAuth） |
| favorites | `/pages/me/favorites` | 二级页 | 动态 API（requireAuth） |
| login | `/pages/auth/login` | 二级页 | 动态 API（公开） |
| register | `/pages/auth/register` | 二级页 | 动态 API（公开） |
| about | `/pages/settings/about` | 二级页 | `/meta` 公开读 + 本地版本 |
| legalPrivacy | `/pages/legal/privacy` | 二级页 | 静态披露 |
| accountDelete | `/pages/settings/account-delete` | 二级页 | 动态 API（requireAuth） |
| localData | `/pages/settings/local-data` | 二级页 | 纯本地，不请求网络 |
| admin | `/pages/admin/index` | 深藏后台 | 动态 API（admin 门禁） |
| research | `/pages/research/index` | 二级页（当前无 tab/me 入口直链，仅路由注册 + SEO 元信息） | 前端 mock |
| researchDetail | `/pages/research/detail` | 二级页 | 前端 mock |
| assistant | `/pages/assistant/index` | 二级页（`providerLive('ai')` 条件入口） | `/ai/chat` 动态 API（dev 回退） |
| notFound | `/pages/error/not-found` | 兜底 | 无 |

### 3.2 后端路由分组

| 分组 | 路由文件 | 鉴权 | 主要端点 |
| --- | --- | --- | --- |
| meta / 健康 | `routes/meta.ts` | 公开；详情仅 admin | `GET /meta`、`/healthz`、`/readyz` |
| 鉴权 | `routes/auth.ts` | 公开 | `/auth/sms/code`、`/auth/register/*`、`/auth/login/*`、`/auth/onekey`、`/auth/refresh`、`/auth/logout` |
| OAuth | `routes/oauth.ts` | 公开 | `/auth/oauth/providers`、`/auth/oauth/:provider/start`、`/auth/oauth/:provider/callback` |
| 账号 | `routes/me.ts` | requireAuth | `GET/PATCH /me`、`/me/bind/*`、`DELETE /me/bind/oauth/:provider`、`/me/push-token`、`/me/push-test` |
| 设备 | `routes/device.ts` | requireAuth | `POST/GET /device/context` |
| 商城公开读 | `routes/mall.ts` | 公开 | `/mall/categories`、`/mall/specs`、`/mall/products`、`/mall/products/summary`、`/mall/products/:id` |
| 商城私有 | `routes/mall.ts` | requireAuth | `/mall/cart/*`、`/mall/orders/*`、`/mall/favorites/*` |
| 首页 | `routes/home.ts` | 公开 | `/home/ggs`、`/home/rcs` |
| 地址 | `routes/address.ts` | 公开（配送方式）/ requireAuth（地址簿） | `/mall/delivery-options`、`/mall/addresses*` |
| 评论 | `routes/comments.ts` | 公开读（可选登录态）/ requireAuth 写 | `GET/POST /mall/comments` |
| 集成-支付 | `routes/integrations.ts` | requireAuth（回调公开验签） | `/pay/orders`、`/pay/orders/:outTradeNo`、`/pay/notify/wechat`、`/pay/notify/alipay` |
| 集成-地图 | `routes/integrations.ts` | requireAuth | `/map/regeo`、`/map/route` |
| 集成-存储 | `routes/integrations.ts` | requireAuth / 本地 PUT 签名 | `/storage/presign`、`PUT /storage/upload` |
| 集成-AI | `routes/integrations.ts` | requireAuth | `/ai/chat` |
| 管理面 | `routes/admin.ts` | admin 令牌 404 门禁 | `/admin/db`、`/admin/merges/*`、`/admin/oauth/providers*`、`/admin/orders/sweep`、`/admin/mall/import`、`/admin/db/switch` |
| 运营台 | `routes/admin-console.ts` | Cookie 会话 + 写头 CSRF | `/admin/console/session`、`/overview`、`/products*`、`/orders*`、`/users*`、`/content`、`/favorites`、`/manjian`、`/audit` |
| 媒体 | `routes/media.ts` | 公开（仅 storage=local 注册） | `GET /media/*` |

### 3.3 状态 / 数据边界

| 边界 | 范围 | 证据 |
| --- | --- | --- |
| 公开读（免登录，限流白名单） | `/mall/products`、`/mall/categories`、`/mall/specs`、`/mall/delivery-options`、`/home/`、`/media/`；`/meta`、`/healthz`、`/readyz`；评论 GET（匿名可浏览，`mine=false`） | `app.ts:202-209`；`comments.ts:9-22` |
| requireAuth | `/me/*`、设备上下文、购物车、订单、收藏、地址簿、支付下单、地图、存储预签名、AI 对话、推送 token、评论 POST、注销 | `app.ts:191-197`；各路由 `preHandler: app.requireAuth` |
| admin 门禁 | `/admin/*`：`ADMIN_TOKEN` + `x-admin-token`，不符 404；`/admin/console/*`：HttpOnly Cookie 会话，写操作 `x-mixm-console: 1` + no-store | `admin.ts:17-22`；`admin-console.ts:86-100` |
| 匿名信息收敛 | 库存 / 敏感字段按 viewer gate 屏蔽；价格 / 库存置信度按来源模式下发 | `modules/mall.ts:272-305` |

---

## 4. 静态 / 动态分工与首屏口径

### 4.1 分工原则

| 类型 | 内容 | 实现现状 |
| --- | --- | --- |
| 静态化候选（SSG） | 首页精选 / 分类预览、类目树、规格选项、商品名 / 图 / 规格 / 描述、运营位、推荐分类、隐私政策 / 关于等披露页 | SSG 引擎 `scripts/build-ssg.mjs` 已跑通：`release/ssg/` 509 文件（首页 1 + 分类 6 + 商品 500 + sitemap.xml + robots.txt，6.46 MB）；meta / OG / canonical / JSON-LD / sitemap / robots 齐全；门禁 35/35 通过 |
| 不静态化 | 价格、库存实时值、个人化数据 | `build-ssg.mjs` 静态快照不落地价格 / 库存 / 可用性：Offer 仅保留落地页 URL，描述与规格表剥离库存 / 价格片段；507 个 HTML 全量扫描 `库存/缺货/现货/InStock/OutOfStock/priceCurrency/price/¥/userId/accessToken/cartId` 命中 0；价格走动态 API 实时查询 |
| 动态 API | 登录 / 注册 / 刷新 / 登出、购物车、订单、收藏、地址簿、评论写、支付下单与回调、推送 token、设备快照、AI 对话、管理面全部 | 见 §3.2；双驱动 memory / postgres |
| 本机纯前端 | 本机存储扫描与清理 | `settings/local-data.vue` 不请求网络 |

### 4.2 首屏口径

- **首页**：首屏 `PAGE_SIZE = PAGE_SIZE_OPTIONS[0] = 20`（`contracts` `PAGE_SIZE_OPTIONS=[20,50,100]`；`index.vue:538`），`onReachBottom` 触底继续加载（`index.vue:957`）；首屏只给精选 / 分类预览 / 有限列表，搜索命中超过一屏引导进商城页（`index.vue:604`）。
- **商城页**：`page=1`、`pageSize=20` 默认；每页档位 20 / 50 / 100 与后端契约白名单共用（`mall/index.vue:373-385,735-756`）；`loadingMore` / `noMore` 状态收口分页。
- **更多内容**：列表翻页加载；跨类目 / 全量浏览进商城页；个人化内容（订单 / 收藏 / 购物车）走登录后动态拉取。

### 4.3 工程缺口收口记录（QA 轮实测）

1. ~~`release/ssg/` 产物目录不存在~~ **已收口**：`node scripts/build-ssg.mjs` 产出 509 文件；`generate-seo.mjs` 已接入根 `scripts/build-h5.mjs` 末尾兜底步骤（`build-h5.mjs:127-154`，按 `mx-jsonld-static-org` 标记幂等，异常不阻断构建）。
2. ~~评论 Service / 路由 / 迁移 / 注册缺失~~ **已收口**：见 §2.5.1；门禁评论 6 项 ✓。
3. ~~`media.ts` 无 Accept 协商 / Vary / immutable~~ **已收口**：`routes/media.ts` 具备 WebP Accept 协商、`Vary: Accept`、immutable 长缓存，门禁 4 项 ✓。WebP 批量产物仍依赖离线 `scripts/media-thumbs.py`（Pillow）；仓库 Node 侧无 sharp/jimp 编码器，门禁口径为运行时三件套能力校验，不放空壳脚本。
4. **QA 实测结果**（本轮复测）：`pnpm lint` ✓；`pnpm typecheck` ✓（contracts / ids / api / app 全 Done）；`pnpm --filter @mixmapp/api test` ✓（29 文件通过 / 1 跳过，**250 passed / 9 skipped**，PG 集成测试无库跳过）；`pnpm build:api` ✓；`pnpm build:h5` ✓（dist 新鲜产出，`__MIXMAPP_API_BASE__="https://api.mixm.top/mixmapp/api/v1"`、`__MIXMAPP_MEDIA_BASE__="https://img.mixm.top"` 双注入，Organization/WebSite JSON-LD 存在）；`verify-jamstack.mjs` ✓ **35 通过 / 0 失败**；`provider-readiness.mjs` ✓ 阻断项 0。
5. **首页商品 / 计数 / 图片链路排查**：公开 API 直连探针返回商品 20 条、摘要 `total=18100/hasMore=true`、一级分类 8 个、推荐分类 6 个；本地 4173 预览首次失败是因为产物注入了跨域绝对 API 源，而 `127.0.0.1:4173` 不在后端 CORS 白名单，浏览器拒收。`.tmp/preview-benchmark.mjs` 在本地 HTML 注入同源 `/mixmapp/api/v1` 并由预览服务反代上游，复测 DOM：20 张商品卡、9 个分类节点、6 个推荐分类、25 张已加载图片、0 张破图；商品缩略图自然尺寸 480×480，未筛选全站总数与摘要一致为 **18,100**。
6. **图片基址根因收口**：H5 构建包装原先只在显式设置 `MIXMAPP_MEDIA_BASE` 时注入媒体源；未设置时 `client.ts` 只能回退 API origin，导致 `/media/...` 图被拼到 API 域。`scripts/build-h5.mjs` 新增 `resolveMediaBase()`，优先级为环境变量 > `apps/mobile/api-base.json.mediaBase` > 默认 `https://img.mixm.top`；重建后 `index.html` 同时包含 API 与媒体两个全局基址，浏览器网络请求已命中 `https://img.mixm.top/media/products/...-480.jpg`。
7. **分类计数口径修正**：PG 分类节点原先使用导入缓存 `product_count`，下架商品不会回写缓存，导致树合计 18,419 与在线商品摘要 18,100 不一致；`db/postgres.ts` 的 `listChildCategories` 改为按 `listed is not false` 实时聚合，`c3_id` 有效叶子为权威归属，`c1_id` 仅在叶子缺失或失效时兜底，避免跨一级类目重复计数。只读生产库复核确认差额 6 条不是真实五金目录的孤儿分类，而是 `infra/sql/0002_mall.sql` 与 `demo-seed.ts` 同源的本地演示种子（`mix-p-1001..1006`，`source_key` 为空）。本轮新增 `0026_demo_product_flag.sql` 与 `isDemo` 口径：演示种子在公开列表、摘要总数、分类计数和详情读路径剔除；历史订单 / 购物车快照仍按 id 回显，不做物理删除。部署迁移完成后，公开商品总数应与一级分类合计收敛到真实目录 **18,094**。

### 4.4 最终生产复核（main `89a55cf`）

- **工作流**：`ci` `46182681526`、`deploy` `46182681557`、`Android` `46182681494` 均为 `success`；部署包 job 完成 lint / typecheck / test / build:api / build:h5 / 产物抽检，API + H5 原子发布 job 完成版本断言与线上健康校验。Android 本地 `lintDebug`、`testDebugUnitTest`、`assembleDebug` 通过；`android.yml` 的 `HAS_SIGNING` 要求 keystore、库口令、别名、key 口令四项 Secrets 同时存在，任一缺失只出 debug APK，不把未签名包视为 release AAB。
- **公开 API**：`/healthz` 200；`/meta` 返回版本 `0.0.2`、`production`、`mall.demoMode=false`；`/mall/products/summary` 总数 **18,094**；`/mall/products` 首屏 20 条；`/mall/categories?parent=root` 8 个一级节点，分类合计 **18,094**；`/home/rcs` 6 条推荐分类；`/home/ggs` 3 条广告位；样例缩略图 `https://img.mixm.top/...-480.jpg` 200 / `image/jpeg`；演示种子 `mix-p-1001` 公开详情返回 **404**。
- **首页 DOM**：线上 `https://www.mixm.top/` 注入 API 基址 `https://api.mixm.top/mixmapp/api/v1`、媒体基址 `https://img.mixm.top`；触底后 40 张商品卡、9 个分类节点、6 个推荐分类、45 张图片、0 张破图；首页「全部商品」与列表标题均为 **18,094**。
- **路由冒烟**：18 个注册路由均有正文渲染，空页 0、破图 0；收藏 / 购物车 / 订单未登录时按设计跳转登录页。
- **结算链路**：购物车提交已接通 `POST /mall/orders`，只提交选中的 A 态可结算行，携带收货信息、地址簿 ID、配送方式 / 时段、备注与 `fromCart`；结算会话保留幂等键，弱网重试或连点由服务端回放首单。成功后刷新购物车并跳转订单详情，失效行随 `skippedLines` 提示保留在车中；后端单测覆盖落库、扣库存、幂等重放、库存回滚与失效行拆分。本轮未使用真实账号在生产库重复下单。

### 4.5 AI 生产禁用收口与部署后复测（main `84c3bff`）

- **代码收口**：生产环境 `AI_PROVIDER=dev` 或缺少 `AI_API_KEY` 时，`DisabledAiProvider` 明确抛 `PROVIDER_DISABLED`，不再返回可被误当成模型回答的开发态回显；能力快照下发 `ai=disabled`，前端隐藏助手入口，直接进入助手页展示未开通说明并禁用输入框。本地开发仍保留 `DevAi` 回显联调通道。
- **本地门禁**：`pnpm lint` ✓；`pnpm typecheck` ✓；`pnpm --filter @mixmapp/api test` ✓（29 文件通过 / 1 跳过，**254 passed / 9 skipped**，PG 集成测试无库跳过）；`pnpm build:api` ✓；`pnpm build:h5` ✓；`verify-jamstack.mjs` ✓ **35 通过 / 0 失败**；`provider-readiness.mjs` ✓ 阻断项 0。
- **工作流**：`ci` `46260006625`、`deploy` `46260006819`、`Android` `46260006617` 均为 `success`；本地 `main` 与 `origin/main` 对齐在 `84c3bff`。
- **生产复测**：`https://www.mixm.top/` 200；`/healthz` 200；`/meta` 返回 `0.0.2 / production / demoMode=false / ai=disabled`；公开商品摘要 **18,094**；8 个一级分类合计 **18,094**；演示种子 `mix-p-1001`、`mix-p-1006` 详情仍为 **404**；样例媒体图 200 / `image/jpeg`。
- **前端冒烟**：首页探针 40 张商品卡、9 个分类节点、6 个推荐分类、45 张图片、0 张破图；18 个注册路由均有正文渲染，空页 0、破图 0。旧域 `www.mix.top` 仍返回 `/lander` 停放跳转页，与主域 `mixm.top` 不是同一解析状态。
- **残留口径**：短信 / 支付 / 地图 / 推送 / AI 真实链路仍缺生产凭据，保持 dev/console 回退或 `PROVIDER_DISABLED`，未伪造成功。CI 签名 Secrets 仍未成功写入远程，Android 本轮只产出 debug APK；本地 keystore 仅用于本机已签 AAB 验证，不代表 CI release 产物已发布。`www.mix.top` 仍为停放跳转 `/lander`，与主域 `mixm.top` 不是同一解析状态；本轮未改 DNS，是否废弃需域名管理员确认。

### 4.6 全站主题令牌收口与助手缺省态修正（已发布生产）

- **主题体系**：`uni.scss` 与 `theme.scss` 补齐品牌低透底纹、品牌悬浮投影、深场低透白衬底、深场遮罩、促销软底、深场品牌青透光带等语义令牌；新增 `mx-card`、`mx-section`、`mx-chip`、`mx-row`、`mx-stat`、`mx-toolbar` 共享表面原语，桌面版心选择器同时覆盖 `.page`、`.halo > .page`、`.halo > .rs`。
- **局部收口**：首页、商城列表 / 详情、通行证、收藏、购物车、研究、关于、后台等页面的裸 `rgba` / 固定圆角 / 占位底色优先改为令牌或 `var(--mx-brand)`；Logo 胶囊底色、描边与深场副标也收口到共享令牌。
- **PWA 深链接修复**：manifest 与 Service Worker 改为站点根路径引用，避免 `/pages/...` 深路由把 `manifest.webmanifest` / `sw.js` 解析到页面目录而回退成 HTML；nginx 蓝本与生产站点配置均为 manifest 显式补 `application/manifest+json` MIME，生产改前保留时间戳备份并通过 `nginx -t`。
- **助手缺省态**：`off` 与 `disabled` 一律视为未开通；助手页、首页与通行证页进入时读取 `/meta` 回填能力快照，未读到快照时保持保守关闭；首页「找助手」按钮、通行证「智能助手」入口与助手页对话流 / 输入框在未开通时隐藏，避免把缺省 `off` 误判为 `LIVE AI`。
- **本地门禁**：`pnpm lint` ✓；`pnpm typecheck` ✓；`pnpm --filter @mixmapp/api test` ✓（**254 passed / 9 skipped**，PG 集成测试无库跳过）；`pnpm build:api` ✓；`pnpm build:h5` ✓；`verify-jamstack.mjs` ✓ **35 通过 / 0 失败**；`provider-readiness.mjs` ✓ 阻断项 0。
- **生产复测**：CI `46271847963` ✓、deploy `46271848036` ✓、Android `46271847908` ✓。线上 `healthz=ok`、`version=0.0.2`、`env=production`、`mall.demoMode=false`、`thirdParty.ai=disabled`；公开目录 `total=18094`、一级分类 8 个；样例媒体 200 / `image/jpeg`；演示种子 `mix-p-1001` 公开详情 404。浏览器复核首页、商城、通行证、助手深链接：首页与通行证不露出 AI 入口，助手页显示 `DISABLED` 且无输入框；`/manifest.webmanifest` 返回 `application/manifest+json`，SW 注册作用域为站点根。匿名访客看到的购物车 / 收藏 401 属于未登录鉴权态，不是前端崩溃。
- **未完成项**：研究前端数据层仍是本地 mock 工厂 / 占位报告；支付、短信、地图、推送、AI、OAuth 真实联调仍缺生产凭据；Android release AAB 签名 Secrets 未在远程就位；SSG 仅 Top 500 商品，旧域与站点基址口径待域名管理员确认。

### 4.7 研究能力保守隐藏与 SEO 收口（已发布生产并复测）

- **状态口径**：研究助手与智能助手同属 AI 能力域。`ai=off/disabled` 或 `/meta` 读取失败时，研究列表、研究详情均显示未开通空态，隐藏提问框、示例问题、历史记录与报告正文；`dev/on` 等可演示状态下才继续由本地 mock 工厂承接 UI。
- **假报告收口**：未知研究记录 ID 不再生成“深度研究示例”兜底报告，`getResearch` 返回 `null` 后走既有空态；避免把不存在的任务渲染成已完成、带来源数的伪报告。
- **SEO 口径**：研究列表、研究详情、智能助手路由标记 `noindex`；这些页面要么是演示数据，要么在生产环境处于关闭态，不进入公开收录候选。同时修正首页对外路径 `/` 未映射到内部首页路由的问题，避免运行期把首页误标成 `noindex`。
- **本地门禁**：`pnpm lint` ✓；`pnpm typecheck` ✓；`pnpm --filter @mixmapp/api test` ✓（**254 passed / 9 skipped**，PG 集成测试无库跳过）；`pnpm build:api` ✓；`pnpm build:h5` ✓；`verify-jamstack.mjs` ✓ **35 通过 / 0 失败**；`provider-readiness.mjs` ✓ 阻断项 0。本地 127.0.0.1 预览在 meta 不可达时，研究列表与详情均显示“研究助手未开通”，未渲染提问框或 mock 报告；首页 robots 为 `index,follow,max-image-preview:large`，商城可索引，账号 / 研究 / 助手路由保持 `noindex,nofollow`。
- **生产复测**：第二轮 CI `46275301665` ✓、deploy `46275301672` ✓、Android `46275301752` ✓。线上 `healthz=ok`、版本 `0.0.2`、环境 `production`、`ai=disabled`、`demoMode=false`，公开目录 `total=18094`；演示种子 `mix-p-1001` 详情仍为 404。浏览器复核：首页与商城 robots 为 `index,follow,max-image-preview:large`，助手 / 研究列表 / 研究详情为 `noindex,nofollow`；助手显示 `DISABLED`，研究页与研究详情显示“研究助手未开通”，均无提问框、输入框或 mock 报告；抽样商品图 0 破图；`/manifest.webmanifest` 为 `application/manifest+json`，`/sw.js` 为 `application/javascript`，sitemap 与 robots 正常。
- **未完成项**：真实 `/ai/research` 端点、检索来源与报告持久化仍待 AI 凭据和后端契约落地；本回合未把 mock 数据描述为真实研究结果。

### 4.8 远程同步、标签对齐与生产发布复核（main `cfd815b`）

- **仓库状态**：本地 `main` 与 `origin/main` 对齐在 `cfd815bc480466e4f6bbff0646038ca03b2ddc3d`，工作树干净；当前 Git 远端仅配置 GitHub `origin`。仓库内保留 `.gitee/pipeline.yml` 与 GitLab/OAuth 适配代码，但未配置 Gitee/GitLab Git remote，本机也未发现对应镜像仓库授权或私人令牌，因此不能把未授权镜像伪造成已同步。
- **本地门禁复核**：`pnpm lint` ✓；`pnpm typecheck` ✓；`pnpm --filter @mixmapp/api test` ✓（**254 passed / 9 skipped**，PG 集成测试无本地库跳过）；`pnpm build:api` ✓；`pnpm build:h5` ✓；`verify-jamstack.mjs` ✓ **35 通过 / 0 失败**；`provider-readiness.mjs` ✓ 阻断项 0。
- **远端流水线**：`cfd815b` 的 CI `46276000998` ✓、deploy `46276000991` ✓；deploy 构建包、H5 抽检、API/H5 原子发布、版本断言与线上健康校验均成功。
- **生产探针**：`/healthz` 200 `{"status":"ok"}`；`/readyz` 200 `{"ready":true}`；`/meta` 返回版本 `0.0.2`、环境 `production`、`mall.demoMode=false`、`thirdParty.ai=disabled`、`thirdParty.sms=console`；公开商品摘要 `total=18094`，一级分类 8 个；首页 200，首页 robots 为 `index,follow,max-image-preview:large`，canonical 指向 `https://www.mixm.top/`；`/manifest.webmanifest` 200 / `application/manifest+json`，`/sw.js` 200，`/robots.txt` 与 `/sitemap.xml` 200；样例媒体 200 / `image/jpeg`。
- **标签对齐**：本地 `v0.0.2` 注解标签原先未推送到远端，其指向提交 `b27b34549c903f8700d46980444677a15e7542dd` 已在 `origin/main` 历史中；本轮已补推 `v0.0.2`。标签触发的 CI `46283709350` ✓；按 `deploy.yml` 口径，标签不触发生产发布，生产仍以 `main` 推送的 deploy 工作流为准。
- **保留边界**：CloudBase 静态托管、GitHub Pages 预览、GHCR 镜像均为手动或暂停链路；Vercel / EdgeOne 受平台限制或缺凭据；Android release AAB 所需四项签名 Secrets 未在 GitHub 就位，当前 CI 只应视为 debug APK 产物；支付、短信、地图、推送、AI、OAuth 真实联调仍缺生产凭据，保持 dev/console/local/off/disabled 或 `PROVIDER_DISABLED`，不伪造真实成功。

### 4.9 未打通边界复核（main `2ccbdc0`）

- **已接线 / 已出产物**
  - GitHub 主仓 `origin/main` 已与本地对齐；CI `46288371067` ✓、deploy `46288371028` ✓、Android `46288371006` ✓，head SHA `2ccbdc0b2cf391ecb2be6cb328bf10f24136db96`。
  - 本地 `.secrets/release.keystore` 与 `keystore.properties` 对应的四项签名材料已写入 GitHub Secrets；Android job 完成 keystore 解码、`signReleaseBundle`、APK badging 与 AAB 验签，并上传 `mixmapp-release-aab-0.0.2`（artifact `15321047058`，4,090,117 字节）。
  - 补签名后首个运行 `46287851145` 在验签步骤失败：自签名证书 PKIX 链告警叠加管道 SIGPIPE 被脚本当成阻断。现验签输出先落日志再匹配 `jar verified`，自签名链告警不再阻断；运行 `46288371006` 日志为 `jar verified.` 与 `AAB signature OK`。该证书仍是自签名 release keystore，上架前需按目标商店要求登记指纹，或后续改用正式上传密钥；CI AAB 不等同商店审核通过。
  - 生产复测：`/healthz`、`/readyz`、`/meta` 200；`version=0.0.2`、`env=production`、`mall.demoMode=false`、`thirdParty.ai=disabled`、`sms=console`、`map=dev`、`push=dev`；公开商品 `total=18094`，一级分类 8 个；首页、manifest、SW、robots、sitemap 均 200。
- **仍缺镜像 / 托管凭据，本轮未同步**
  - **Gitee（历史快照，main `2ccbdc0`）**：当时无 `gitee` remote、无私人令牌、无目标仓库 URL；`.gitee/pipeline.yml` 仅保留门禁与 Cloudflare Pages 发布适配。后续 Gitee 代码镜像已于 §4.10 / §4.11 接通，剩余缺口仅为 Gitee Go 的 Cloudflare Pages 发布段变量。
  - **GitLab**：无 GitLab Git remote、无推送令牌；仓内只有 GitLab OAuth 适配与配置，不构成源码镜像仓库。
  - **GitHub Pages**：`pages.yml` 仅保留 `workflow_dispatch` 手动入口，push 自动发布已注释暂停；生产主站仍走腾讯云 `deploy.yml`。
- **仍缺第三方生产凭据，保持 dev/console/off/disabled**
  - **短信**：需 `SMS_PROVIDER=aliyun`、`ALIYUN_SMS_ACCESS_KEY_ID`、`ALIYUN_SMS_ACCESS_KEY_SECRET`、`ALIYUN_SMS_SIGN_NAME`、`ALIYUN_SMS_TEMPLATE_CODE`；现有通用阿里云 AK/SK 变量名不对应短信配置，且缺签名名与模板码。
  - **支付**：微信需商户号、AppID、证书序列号、商户私钥、APIv3 密钥、平台公钥；支付宝需 APP_ID、应用私钥、支付宝公钥、HTTPS 回调地址；当前支付通道 `none/off`。
  - **地图**：需 `MAP_PROVIDER=amap` 与 `AMAP_KEY`；当前为 `dev`。
  - **推送**：需极光 `JPUSH_APP_KEY` + `JPUSH_MASTER_SECRET`，或 FCM `FCM_SERVICE_ACCOUNT_JSON` + `FCM_PROJECT_ID`；当前为 `dev`。
  - **AI**：需 `AI_PROVIDER` 与 `AI_API_KEY`，可选 `AI_BASE_URL` / `AI_MODEL`；生产为 `disabled`，研究前端仍保持本地 mock / 占位报告口径。
  - **OAuth**：各社交渠道 client ID / secret 未配置，`/meta` 中对应渠道保持 `off`。
- **合规保留**：未再抓取或读取 `hznzcn.com` 源站（含镜像与图床），已入库商品保留不动；缺凭据链路不伪造成功，也不把 debug APK 视为正式 release 包。

### 4.10 GitHub / Gitee 镜像对齐与 GitLab 阻断边界（main `79421a3`）

- **本地与 GitHub 主仓**：工作树干净，本地 `main`、`origin/main`、Gitee `main` 对齐在 `79421a398b0000fe54fac287632b8f1b2db9a666`；标签 `v0.0.1`、`v0.0.2` 已在 GitHub 与 Gitee。最新 CI `46291129702` ✓、deploy `46291129772` ✓；生产首页 200，`/healthz=ok`，`/meta` 为 `0.0.2 / production / demoMode=false / ai=disabled / sms=console / map=dev / push=dev`，公开商品 `total=18094`，一级分类 8 个；robots、sitemap、manifest、Service Worker、样例媒体均 200。
- **Gitee 镜像已对齐**：已配置 `gitee` remote `https://gitee.com/mallwm_admin/mim.git`。旧仓历史为改写前历史，与当前 `main` 无共同祖先；首轮按镜像口径以 `--force-with-lease` 将旧历史替换到 `60a6ae1`，随后文档提交快进到 `79421a3`，并补推 `v0.0.1`、`v0.0.2`。Gitee 远端 `version.json` 读取为 `0.0.2`，与本地基线一致。Gitee Go 门禁段可随 push 触发；发布段若要推 Cloudflare Pages，仍需在 Gitee 流水线配置 `MIXMAPP_API_BASE`、`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`CF_PAGES_PROJECT`；生产主站仍以腾讯云 `deploy.yml` 为准。
- **GitLab 镜像未接通**：本机无 GitLab Git remote、无推送令牌、无 `glab` / `gitlab` CLI，当前运行时也没有可调用的 GitLab MCP 工具。仓内 `services/api/config/oauth-providers.json` 中的 `gitlab` 只是网站 OAuth 登录适配，不是源码镜像仓库。接线前需提供 GitLab 实例地址、namespace / 项目路径与具备 write 权限的授权令牌。
- **GitHub Pages 手动发布已接通**：仓库 Pages 站点已按 GitHub Actions 构建类型启用，预览地址 `https://afdk1991.github.io/MixmAPP/`；手动运行 `46291666432` ✓，首页探针 200，API / 媒体基址注入到 `api.mixm.top` 与 `img.mixm.top`。`pages.yml` 的 push 自动发布段仍保持注释，后续不会随 `main` 推送自动更新 Pages。
- **GHCR 镜像已接通**：Image 工作流已从手动停用状态启用并手动运行 `46291626625` ✓；`ghcr.io/afdk1991/mixmapp` 已推 `latest` 与 `79421a398b0000fe54fac287632b8f1b2db9a666` 标签，迁移与容器启动冒烟通过。`image.yml` 的 push 自动构建段仍保持注释。
- **Android 最新产物**：手动运行 `46291640145` ✓，release AAB artifact `15322331829`（`mixmapp-release-aab-0.0.2`），debug APK artifact `15321769870`。该 AAB 仍由现有自签名 release keystore 签出，不等同应用商店审核通过；上架前需登记商店指纹或更换正式上传密钥。
- **仍缺第三方生产凭据**：支付、短信、地图、推送、AI、OAuth 真实联调仍缺完整渠道配置，保持 `disabled / off / console / dev` 保守口径，不伪造真实成功。

### 4.11 未接通边界复核（main `1753198`，2026-11-30）

- **GitLab 镜像仍未接通**
  - `git remote -v` 当前只有 GitHub `origin` 与 Gitee `gitee`，没有 GitLab Git remote；本机 `glab` / `gitlab` CLI 均未在 PATH，当前连接器也未提供可调用的 GitLab 仓库镜像工具。
  - `services/api/config/oauth-providers.json:457-473` 的 `gitlab` 条目是网站 OAuth 登录适配器配置；OAuth `CLIENT_ID` / `CLIENT_SECRET` 不能替代源码仓的 push token 或 SSH 写权限。
  - 接线条件：GitLab 实例地址（gitlab.com 或自托管实例）、namespace / 项目路径、具备 write 权限的授权令牌或部署密钥；补齐后才能添加 remote 并做 fetch / push 镜像。
- **第三方生产渠道仍保持保守关闭，未做真实联调**
  - 生产 `/meta` 快照（2026-11-30 复核）：`thirdParty.sms=console`、`wechatPay=off`、`alipay=off`、`map=dev`、`push=dev`、`ai=disabled`；OAuth 渠道字符串全部为 `off`；`onekey=dev`、`storage=local`。
  - 短信需 `SMS_PROVIDER=aliyun`、`ALIYUN_SMS_ACCESS_KEY_ID`、`ALIYUN_SMS_ACCESS_KEY_SECRET`、`ALIYUN_SMS_SIGN_NAME`、`ALIYUN_SMS_TEMPLATE_CODE`；微信支付需 `PAY_WECHAT_APP_ID`、`PAY_WECHAT_MCH_ID`、`PAY_WECHAT_SERIAL_NO`、`PAY_WECHAT_PRIVATE_KEY`、`PAY_WECHAT_API_V3_KEY`、`PAY_WECHAT_PLATFORM_PUBLIC_KEY`、`PAY_WECHAT_NOTIFY_URL`；支付宝需 `PAY_ALIPAY_APP_ID`、`PAY_ALIPAY_PRIVATE_KEY`、`PAY_ALIPAY_PUBLIC_KEY`、`PAY_ALIPAY_NOTIFY_URL`。
  - 地图需 `MAP_PROVIDER=amap` 与 `AMAP_KEY`；推送需极光 `JPUSH_APP_KEY` + `JPUSH_MASTER_SECRET`，或 FCM `FCM_SERVICE_ACCOUNT_JSON` + `FCM_PROJECT_ID`；AI 需 `AI_PROVIDER`、`AI_API_KEY`，可选 `AI_BASE_URL` / `AI_MODEL`；OAuth 各渠道需对应 client ID / secret 与回调地址。
  - 本地 `.secrets/alibabacloud.env` 只有通用 `ALIBABA_CLOUD_ACCESS_KEY_ID` / `ALIBABA_CLOUD_ACCESS_KEY_SECRET`，`.secrets/tencentcloud.env` 只有通用 `TENCENTCLOUD_SECRET_ID` / `TENCENTCLOUD_SECRET_KEY`；这类通用云 AK/SK 不等价于短信、支付、地图、推送、AI 或 OAuth 的渠道凭据。
- **Gitee 代码镜像已同步，Cloudflare Pages 发布段仍未接通**
  - Gitee remote 为 `https://gitee.com/mallwm_admin/mim.git`，远端 `main` 已与 GitHub `origin/main` 对齐到 `1753198a631a46d35a062d4c7ee4f1eca5660dcf`。
  - `.gitee/pipeline.yml:45-58` 的 publish 阶段执行 `node scripts/deploy-static.mjs`；`scripts/deploy-static.mjs:20-25,48-55` 要求 `MIXMAPP_API_BASE` 为绝对 API 基址，并要求 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`，可选 `CF_PAGES_PROJECT`。
  - 当前可核对的 GitHub Secrets / Variables、本地环境与本地 `.secrets` 中没有形成 Gitee Go 静态发布所需的 Cloudflare 部署配置；本轮未执行 Cloudflare Pages 发布，也不把 GitHub Pages 手动预览或 GHCR 手动镜像误记为 Gitee Go 发布成功。
  - 生产主站仍以腾讯云 `deploy.yml` 为准；Gitee 流水线当前可核验的是门禁 / 构建段，静态发布段需补齐上述变量后再做最小发布冒烟。

---

## 5. 统一功能结构与扩展方案

### 5.1 页面层级与入口

```
tabBar（4 项，switchTab，不可带参，navigation.ts:8-13）
├── 首页 home            ── Hero 定位 / 搜索入口 / 运营位 / 推荐分类 / 精选有限列表
├── 商城 mall            ── 类目树 / 规格 / 搜索 / 分页列表
├── 购物车 cart          ── requireAuth
└── 通行证 me            ── 资料 / 绑定 / 订单 / 收藏 / 条件入口(助手、后台) / 设置

二级页（navigateTo，ROUTES 常量收口）
├── 商品详情 mallDetail（公开读 + 评论）
├── 订单 orders / 收藏 favorites
├── 登录 login / 注册 register
├── 关于 about / 隐私 legalPrivacy / 注销 accountDelete / 本机数据 localData
├── 研究 research / researchDetail（AI 未开通时隐藏；可演示环境下为本地 mock）
└── 助手 assistant（条件渲染，AI 通道回退态）

深藏后台
└── admin（x-admin-token 门禁；/admin/console/* 运营台 Cookie 会话，前端控制台待补）
```

入口规则：页面跳转只引用 `routes.ts` 常量，禁止页面内写 `/pages/...` 字面量；`routes.ts` 与 `pages.json` 必须一一对应（`repo-lint.mjs` 强制，`routes.ts:1-9`）。

### 5.2 路由与契约分层

```
contracts（zod schema + DTO type，packages/contracts/src/index.ts）
   │  输入校验口径、分页白名单、DTO 形状单一收口
   ▼
api 模块 / 适配器（services/api/src/modules/*, adapters/*）
   │  业务规则、双驱动存储调用、第三方渠道门禁（PROVIDER_DISABLED）
   ▼
路由（services/api/src/routes/*）
   │  zod parse 校验、requireAuth / admin 门禁、限流、错误归一
   ▼
前端数据层（apps/app/src/api/*.ts）
   │  apiRequest 统一错误归一、401 刷新、auth:false/true、类型对齐契约
   ▼
页面（apps/app/src/pages/**）
      只消费数据层结果，按空态 / 加载态 / 错误态兜底，不塞 mock 假数据
```

证据：前端 `client.ts` 直接引入 contracts 类型；评论路由 `import { commentCreateSchema, commentQuerySchema } from '@mixmapp/contracts'`（`comments.ts:2`）；研究页类型本地定义、待后端契约落地后替换（`research.ts:5-9`）。

### 5.3 后续新增类别接入模板

新类别先落状态标注与信息入口，再补契约 / 路由 / 页面；禁止先做假链路。

1. **状态标注与信息入口（先行）**
   - 在 `routes.ts` 增加路由键，`pages.json` 同步注册（一一对应，否则 repo-lint 判红）；
   - 页面先做只读信息入口 / 占位说明，状态标 `planned` / `inquiry` / `unavailable`；缺凭据能力标 `disabled`，外部不可用标 503 口径；
   - 跨行业不做的方向（医疗 / 金融建议 / 休闲）只放能力地图与合规边界说明，不建假页面。
2. **契约层**：`packages/contracts/src/index.ts` 新增 zod schema（入参白名单 / 长度 / 枚举）与 DTO type；分页档位复用现有白名单口径。
3. **后端模块**：`modules/<x>.ts` 走双驱动（参照 `modules/mall.ts` favorites 段与 `db/types.ts` 接口），不自造第三套存储抽象；第三方依赖经适配器 + ProviderRegistry 门禁，缺凭据抛 `PROVIDER_DISABLED`。
4. **后端路由**：`routes/<x>.ts`，公开读 / requireAuth / admin 边界按 §3.3 划分；在 `app.ts` 注册路由变量；PG 迁移 `infra/sql/00XX_<x>.sql`，memory 与 postgres 双实现。
5. **前端数据层**：`api/<x>.ts` 走 `client.apiRequest`（`auth:false` 或登录态）；错误归一交 client，页面只做空态兜底。
6. **测试**：`services/api/test/<x>.test.ts`，memory 驱动；公开读 / 鉴权 / 422 / 本人标记 / 分页总数按链路逐条覆盖。
7. **静态化评估**：只读目录 / 类目 / 详情字段纳入 SSG 候选；个人化与价格库存不静态化。

### 5.4 状态判定口径（复用规范 §4 枚举）

| 状态 | 判定条件 |
| --- | --- |
| live | 契约 / 模块 / 路由 / 前端数据层 / 页面链路齐备，且有测试或命令证据；内部能力注明门禁范围 |
| inquiry | 商品级占位：询价 / 0 元 / 缺货，服务端拦截加购下单，前端联系报价引导 |
| demo | 前端 mock 或只读演示，未接后端；或后端路由在但外部通道 dev 回退，须显式标注演示口径 |
| disabled | 缺凭据，运行时 503 `PROVIDER_DISABLED`，不落单 / 不伪造成功 |
| planned | 未开通仅标注；或链路在途但未经 QA 实测，不计 live |
| unavailable | 本项目方向不做（医疗、金融建议、生活休闲） |

---

## 6. 交付文件清单（QA 轮回填）

> 范围：本轮「全量开发」在既有工作树在途改动之上新增 / 修改的文件；他人在途改动（上一轮顶栏收口、富化、Android 壳等）不在本表重复列示。测试证据列对应 `.tmp/qa-2026-11-29/` 日志与本轮命令实测。

### 6.1 后端：评论链路 + 媒体协商 + 安全修复

| 新增 / 修改文件 | 对应模块 | 关键功能 | 静态 / 动态 | 测试证据 | 未完成项 |
| --- | --- | --- | --- | --- | --- |
| `packages/contracts/src/index.ts`（修改，评论段） | 契约 | `commentQuerySchema` / `commentCreateSchema` / `CommentDto` / `CommentListDto` / 白名单 10/20/50 | — | `pnpm typecheck` contracts Done；评论 zod 用例由 `comments.test.ts` 覆盖 | — |
| `services/api/src/modules/comments.ts`（新增） | 电商-评论 | 公开读 approved 分页 / 写入落库 / HTML 与昵称标签剥离 / `mine` 标记 | 动态 | `comments.test.ts` 6 例通过；全量 249 passed | 审核队列、注销级联脱敏 |
| `services/api/src/routes/comments.ts`（新增） | 电商-评论 | `GET /mall/comments` 公开读（可选登录态）/ `POST /mall/comments` requireAuth；422 入参归一 | 动态 | 门禁「评论 POST / GET / 路由注册」✓；定向单测覆盖 401/422 | 无独立 per-user 限流 |
| `services/api/src/db/types.ts`（修改） | 存储抽象 | `CommentRecord` + `store.mall.comments` 接口（listApproved / countApproved / insert） | — | api typecheck Done | — |
| `services/api/src/db/memory.ts`（修改） | 存储-memory | 内存数组驱动评论段，`close()` 清空 | 动态 | `comments.test.ts`（memory 驱动）6 例通过 | — |
| `services/api/src/db/postgres.ts`（修改） | 存储-PG | PG 驱动评论段 + `mapComment` 行映射；分类计数按 `listed is not false` 与 `c1_id`/子孙 `c3_id` 实时聚合，不依赖导入缓存 | 动态 | 类型对齐；全量 API 测试 249 passed；PG 集成测试无库跳过 | 实时计数查询需随部署在生产 PG 复核 |
| `infra/sql/0025_comments.sql`（新增） | 数据库迁移 | `product_comments` 表 + 索引 `(target_type,target_id,created_at desc)` | — | 门禁「评论 SQL 迁移」✓；未执行活库 migrate | 活库迁移待部署窗口验证 |
| `services/api/test/comments.test.ts`（新增） | 测试 | 6 例：approved 隔离 / 401 / 422 入参 / mine 标记 / 分页总数 / HTML 剥离 | — | `✓ test/comments.test.ts (6 tests)`，见 `test.log` | PG 集成用例待补 |
| `services/api/src/app.ts`（修改） | 应用装配 | import 并在 `/api/v1` 作用域注册 `commentsRoutes` | — | api typecheck Done；门禁「评论路由已注册」✓ | — |
| `services/api/src/lib/validate.ts`（修改） | 类型增强 | FastifyInstance `comments` 装饰器类型 | — | api typecheck Done | — |
| `services/api/src/routes/media.ts`（修改） | 媒体 | WebP Accept 协商 / `Vary: Accept` / immutable 长缓存 | 静态 + 动态 | 门禁「media.ts 三件套 / Accept / Vary / immutable」4 项 ✓ | 批量 WebP 产物依赖离线 Python 工具 |
| `services/api/src/modules/auth.ts`（修改，安全 F1） | 鉴权 | refresh 换发补冻结状态复检：`status !== 'active'` → 403 FORBIDDEN | 动态 | api test 249 passed 无回退；typecheck Done | — |
| `services/api/src/routes/admin.ts`（修改，安全 F2） | 管理面 | `x-admin-token` 比较改 `safeEqual` 常量时间 | 动态 | admin 相关测试通过；lint ✓ | — |
| `services/api/src/routes/meta.ts`（修改，安全 F2） | 元信息 | `isAdminCall` 比较改 `safeEqual` | 动态 | 同上 | — |
| `services/api/src/routes/admin-console.ts`（修改，安全 F3） | 运营台 | 审计 / 封禁 IP 由 XFF 首段改 `clientIpOf` 最后一跳口径 | 动态 | admin-console 测试通过；lint ✓ | — |

### 6.2 首页重构与前端评论区

| 新增 / 修改文件 | 对应模块 | 关键功能 | 静态 / 动态 | 测试证据 | 未完成项 |
| --- | --- | --- | --- | --- | --- |
| `apps/app/src/pages/index/index.vue`（修改） | 电商-首页 | 新增首屏 Hero：定位文案、能力标签、商城/助手入口；保留既有搜索、快捷入口、通行证卡、运营位、推荐分类、商品分页与终端覆盖；首屏仍为 20 条精选，未筛选全站总数优先取商品摘要；价格/库存/账号状态走动态 API | 静态壳 + 动态数据 | `pnpm typecheck` ✓、`pnpm lint` ✓、`pnpm build:h5` ✓；本地同源预览复测 20 张商品卡、9 个分类节点、6 个推荐分类、25 张已加载图片、0 破图，商品缩略图 480×480，全站总数 18,100；390/1280 截图归档 `.tmp/shots-home-2026-11-29/` | 公网 DNS 停放未恢复；真机弱网与首屏 LCP 待生产环境复测 |
| `apps/app/src/api/comments.ts`（新增） | 前端数据层 | 评论读 / 写数据层；类型与白名单复用 `@mixmapp/contracts`；错误归一交 client，不塞 mock | 动态 | `pnpm --filter @mixmapp/app typecheck` ✓；repo-lint ✓ | — |
| `apps/app/src/pages/mall/detail.vue`（修改） | 电商-评论 | 评论区：骨架 / 错误态重试 / 空态 / 登录引导 / 发表框 2–500 字 / 字数统计 / 加载更多 / 本人标记 / 相对时间；纯文本插值，无 `v-html` | 动态 | app typecheck ✓；未跑真机 / H5 联调截图 | 评论翻页未接 `onReachBottom` 自动追加 |
| `services/api/test/comments.test.ts`（修改） | 测试 | 分页用例改为三个账号分摊 12 条，避开单用户分钟评论桶；保留 approved 隔离、401、422、mine、HTML 剥离覆盖 | — | 全量 API 测试 **249 passed / 9 skipped**；评论定向 6 例通过 | PG 活库集成仍跳过 |

### 6.3 SSG / SEO / 构建链路

| 新增 / 修改文件 | 对应模块 | 关键功能 | 静态 / 动态 | 测试证据 | 未完成项 |
| --- | --- | --- | --- | --- | --- |
| `scripts/build-ssg.mjs`（修改） | 静态化 | 修复分类页 JSON-LD 括号顺序；meta 属性空白折叠；价格 / 库存 / 可用性不进静态快照（Offer 仅留 URL，描述与规格剥离库存价格片段） | 静态 | 产出 509 文件；507 HTML 价格 / 库存 / 个人化扫描命中 0；门禁 35/35 ✓ | 仅 Top 500 商品；干净 URL 映射未配 |
| `scripts/generate-seo.mjs`（修改） | SEO | 注入前剥离旧壳重复的 `__MIXMAPP_API_BASE__` / `__MIXMAPP_MEDIA_BASE__` 脚本，消除二次注入 | 静态 | 离线降级演练通过；`build:h5` 产物 index.html 含 Organization/WebSite JSON-LD | H5 商品快照缺 BreadcrumbList；商城快照无 JSON-LD |
| `scripts/build-h5.mjs`（修改） | 构建链路 | `resolveMediaBase()` 按环境变量 > `api-base.json.mediaBase` > 默认 `https://img.mixm.top` 注入媒体源；末尾 SEO 兜底按 JSON-LD 标记幂等补跑 `generate-seo.mjs --dist <outDir>`，异常只告警不阻断 | — | `pnpm build:h5` exit=0；`index.html` 双基址注入已核；浏览器商品图命中 `img.mixm.top` 缩略图 | 兜底分支未经全量重建后的二次产物比对 |
| `scripts/verify-jamstack.mjs`（修改） | 门禁 | 修复 ESM 内误用 `require` 崩溃（`readdirSync` 改具名导入）；SQL 路径对齐 `0025_comments.sql`；WebP 脚本存在性改为 media.ts 三件套运行时校验（非空壳假通过） | — | `verify-jamstack.mjs` 35 通过 / 0 失败 | — |
| `release/ssg/`（产物，gitignored） | 静态化 | 首页 1 + 分类 6 + 商品 500 + sitemap.xml（507 loc）+ robots.txt，6.46 MB | 静态 | 门禁静态化 / SEO 17 项 ✓；robots 含 `Disallow: /api/` 与 Sitemap | 其余 ~14,537 条商品未出静态页 |

### 6.4 文档 / 证据

| 新增 / 修改文件 | 对应模块 | 关键功能 | 测试证据 |
| --- | --- | --- | --- |
| `docs/50-full-dev-module-matrix-2026-11-29.md`（本文档） | 文档 | 14 行类别矩阵 + 路由/API 现状表 + 动静分工 + 扩展模板 + 交付清单 + Open Risks | 状态行号证据见 §2 / §8 |
| `.tmp/50-module-matrix-inventory-2026-11-29.md` | 文档草稿 | 盘点原始命令口径与命中 | — |
| `.tmp/seo-static-audit.md` | SEO 审计 | SSG 产物统计、标签齐全度扫描、未完成项 | 配套 `.tmp/audit-ssg.mjs`、`.tmp/audit-seo-dist.mjs` |
| `.tmp/security-audit-2026-11-29.md` | 安全审计 | 六维取证、已修 4 类缺陷（F1–F4）、遗留 R1–R11 | 修复后 typecheck / lint / 249 passed 无回退 |
| `.tmp/qa-2026-11-29/` | QA 证据 | 7 步门禁日志 + `summary.json` | 见 §4.3 第 4 条 |
| `.tmp/preview-benchmark.mjs`（本地预览，gitignored） | 联调辅助 | 托管 H5 产物并把未夹具化的 `/mixmapp/api/v1/*` 同源反代到上游；HTML 注入同源 API 基址，规避本地 4173 跨域 CORS | 浏览器侧 DOM 复测 20 卡 / 9 分类 / 6 推荐 / 0 破图 |
| `.tmp/check-home-dom.mjs`（本地探针，gitignored） | QA 探针 | CDP 读取首页 `API_BASE`、卡片数、分类数、推荐数、图片数 / 破图数、媒体请求与首屏文本 | 输出 `cards=20, categories=9, hot=6, images=25, broken=0, total=18,100`，媒体请求命中 `https://img.mixm.top/...-480.jpg` |

### 6.5 主题令牌与页面节奏收口（2026-11-30）

| 新增 / 修改文件 | 对应模块 | 关键功能 | 测试证据 | 未完成项 |
| --- | --- | --- | --- | --- |
| `apps/app/src/uni.scss`（修改） | 主题令牌 | 新增 `$shell-hover`、`$line-strong`、`$page-x`、`$section-y`、`$grid-gap` 映射 | `pnpm lint` ✓；`pnpm typecheck` ✓；`build:h5` ✓ | — |
| `apps/app/src/styles/theme.scss`（修改） | 全局主题 | 明暗双主题补齐悬浮面 / 强调描边 / 页面留白 / 区块间距 / 网格间距令牌；新增 `.mx-page`、`.mx-panel`、`.mx-list`、`.mx-grid`、`.mx-hero` 等共享原语；卡片与面板补 hover 表面、发丝描边和输入框 focus 描边；桌面断点三 / 四列网格 | `verify-jamstack.mjs` **35 通过 / 0 失败**；本地 390 / 1280 宽度复测无横向溢出、0 破图 | 局部旧页面样式尚未全部迁移到新增 `mx-*` 共享原语；本轮以令牌收口、表面反馈和间距节奏为主 |
| `apps/app/src/pages/{assistant,me/favorites,orders,cart,mall,settings/about,settings/local-data,me,admin}/index.vue` 等 9 个页面（修改） | 页面节奏 | 根容器横排留白统一到 `$page-x`；页头去掉重复横排内边距，由根容器提供左右留白；后台深场页头保持纵向节奏 | 本地 H5 预览逐路由探测 18 个页面：`scrollWidth ≤ clientWidth`、`badImages=0`；控制台错误仅为本地静态站访问生产 API 的预期 CORS 拦截 | 生产同域页面需在部署后复测数据态与真实视觉 |

> 本轮门禁：API 测试 **254 passed / 9 skipped**（PG 集成测试在无本地库环境跳过）；`build:api` ✓；`build:h5` ✓（325 个静态快照，3000 个商品 URL + 83 个分类 URL，H5 产物 4279.1 KB）；`provider-readiness.mjs` 阻断项 **0**（development 口径 sms=console、pay=none、map=dev、push=dev）。

---

## 7. Open Risks 与遗留项（QA 轮回填）

### 7.1 本轮已收口（原占位项）

| 编号 | 原风险 | 处置与命令证据 |
| --- | --- | --- |
| R1 | 评论链路在途、无测试、未验收 | **已收口**：`comments.test.ts` 6 例通过；全量 `pnpm test` 249 passed / 9 skipped；typecheck / lint / build:api / build:h5 全绿（`.tmp/qa-2026-11-29/summary.json`） |
| R2 | verify 脚本 SQL 路径 `0002_comments.sql` 与实际 `0025` 不一致 | **已收口**：门禁脚本路径对齐 `0025_comments.sql`；评论 SQL 校验 ✓ |
| R3 | 助手 / 研究状态口径 | **已收口**：助手与研究均按 `/meta` 的 AI 快照条件渲染；生产 `ai=disabled/off` 或快照读取失败时隐藏对话 / 提问 / mock 报告。`dev/on` 可演示环境下，助手保留本地回显通道，研究仍由本地 mock 承接；真实 `/ai/research` 待 AI 凭据与后端契约落地 |
| R4 | 模块 / 路由计数漂移 | **已复核**：modules 13、routes 14、SQL 迁移 25（含 comments 与 0024 富化） |
| R6 | SSG / SEO 未进构建链路、产物未构建 | **已收口**：`release/ssg/` 509 文件；`build-h5.mjs` 末尾 SEO 兜底步骤接入；门禁 35/35 |
| R7 | 媒体协商缺口 | **已收口**：`media.ts` WebP 协商 / Vary / immutable 三件套 ✓；Node 侧无编码器，批量 WebP 仍走离线 Python 工具 |

### 7.2 遗留 Open Risks（按建议顺序）

| 编号 | 等级 | 风险 / 不一致 | 当前证据 | 建议下一步 |
| --- | --- | --- | --- | --- |
| O1 | 中 | 密码登录无账号级失败计数 / 锁定，仅全局单 IP 60 次/分桶；分布式下同 IP 多账号爆破、换 IP 撞库不受账号级约束 | `app.ts` 限流桶；`modules/auth.ts` 密码登录路径；安全报告 R1 | 增加 per-account（+ per-IP）失败计数：连续 N 次失败短时锁定，成功清零；计数落库或共享缓存 |
| O2 | 中 | `www / gray / preview / test` 四个 nginx vhost 缺 HSTS 与 CSP；API 与 cloud vhost 已齐全 | 安全报告 R2；`infra/nginx/` | 发布配置侧补齐 HSTS 与 CSP，先在灰度 vhost 验证不破坏静态资源 / 内联脚本；本轮约束未改线上配置 |
| O3 | 中 | 外部渠道未真实联调：短信 / 支付 / 地图 / 推送缺凭据；支付退款链路不在当前范围 | `docs/49` §4、§8；`provider-readiness.mjs` 阻断项 0（dev 口径） | 凭据齐备后按 `docs/49` §6 上线清单逐项冒烟；最小金额真实支付一笔并验回调幂等 |
| O4 | 低 | 评论 POST 无独立 per-user 阈值，共享全局桶；无敏感词 / 重复内容去重 | `routes/comments.ts`；安全报告 R3 | 放量后加 per-user 分钟 / 日级独立阈值与去重 |
| O5 | 低 | 评论注销级联未接入：PG `author_id on delete set null` 兜底留行，memory 驱动未清除 / 脱敏；审核队列未做（`pending` 保留但写入恒 approved） | `modules/comments.ts`；`db/postgres.ts`；安全报告 §5 | 把 comments 纳入 `DeletionCascadeCounts` 与双驱动 erase 路径；补后台审核接口 / 界面 |
| O6 | 低 | 限流桶 / 短信日计数 / 后台会话为进程内存态，多实例不共享 | 安全报告 R4；`app.ts`、`modules/auth.ts`、`modules/admin-console.ts` | 水平扩实例前迁共享存储（Redis / DB） |
| O7 | 已收口 | 生产 AI `dev` 或无 Key 不再返回可被误当成模型回答的回显；`DisabledAiProvider` 明确抛 `PROVIDER_DISABLED`，能力快照下发 `disabled`，前端隐藏助手入口并展示未开通说明；本地开发仍保留 `DevAi` 联调回显 | `adapters/ai.ts`；`config.ts` `capabilitySnapshot()`；`apps/app/src/api/client.ts`；`pages/assistant/index.vue`；`test/provider-adapters.test.ts`、`test/provider-readiness.test.ts` | 凭据齐备后接入真实 OpenAI 兼容通道并做最小联调 |
| O8 | 低 | 账号昵称 / 简介（`PATCH /me`）服务端只做长度校验，未剥标签；当前前端纯文本渲染、无 `v-html` 兜底 | 安全报告 R6；`contracts/index.ts` 资料 schema | updateProfile 入库前统一标签剥离，展示侧保持纯文本 |
| O9 | 低 | 打包产物需复核不含 `.secrets/`、`*.keystore`、`*.jks`、明文 AK/SK；本地 `.pre-security.bak` 勿进发布包 | 安全报告 R7、R9；`.gitignore:44-49` | CI / 打包步骤加产物扫描；keystore 走签名流水线单独注入 |
| O10 | 低 | JWT 未设 `audience`；上传签名密钥 `STORAGE_SIGN_SECRET` 留空时回落 `JWT_SECRET`，两类签名共用密钥域 | 安全报告 R8；`lib/jwt.ts`、`adapters/storage.ts`、`.env.example` | JWT 补 `aud` 并校验；上传签名使用独立密钥分离轮换 |
| O11 | 低 | refresh 令牌家族复用未做联动吊销；单发行方风险有限 | 安全报告 R10 | 视账号安全等级决定是否上 family 级吊销 |
| O12 | 低 | SSG 仅 Top 500 商品静态化；干净 URL（`/mall/detail/<id>`）与物理目录（`product/`、`category/`）的 nginx / 静态托管映射未配置；两套站点基址不一致（SSG `cloud.mixm.top` vs H5 SEO `www.mixm.top`）；H5 商品快照缺 BreadcrumbList、商城快照无 JSON-LD | `.tmp/seo-static-audit.md` 未完成项 2–5 | 上线前统一站点基址环境变量；补静态托管 rewrite 规则；按流量优先级扩 SSG 商品范围；补 H5 快照结构化数据 |
| O13 | 低 | PG 评论路径未在真实库跑通：`postgres.integration.test.ts` 无库环境整体跳过；`0025_comments.sql` 未执行活库 migrate | `.tmp/qa-2026-11-29/test.log`（9 skipped） | 准备 PG 集成测试库后跑通双驱动；部署窗口执行迁移并核对索引 |
| O14 | 信息 | 生产 CORS 白名单内置 localhost / 127.0.0.1 / capacitor://localhost 等壳来源；公网页面不会向这些来源发起带凭据请求 | 安全报告 R11；`config.ts` `BUILTIN_CORS_ORIGINS` | 下次配置评审复核内置清单必要性 |
| O15 | 信息 | 最终提交已排除本地会话令牌、QA 截图、备份、导入清单 CSV 与富化 out 目录；工作树与 `origin/main` 对齐，未改 DNS / NS / 注册商 | 最终 `git status -sb` 为 `## main...origin/main`；`.gitignore` 排除 `/session.json`、`/audit/`、`*.pre-security.bak`、`/docs/*inventory*.csv`、`/tools/product-enrichment/out/` | 后续并行改动继续按路径区分源码/文档/资产与本地临时产物 |
| O16 | 低 | `provider-check` 自检仅覆盖 sms / pay / map / push；ai、storage 未纳入 readiness 自检口径 | `lib/provider-check.ts:13`（`ProviderKey` 联合类型） | 评估把 ai / storage 纳入 `provider-readiness.mjs` 自检清单 |
| O17 | 信息 | 当前生产主域 `mixm.top` / `www.mixm.top` 已解析到源站并通过健康检查；旧域 `www.mix.top` 仍为停放跳转页，与主域不是同一解析状态，需确认是否仍属于项目域名 | 生产探针：`https://www.mixm.top/` 200，`https://api.mixm.top/mixmapp/api/v1/healthz` 200；`https://www.mix.top/` 114 字节停放页 | 域名归属确认后统一旧域跳转 / 证书 / CORS / 媒体源口径；若废弃则从配置与文档移除 |
| O18 | 低 | 分类实时计数已随 API 发布到生产；摘要总数 18,100，一级分类合计 18,094，差额 6 条商品缺少有效 `c3_id` / `c1_id` 映射，未归入任何一级分类 | 生产 `/mall/categories?parent=root` 与 `/mall/products/summary` 探针；`db/postgres.ts` `listChildCategories` | 后续目录清洗：补齐 6 条孤儿商品分类映射，或在分类树增加「未分类」兜底节点；再核对各分类 count 与 `/mall/products?cat=` 筛选条数一致 |

### 7.3 边界声明（合规口径）

- **unavailable**：金融授信 / 贷款 / 保险 / 理财建议、医疗医药（挂号 / 问诊 / 处方 / 健康档案）、生活休闲（旅游 / 美食 / 娱乐）——全仓 `apps/app/src`、`services/api/src`、`packages/contracts/src` 检索无业务命中；不做假页面、假凭据、假第三方能力。
- **支付仅交易通道**：`/pay/*` 只处理下单、回调验签、状态流转与凭证，不构成金融服务；缺商户凭据 503 `PROVIDER_DISABLED` 且不落单。
- **信息类中性展示**：研究 / 教育科研 / 工程选型 / 产品研发参考仅做中性信息梳理，不出具医疗诊断、法律意见、贷款 / 保险 / 理财建议。

---

## 8. 证据索引

### 8.1 前端

- 路由表：`apps/app/src/routes.ts:10-29`
- 页面注册与 tabBar：`apps/app/src/pages.json:2-85,105-130`
- 跳转收口：`apps/app/src/navigation.ts:8-13,70-90`
- API 基址与错误归一：`apps/app/src/api/client.ts:24-80,688-709,782-849`
- 商城数据层：`apps/app/src/api/mall.ts:114-136,224,298-321`
- 研究 mock 数据层：`apps/app/src/api/research.ts:1-10,83-192,269-283`
- 评论数据层：`apps/app/src/api/comments.ts:1-47`
- 首页：`apps/app/src/pages/index/index.vue:34-48,99-134,563,620-622,692,882,987`
- 商城列表：`apps/app/src/pages/mall/index.vue:373-385,458-471,711-775,972-989`
- 详情评论区：`apps/app/src/pages/mall/detail.vue:264-314`
- 通行证 / 助手入口条件：`apps/app/src/pages/me/index.vue:344-440,480,513,516,648`
- 本机数据清理：`apps/app/src/pages/settings/local-data.vue:7-12,68-80`

### 8.2 后端

- 应用装配 / 安全头 / 限流 / 注册：`services/api/src/app.ts:86-123,191-209,285-306`
- 鉴权路由：`services/api/src/routes/auth.ts`；OAuth：`routes/oauth.ts`；账号：`routes/me.ts`；设备：`routes/device.ts`；地址：`routes/address.ts`
- 商城：`services/api/src/routes/mall.ts`；模块 `modules/mall.ts:134-144,198-253,272-347,678-681`
- 首页：`services/api/src/routes/home.ts:14-17`
- 评论：`services/api/src/routes/comments.ts:9-37`；`modules/comments.ts:16-22,54-94`
- 集成 / 支付 / 地图 / 存储 / AI：`services/api/src/routes/integrations.ts:57-137,140-199`
- 管理面：`services/api/src/routes/admin.ts:14-22,35-60`；运营台：`routes/admin-console.ts:83-100,104-267`
- 元信息 / 健康：`services/api/src/routes/meta.ts:17-92`
- 支付门禁：`services/api/src/modules/pay.ts:99-126,177,239`
- 短信生产禁用：`services/api/src/adapters/sms.ts:33-39,114-116`
- AI 适配器：`services/api/src/adapters/ai.ts:27,58-73`
- 双驱动：`services/api/src/db/types.ts:363,779-789`；`db/memory.ts:995-1016`；`db/postgres.ts:1836-1879`
- 留存定时器：`services/api/src/index.ts:97-108`

### 8.3 契约 / IDs / 脚本 / 配置

- 契约：`packages/contracts/src/index.ts`（鉴权 / 商城 / 订单 / 收藏 / 地址 / 满减 / 评论 `:1046-1100` / AI schema）
- IDs：`packages/ids/src/index.ts:7-16`
- SSG 引擎：`scripts/build-ssg.mjs:1-19`
- Jamstack 门禁：`scripts/verify-jamstack.mjs:20-31,70,77-119`
- 就绪自检：`scripts/provider-readiness.mjs`；`lib/provider-check.ts:13,47-85`
- 环境样例：`.env.example:53-55,59,146-157,161,182,187-190`
- 目录快照：`tools/egluosi-importer/source/catalog.json`（36,896,116 字节；条数口径见规范 §1）
- 第三方就绪口径：`docs/49-provider-readiness-2026-11-26.md`
- 托管平台矩阵（另一维度，勿混用）：`docs/08-platform-matrix.md`

### 8.4 参考规范

- `.tmp/full-dev-spec.md` §1 基线、§2 18 路由、§3 评论契约、§4 类别口径、§5 验收命令、§6 参考文件
