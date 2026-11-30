# MixmAPP 全站页面重研矩阵（2026-11-30）

> 基线：main `c51fe416af99c0e647bd38ab0273cc39c48dbb69`；lint、typecheck、API 测试、API/H5 构建均已通过。
> 本矩阵用于 Wave 1 共享组件抽取与后续逐页重研。后端 Fastify API、Zod 契约、数据库与生产数据保留不动；前端页面、组件、交互状态和视觉层级按现有契约重构。

## 1. 路由与页面清单

| 路由 | 页面 | 数据 / API 模块 | 必须覆盖的状态 | 已知边界 | 迁移 Wave |
| --- | --- | --- | --- | --- | --- |
| `home` | 首页 | `metaApi`、`mallApi.listProducts`、`mallApi.listProductsSummary`、`homeApi.getAds`、`homeApi.getRecommendedCategories`、`mallApi.listCategories/listCategoryChildren`、`session`、购物车角标 | 加载、空态、错误重试、游客、登录态、分类选中、运营位、推荐商品、桌面导航 | 商品流必须来自真实商城接口，不补 mock 商品；第三方开关只展示 `/meta` 下发口径 | Wave 2 |
| `mall` | 商城列表 | `fetchMallProducts`、`fetchMallProductSummary`、`mallApi.listCategoryChildren`、`mallApi.listSpecOptions`、`mallApi.listFavoriteItems/addFavorite/removeFavorite`、`mallApi.addToCart`、购物车角标 | 加载骨架、空态、错误重试、搜索、分类/规格筛选、排序、分页、匿名门禁、收藏态、桌面网格 | 询价、缺货、货源待确认、登录可见必须分别呈现；匿名与登录视角价格库存不得混用 | Wave 2 |
| `mallDetail` | 商品详情 | `fetchMallProduct`、`mallApi.favoriteState/addFavorite/removeFavorite`、`mallApi.addToCart`、`listComments/postComment`、`session`、SEO | 加载、错误、商品缺失、游客、登录、规格/包装、库存门禁、收藏、评论读/写、吸底动作 | 评论公开读只返回已通过内容；未登录评论动作回到登录/提示；不补假评论 | Wave 2 |
| `cart` | 购物车 | `mallApi.getCart/updateCart/removeCart/clearCart/createOrder`、`addressApi`、`integrationsApi.map.regeo`、购物车角标 | 加载、空车、错误、勾选、步进、包装换算、失效行、地址/定位、优惠汇总、结算、支付关闭态 | 失效行不进单；地图/支付缺凭据时保持 dev/off 兜底，不伪造支付成功 | Wave 2 |
| `orders` | 订单列表 | `mallApi.listOrders/orderSummary/cancelOrder`、`integrationsApi.pay.createOrder`、`providerState` | 加载、空态、错误、状态筛选、分页、订单票据、取消、支付发起、待支付/已发货/已完成等状态 | 支付渠道 `off` 时只展示保守状态；重复取消与幂等口径沿用后端 | Wave 2 |
| `favorites` | 收藏夹 | `mallApi.listFavoriteFolders/listFavoriteItems/removeFavorite/setDefaultFavoriteFolder/copyFavoriteFolder/clearFavoriteFolder/createFavoriteFolder/renameFavoriteFolder/deleteFavoriteFolder/moveFavoriteItem` | 加载、空夹、错误、夹切换、收藏条目、默认夹、新建/改名/删除/复制/清空/跨夹移动、游客态 | 他人夹按 404/不存在处理；页面不实现第二套收藏规则 | Wave 2 |
| `me` | 通行证 | `session`、`meApi.update/changePassword/bindUsername/bindPhone/bindEmail/unbindOAuth`、`mallApi.orderSummary/favoriteSummary`、`metaApi`、`deviceApi.reportContext`、主题存储 | 游客、登录、资料编辑、绑定/解绑、设备快照、订单/收藏摘要、主题切换、第三方关闭态 | 头像更新走现有媒体/上传链路；OAuth 渠道未启用时不展示可点入口 | Wave 3 |
| `login` | 登录 | `authApi.loginByPassword/loginBySms`、`authApi` OAuth 发起/回跳、`session`、隐私回跳 | 密码/短信/OAuth 模式、验证码限流、错误、游客、隐私同意、登录后站内回跳、渠道关闭 | 回跳只接受站内路径或同源 URL；OAuth 缺 code/SDK 时给明确未配置提示 | Wave 3 |
| `register` | 注册 | `authApi` 注册/验证码、`applyAuth`、`loginByOAuth`、隐私同意凭证 | 多方式注册、验证码、隐私同意、错误、账号合并提示、OAuth 回跳、重复注册 | 同意凭证按现有审计字段写入；不绕过隐私门禁 | Wave 3 |
| `about` | 关于 | `metaApi.get`、`getDeviceSnapshot/networkTypeLabel`、`session`、`APP_VERSION`、`API_BASE/API_BASE_SOURCE` | 加载、错误、游客、登录、运行环境、第三方能力开关、本机信息、链接动作 | 能力为空时说明未配置；不把 disabled/off/dev/console 写成真实联调 | Wave 3 |
| `localData` | 本地数据 | `storage-map`、`clearTokens`、`session` | 本地 key 分类、可清理项、受保护项、容量/说明、清理动作、退出登录态 | 令牌、设备快照、隐私同意等生命周期按 `storage-map` 分类，不一概清空 | Wave 3 |
| `accountDelete` | 账号注销 | `accountApi.deletionOptions/deleteChallenge/delete`、`deviceApi.getContext`、`session` | 注销方式、验证码/密码确认、设备校验、二次确认、错误、注销成功、数据说明 | 注销成功后清理本地会话；后端留行脱敏与删除口径不在前端复刻 | Wave 3 |
| `research` | 研究列表 | `metaApi.get`、`researchApi.listResearch/createResearch`、`providerLive` | 加载、空态、错误、历史任务、创建入口、AI/Research 关闭态 | 当前 `researchApi` 为前端 mock 工厂；页面必须标注演示边界，不声称已有生产研究服务 | Wave 4 |
| `researchDetail` | 研究详情 | `metaApi.get`、`researchApi.getResearch/createResearch`、`providerLive` | 加载、错误、任务不存在、章节、状态、来源占位、重试/继续创建、关闭态 | 报告章节与来源仍是 mock 占位；未接入真实 `/ai/research` 前不展示检索来源可信度 | Wave 4 |
| `assistant` | AI 助手 | `metaApi.get`、`integrationsApi.ai.chat` | AI disabled、加载、错误、空对话、仅在服务端 live 时渲染输入与消息流 | `thirdParty.ai=disabled` 时不渲染假对话流、不补假历史消息 | Wave 4 |
| `admin` | 运营后台 | `adminApi.db/userSessions/switchDb/sweepOrders/oauthProviders/toggleOAuthProvider/mergesCandidates/merges/rollbackMerge/mallImport` | 门禁令牌、加载、错误、数据库状态、会话、OAuth 开关、账号合并候选/回滚、导入结果 | 未配置 `ADMIN_TOKEN` 时整组后台保持不可见；危险操作需现有确认口径 | Wave 4 |
| `legalPrivacy` | 隐私政策 | `PRIVACY_POLICY_VERSION`、`recordPrivacyConsent`、路由导航 | 目录锚点、逐条披露、长文排版、同意记录、门禁模式 | 政策文案与收集清单以现有隐私模块为准；页面不新增未披露的数据收集 | Wave 4 |
| `notFound` | 404 兜底 | `ROUTES`、`mx-bar`、`mx-state` | 路由不存在、返回首页、错误说明 | 不新增未知页面路由；所有新页面必须同步 `routes.ts` 与 `pages.json` | Wave 4 |

## 2. 共享组件落地范围

Wave 1 先抽取纯展示、纯事件通信的组件，不持有会话、不直接发请求：

| 组件 | 职责 | 主要复用页面 |
| --- | --- | --- |
| `mx-section-header` | 分节标题、说明、右侧动作槽 | 首页、商城、通行证、订单、后台、关于 |
| `mx-chip` | 分类、状态、筛选胶囊与选中/禁用态 | 商城、订单、收藏、研究、评论筛选 |
| `mx-list-row` | 标题、说明、值、箭头、危险动作槽 | 通行证、设置、关于、本地数据 |
| `mx-field` | 标签、输入/多行输入、错误/辅助说明、禁用态 | 登录、注册、注销、后台、助手 |
| `mx-action-bar` | 吸底主/次按钮、安全区与 tabBar 偏移、禁用态 | 详情、购物车、订单、研究、注销 |
| `mx-product-price` | 价格、单位、原价、询价/登录可见占位 | 商城、首页、收藏、详情、购物车、订单 |
| `mx-product-status` | 询价、登录可见、缺货、待确认、现货状态与说明 | 商城、首页、收藏、详情、购物车 |

## 3. 重研硬性约束

1. **契约优先**：页面字段来自 `@mixmapp/contracts` 或 `api/mall.ts` 既有扩展类型；后端未提供的能力不补假数据。
2. **状态完整**：每个页面覆盖加载、空态、错误、游客、登录、disabled/off/dev/console 兜底中的适用分支。
3. **业务规则留在领域层**：价格、库存、询价、包装、时间、状态判定继续复用 `api/mall.ts`、`api/comments.ts` 等模块。
4. **主题收口**：颜色、圆角、间距、动效消费 `--mx-*` / SCSS 令牌；不新增页面裸色和第二套阴影。
5. **路由唯一**：跳转引用 `ROUTES` 与 `goTo()`；tab 页参数走现有一次性 query 通道。
6. **多端兼容**：先保证 H5 与 Capacitor H5 产物；小程序/App 由 uni-app 契约和后续端侧验证兜底。
7. **不越界联调**：短信、支付、地图、推送、AI、OAuth 缺完整生产凭据时，保持保守关闭/开发兜底口径，不伪造真实成功。

## 4. 后续检查点

### 4.1 Wave 2 当前进度（2026-11-30）

- 已抽取 `mx-product-card`：统一商品封面、标题、分类/规格摘要、包装、价格、千支口径、收藏/加购动作与状态展示；组件不直接发请求、不持有会话。
- 商城列表 `mall` 已从页面内重复卡片模板迁移到 `mx-product-card`；收藏、加购、登录可见、询价、缺货、货源待确认等事件仍由页面接入现有 API 与导航。
- 生产复核（2026-11-30，`https://www.mixm.top/mall`）：20 张商品卡渲染完成，20 张商品图加载成功；登录可见商品只保留一条“价格与库存 登录可见”提示，未出现重复占位。
- 商品详情 `mallDetail`：吸底动作迁移到 `mx-action-bar`，保留登录门禁、可购买、缺货、询价四类动作；规格、库存、评论读写、收藏与 SEO 仍沿用既有页面逻辑和领域判定。
- 购物车 `cart`：结算条迁移到 `mx-action-bar` 的 tab 偏移模式；勾选、步进、失效行、三层优惠汇总、地址与结算提交沿用既有 API 与后端口径。
- 订单 `orders`：状态筛选迁移到 `mx-chip`；订单票据、分页、取消、支付发起与渠道关闭提示沿用原实现。
- 收藏夹 `favorites`：收藏夹切换迁移到 `mx-chip`；条目移动、移除、默认夹、复制、清空、新建/改名/删除仍由既有收藏 API 接管。
- 首页 `home`：推荐商品流迁移到 `mx-product-card`；本页不接入收藏态故隐藏收藏入口，商品数据、搜索、分类、运营位与购物车角标保留原链路。
- 本地门禁（2026-11-30）：`pnpm lint`、`pnpm typecheck`、`pnpm test`（254 通过 / 9 跳过）、`pnpm build:api`、`pnpm build:h5` 均通过；H5 静态快照 325 个，sitemap 含 3000 个商品 URL + 83 个分类 URL。
- 生产复核（2026-11-30，`https://www.mixm.top/`）：首页推荐商品流 20 张商品卡、25 张图片全部加载成功，无破图；商城列表 20 张商品卡、24 张图片全部加载成功，无破图。
- 商品详情生产复核：样例 `egl-110001030004` 渲染 1 条 `mx-action-bar` 吸底动作栏，10 张图片全部加载成功，无破图；游客视角折后价、库存与库存状态仍按登录门禁展示，评论区保持公开读/登录后评论边界。
- 购物车、订单、收藏夹生产复核：未登录访问均按既有门禁回到登录页；控制台 401 只来自匿名购物车角标、收藏态与收藏条目接口，符合游客视角预期。登录态下的行内勾选、步进、优惠汇总、订单票据与夹级操作仍需在已认证会话中补做现场复核。
- 生产探针与开关复核：`/mixmapp/api/v1/healthz` 返回 `{"status":"ok"}`；`/meta` 为 `version=0.0.2`、`env=production`、`mall.demoMode=false`；`ai=disabled`、`sms=console`、`map=dev`、`push=dev`、`wechatPay=off`、`alipay=off`，OAuth 渠道全部 `off`。
- 提交 `ea8bc7b` 后 GitHub Actions：CI `46409235327`、Android `46409235342`、deploy `46409235353` 均成功；生产部署包与 API/H5 原子发布已通过工作流断言。
- 第三方支付、短信、地图、推送、AI、OAuth 仍按 `/meta` 的 `off/console/dev/disabled` 保守口径，不伪造真实联调成功。

### 4.2 完成口径

- Wave 2 完成后：交易主链路可从列表 → 详情 → 加购 → 购物车 → 结算动作走通；匿名/登录门禁和失效行说明正确。
- Wave 3 完成后：账号注册、登录、资料、绑定、本地数据与注销链路状态完整；回跳安全边界不回退。
- Wave 4 完成后：研究/助手明确 mock 或 disabled 边界；后台门禁不暴露；隐私长文与 404 兜底可用。
- 全量收口：运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build:api`、`pnpm build:h5`，再复核生产探针与 `/meta` 第三方开关。
