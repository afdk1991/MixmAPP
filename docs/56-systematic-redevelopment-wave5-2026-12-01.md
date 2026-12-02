# 56 · 系统性重构 Wave 5 规划：领域能力映射与页面质量统一（2026-12-01）

> **本轮定位**：承接用户「统筹所有可用人员/子智能体/插件技能/工作伙伴/连接器/专家套件/行业工具套件及编辑器能力，结合 13 个领域，对整个项目系统性重构、统一交互体验和页面质量、修复发现的问题、同步远程仓库、生产部署、逐项验证 `mixm.top`、汇报」的指令。
> **关键原则（先校验，不重复造轮子）**：Wave 1–4、SEO 静态化、生产部署、线上验证、I-5 安全头、头像跨端真机复核**均已完成并入库**（`ea8bc7b` / `4ae81a1` / `e944a07` / `321b9ed`）。本轮只推进 `docs/53` 审计中尚未落地的 **C2–C10 共 66 项页面质量问题**，不动已交付的业务逻辑与路由表。

---

## 1. 前序成果校验（2026-12-01 19:23 实测）

| 项 | 实测 | 结论 |
| --- | --- | --- |
| 仓库 | `git status -sb` = `## main...origin/main`，HEAD `321b9ed` | ✅ 干净、双远端齐平 |
| 双远端 | `origin` = GitHub `afdk1991/MixmAPP`；`gitee` = `mallwm_admin/mim` | ✅ 均已同步 |
| 页面资产 | `apps/app/src/pages/**/*.vue` = **18 页**；`components/**/*.vue` = **13 个** | ✅ 与 `pages.json` 一一对应 |
| 基线文档 | `docs/51`(104) / `52`(132) / `53`(179) / `54`(123) / `55`(242) 行 | ✅ 齐备 |
| 已完成重构 | Wave 2 交易链、Wave 3 账号链 6 页、Wave 4 内容/后台 6 页 | ✅ 12 页重研完成 |
| 已修缺陷 | 🔴 C1 头像跨端失效（真机复核）、I-1 首页 og:image、I-3 privacy 尾斜杠、I-4 XFO 冲突、I-5 HSTS/CSP | ✅ 全部收口 |
| 线上 | `www/img/cloud/api.mixm.top` 全 200，六头齐全，本地/生产 vhost md5 一致 | ✅ 生产正常 |
| **未完成** | `docs/53` §4–§6：**C2 热区 / C3 图片兜底 / C4 订单刷新 / C5 长列表 / C6 后台统一 / C7 平台层 / C8 无障碍 / C9 页面级 SEO / C10 组件治理** | 🔄 **本轮增量** |

---

## 2. 可用能力盘点（真实调用结果）

| 类别 | 明细 | 本轮用途 |
| --- | --- | --- |
| 已连接连接器（5） | 腾讯文档、腾讯云 CloudBase、EdgeOne Makers、腾讯会议、ima | 部署链路（EdgeOne/CloudBase 既有实例）、文档协同、知识检索 |
| MCP 工具链（9+） | `browser`、`cloudbase`、`edgeone-pages`、`genie-baas`、`ima-mcp`、`space-library`、`sheetagent`、`weixinpay`、`agent-mail` | 浏览器渲染验证、云端资源核对、验证数据归档 |
| 专家套件候选（2） | 「电商设计专家团」（9 大开源电商设计技能：策划/出图/详情页/批量生产/修图）、「B2B 电商运营」（企业客户开发与订单转化） | 电商/营销增长领域的判断依据；按需启用，不强装 |
| 编辑器技能（100+） | `frontend-design`、`frontend-dev-rules`、`design-ui`、`brand-imc-planning`、`business-writing`、`article-writing-workflow`、`excel-pro`、`workbuddy-sheetagent` 等 | 前端规范、视觉一致性、内容表达、验证表格 |
| 子智能体通道 | `Agent`（general-purpose / Explore），支持并行、后台与消息回传 | Wave 5 三组页面并行重构 + 独立验证 |
| 工程基础设施 | `pnpm verify`、`version:check`、`deploy-engine --verify-only`、Edge headless CDP、adb 真机、双远端 git | 全链路门禁、部署、逐项验证 |

---

## 3. 十三个领域能力 × 页面模块映射

> 领域能力不等于新功能堆砌：本项目是五金 B2B 商城，领域能力落到**页面职责边界、状态口径、文案与合规表达**上，不擅自引入新第三方依赖、不新增第三方业务模块。

| # | 领域 | 对应页面模块 | 本轮落地方式 |
| --- | --- | --- | --- |
| 1 | 办公管理 | `admin/index`、`settings/local-data` | 后台控件统一 `view.btn` + 三态 + 令牌输入 `mx-ime-pad`；本机存储分类口径不变 |
| 2 | 金融 | `mall/detail`、`cart/index`、`orders/index` | 价格/库存/订单状态沿用 `mx-product-price`/`mx-product-status` 统一口径，不伪造金额 |
| 3 | 营销增长 | `index/index` 运营位、搜索、`mall/index` 排序 | 运营图补 `@error` 兜底；排序/筛选热区达 44px |
| 4 | 电商 | 商城列表/详情/购物车/订单/收藏 主链路 | 统一商品卡、骨架屏、图片兜底、分页与刷新体验 |
| 5 | 内容创作 | `research/*`、`assistant/index` | 明确 mock/disabled 边界、来源占位说明；聊天记录设上限，不伪造真实检索/回复 |
| 6 | 教育科研 | `research/index`、`research/detail` | 历史记录分页/触底加载；报告来源占位不渲染假域名 |
| 7 | 效率工具 | `settings/local-data`、`admin/index` | 统一列表信息行 `mx-list-row`、区块头 `mx-section-header`，减少重复实现 |
| 8 | 法律政务 | `legal/privacy`、`settings/account-delete`、`error/not-found` | 隐私目录热区、注销二次确认口径、404 兜底；页面级 title/description 合规表达 |
| 9 | 产品研发 | 全 18 页 + 共享组件层 | `platform.ts` 平台层、`mx-tap-target`、`mx-image`、`mx-skeleton-list`、`mx-mode-tabs` 治理 |
| 10 | 医疗医药 | `assistant/index`（能力边界） | AI 未开通时明确 disabled，不暗示医疗/专业建议能力 |
| 11 | 财税支付 | `orders/index`、`cart/index` 结算动作 | 支付/OAuth `off` 口径不变，不伪造支付流程；订单文案与实际刷新能力一致 |
| 12 | 工程 | 门禁 / 部署 / 验证 | `pnpm verify`、双远端同步、原子发布、curl + CDP 逐项验证 |
| 13 | 生活休闲 | `index/index`、`me/index` 品牌表达 | 品牌首屏/通行证视觉一致性，主题三态保持现有令牌体系 |

---

## 4. 本轮增量范围（`docs/53` C2–C10）

| 编号 | 严重度 | 问题 | 影响页 | 本轮动作 |
| --- | --- | --- | --- | --- |
| C2 | 🟡 | 触控热区 <44px | 7 页 | 沉淀 `.mx-tap-target`（`min-height:44px`）并接入 stepper / mode-tab / toc / theme-opt / brand-ver / pager |
| C3 | 🟡 | 图片无 `@error` 兜底 | 2 页 | 抽 `mx-image` 组件（lazy-load + `@error` → 占位图标），首页运营位与通行证头像接入 |
| C4 | 🟡 | 订单页宣称「下拉刷新」但未实现 | 1 页 | 接入 `mx-pull-refresh` 或修正文案为与实际能力一致 |
| C5 | 🟡 | 长列表无分页/上限 | 3 页 | 收藏/研究历史分页或触底加载；助手聊天记录设上限 |
| C6 | 🟡 | 后台控件体系不一致、缺三态 | 1 页 | 统一 `view.btn` + `mx-state` + `mx-ime-pad` |
| C7 | 🟢 | 零条件编译、跨端靠运行时守卫 | 全站 | 新建 `platform.ts`（`isH5/isMp/isApp`）收敛判断，不改动已验证的运行时行为 |
| C8 | 🟢 | 表单 label 未关联、状态控件无 aria | ~16 页 | `mx-field` 补 label 关联；mode-tab/chip/stepper 补 `aria-pressed`/`aria-checked`/`aria-label` |
| C9 | 🟢 | 页面级 `document.title` / meta description 缺失 | 18 页 | 新建 `usePageMeta` composable，H5 端按页面设置标题与描述 |
| C10 | 🟢 | 骨架/表单/tab 重复实现、零引用组件 | 6+ 页 | 抽 `mx-skeleton-list`、`mx-mode-tabs`；复用 `mx-list-row`/`mx-section-header`/`mx-product-price`/`mx-product-status` |

---

## 5. 子智能体分工与文件边界（防冲突）

**共享基础层由主代理先落地**（新增文件，不与任何 worker 冲突）：

| 新增文件 | 用途 |
| --- | --- |
| `styles/app-shell.scss` 增量 | `.mx-tap-target` 原子类（44px 热区） |
| `components/mx-image/mx-image.vue` | 统一图片兜底（C3） |
| `components/mx-skeleton-list/mx-skeleton-list.vue` | 统一骨架列表（C10） |
| `components/mx-mode-tabs/mx-mode-tabs.vue` | 模式切换 tabs，含热区与 aria（C2/C8/C10） |
| `src/platform.ts` | 平台判断层（C7） |
| `src/composables/use-page-meta.ts` | H5 页面级 title/description（C9） |

**三组 worker 并行**（各自只改分配到的页面文件，禁止改共享层/路由表/配置/package.json）：

| Worker | 领域角色 | 负责页面（8/5/5 页） | 重点 |
| --- | --- | --- | --- |
| A · 账号与合规链 | 法律政务 / 效率工具 / 办公管理 | `auth/login`、`auth/register`、`settings/about`、`settings/account-delete`、`settings/local-data`、`legal/privacy`、`error/not-found`、`me/index` | C2 热区、C3 头像兜底、C8 表单 label/aria、C9 页面 meta、C10 组件复用 |
| B · 电商交易链 | 电商 / 营销增长 / 金融 / 财税支付 | `index/index`、`mall/index`、`mall/detail`、`cart/index`、`orders/index` | C2 热区、C3 运营图、C4 刷新一致性、C8 aria、C9 meta、C10 复用 |
| C · 内容与后台链 | 内容创作 / 教育科研 / 产品研发 / 医疗医药 / 生活休闲 | `me/favorites`、`research/index`、`research/detail`、`assistant/index`、`admin/index` | C5 长列表/上限、C6 后台统一、C8 aria、C9 meta、C10 复用 |

**硬约束（写进每个 worker 提示）**：
1. 严格沿用现有框架、目录结构、代码风格；**不引入任何新第三方依赖**。
2. 不改 `pages.json` / `routes.ts` / `package.json` / `version.json` / `infra/nginx` / `scripts`。
3. 不改动已交付的业务逻辑与 API 调用；只做交互体验、页面质量、无障碍与组件复用。
4. 共享层文件由主代理提供，直接按约定 API 使用，不要自行复制实现。
5. 保留现有三态、深色令牌、`--mx-safe-*` 安全区与 `hover-class="is-press"` 口径。

---

## 6. 验收标准

| 阶段 | 门槛 |
| --- | --- |
| 门禁 | `pnpm lint` / `typecheck` / `test`(254+) / `build:api` / `build:h5` 全绿 |
| 远程 | `origin` + `gitee` 双远端推送确认，`git status -sb` 齐平 |
| 部署 | `deploy-engine` 原子发布成功，六条线上断言通过；如涉及 vhost 变更则 `nginx -t` + reload + md5 一致 |
| 线上逐项 | `https://mixm.top/` 域名入口、页面内容、功能可用性、API、数据、图片、SEO、深路由、安全头逐项真实 HTTP 验证 |
| 渲染 | Edge headless CDP 多页实测：无白屏、无破图、无 CSP 违规、无 JS 异常 |
| 汇报 | 变更范围 / 部署结果 / 验证发现 / 遗留观察项，结构化交付 |

---

## 6.1 部署前基线实测新发现（curl 盲点）

用真实 HTTP + Edge CDP 渲染采集部署前基线（`.tmp/wave5-baseline.json`），发现一项前序文档只按 HTTP 状态码判定而漏掉的真实缺陷：

| 编号 | 现象 | 根因 | 本轮修复 |
| --- | --- | --- | --- |
| 🔴 R1 | `/cart`、`/orders`、`/login`、`/register`、`/about`、`/research`、`/assistant`、`/favorites`、`/me`、`/admin` 等短路径 **HTTP 全 200**，但 CDP 渲染 `textLen=135`（404 兜底页「地址不在路由表内」），用户实际看到空白页 | `pages.json` 注册 `/pages/xxx/index`；构建期 SEO 快照只覆盖 `mall/detail/category/privacy`；短路径经 nginx `try_files` 回退 `index.html` 后命中 `onPageNotFound` → 直接 `reLaunch` 到兜底页 | `App.vue` 新增 `H5_ROUTE_ALIASES`（15 条短路径 → 真实注册路径），在 `onPageNotFound` 内先解析别名再兜底；仅 H5 生效，小程序/App 不受影响 |

> `docs/52` §6 与 `docs/54` §6 的「13 条深路由全 200」属于**HTTP 口径**，不代表页面内容正确；本轮起以 CDP 渲染 `textLen` / DOM 内容作为页面可用性的判定依据。

---

## 7. 与前序文档的交叉核对

- `docs/51` §4.4 完成口径：Wave 2/3/4 已达成；本轮为 **Wave 5 页面质量统一**，不改写已完成的完成口径。
- `docs/53` C1 已修复并完成真机复核；本轮处理 C2–C10，处理后需回写 `docs/53` 状态，避免文档漂移。
- `docs/54` §7 遗留观察项中「docs/53 其余 66 项」将在**本轮转为已完成**。
- `docs/55` 为交付物总索引，本轮结束后需追加 Wave 5 条目。

---

## 8. 本地落地与门禁记录（2026-12-01 22:40 前后）

### 8.1 已落地的共享层

| 文件 | 作用 |
| --- | --- |
| `apps/app/src/platform.ts` | H5 / App / 小程序 / unknown 运行时判断与 DOM 能力守卫；不改既有条件编译与运行时真值。 |
| `apps/app/src/composables/use-page-meta.ts` | H5 页面级 `document.title` 与 `meta[name="description"]`；页面卸载后恢复基线，非 H5 no-op。 |
| `apps/app/src/components/mx-image/mx-image.vue` | 统一图片懒加载、`@error` 占位、图标/文本兜底与无障碍标签。 |
| `apps/app/src/components/mx-skeleton-list/mx-skeleton-list.vue` | 统一行/卡片骨架屏，供购物车、订单、收藏、研究历史复用。 |
| `apps/app/src/components/mx-mode-tabs/mx-mode-tabs.vue` | 登录/注册方式切换 tabs，内置 44px 热区、`tablist`/`tab` 语义与 `aria-selected`。 |
| `apps/app/src/styles/app-shell.scss` | `.mx-tap-target` 44px 最小触控热区原子类。 |

### 8.2 C2–C10 收口口径

| 编号 | 落地位置与结果 |
| --- | --- |
| C2 热区 | 购物车步进器、隐私目录、关于版本隐藏入口、订单分页按钮提升到 44px 量级；`mx-chip` / `mx-mode-tabs` 内置最小热区；通行证主题切换经 `mx-chip` 继承同一热区口径。 |
| C3 图片兜底 | 首页运营位与通行证头像接入 `mx-image`；失败图片走自有图标/文本占位，不再出现本地破图状态集合散落在页面。 |
| C4 订单刷新 | 订单页接入 `mx-pull-refresh`，`onPageScroll` 记录滚动位置，下拉触发真实 `load()` 并重设刷新指示；页面不再只写“可下拉刷新”而无实现。 |
| C5 长列表上限 | 收藏夹、研究历史按 20 条/页渲染并支持触底/按钮加载；助手对话流保留最近 100 条；取数口径仍沿用现有 API 与本地 mock 边界。 |
| C6 后台控件 | 后台锁态与解锁区内原生 `<button>` 统一替换为 `view.btn` 动作；加载中切“处理中/读取中/查询中/导入中”，保留禁用与 aria；根页挂 `mx-ime-pad`。 |
| C7 平台层 | 新增 `platform.ts`；App 短路径别名与页面 meta 先经 `canUseDom()` 守卫，不在小程序/App 触碰 `document`。 |
| C8 无障碍 | `mx-field` 输入/文本域补 `aria-label`；后台、收藏、助手、研究加载更多等动作补 `role="button"` / `aria-label` / `aria-disabled`；模式 tabs 用 `aria-selected`，收藏夹分组用 `role="group"`。 |
| C9 页面 meta | 17 个页面接入 `usePageMeta`；商品详情继续沿用 `setProductSeo` 的商品标题/描述，避免页面级 composable 覆盖详情 SEO。 |
| C10 组件治理 | 购物车、订单、收藏、研究历史骨架屏迁移到 `mx-skeleton-list`；登录/注册模式切换迁移到 `mx-mode-tabs`；页面仍负责 API、会话、导航与业务状态，组件不直接发请求。 |

### 8.3 本地门禁（本轮真实执行）

| 命令 | 结果 |
| --- | --- |
| `pnpm lint` | ✅ 规则检查通过。 |
| `pnpm typecheck` | ✅ `packages/ids`、`packages/contracts`、`apps/app`、`services/api` 通过。 |
| `pnpm test` | ✅ 29 个测试文件通过、1 个跳过；254 个测试通过、9 个 PostgreSQL 集成用例跳过。 |
| `pnpm build:api` | ✅ tsup 构建成功。 |
| `pnpm build:h5` | ✅ uni-app 5.36 编译成功；SEO 完成；325 个静态快照；sitemap 3000 个商品 URL + 84 个分类 URL；H5 产物 4299.3 KB；SW 缓存版本 `mixmapp-shell-0.0.2`。 |

### 8.4 未越界项与遗留观察

- 未新增第三方依赖，未改 `routes.ts`、后端契约、API 调用签名、数据库结构或生产数据。
- 第三方支付、短信、地图、推送、AI、OAuth 仍以服务端 `/meta` 下发为准；本地实现不伪造真实联调成功。
- 未再抓取或读取 `https://www.hznzcn.com` 及其镜像/图床；已入库商品保留不动。
- 本轮本地门禁通过后，生产探针、CDP 多页渲染、破图/控制台错误、登录态交易细节仍需在推送部署后复核。
- 研究前端仍为本地 mock/占位报告；真实 `/ai/research` 检索、来源与持久化未落地。
- 已认证会话下的购物车行内勾选/步进/优惠汇总、订单取消/支付发起、收藏夹夹级操作仍待登录态现场验证。

---

## 9. 推送后生产复核（2026-12-01 22:51 前后）

### 9.1 远端与工作流

| 项 | 实测 | 结论 |
| --- | --- | --- |
| 本地 HEAD | `4dd9a668c0430a662007d1af1949e6cbb818f496`，`git status -sb` = `## main...origin/main` | ✅ 工作树干净 |
| GitHub CI | run `46670363569`，`completed / success` | ✅ 规则、类型、测试、迁移、API/H5/小程序构建与健康检查通过 |
| Deploy | run `46670363710`，`completed / success`；构建发布包 `142723591228`，API+H5 原子发布 `142724590054` | ✅ 产物上传、远端原子发布、版本断言与线上健康校验通过 |
| Android | run `46670363867`，`completed / success` | ✅ Android 工作流最终结论已确认成功 |
| 文档提交复核 | 文档提交 `bf93ed9ee5ef951be0dc3ec822718f51951bccd8`；CI run `46672607305`、deploy run `46672607282` 均 `completed / success`；发布后 `healthz=ok`、`meta.version=0.0.2`、`env=production` | ✅ 文档回写未触发回归，生产健康探针通过 |
| 非阻断注解 | Node.js 20 deprecated，相关 actions 被强制跑在 Node.js 24 | ⚠️ 仅运行时提示，未阻断本次发布 |

### 9.2 生产 API 与公开数据探针

| 探针 | 实测 |
| --- | --- |
| `GET /mixmapp/api/v1/healthz` | `{"status":"ok"}` |
| `GET /mixmapp/api/v1/meta` | `version=0.0.2`、`env=production`、`mall.demoMode=false`；`thirdParty.ai=disabled`、`sms=console`、`map=dev`、`push=dev`、`wechatPay=off`、`alipay=off` |
| `GET /mall/products/summary?page=1&pageSize=20` | `data.total=18101` |
| 公开路由 HTTP | `/`、`/mall`、`/login`、`/cart` 均返回 200 |

### 9.3 H5 匿名侧 CDP 渲染记录（390×844）

| 页面 / 短路径 | 路由与 title 实测 | 图片 / 破图 | 渲染观察 |
| --- | --- | --- | --- |
| 首页 `/` | `MixmAPP 五金商城`；正文 3379 字符 | 25 张 / 0 破图 | 推荐位与商品卡可渲染；控制台仅见匿名购物车角标 `GET /mall/cart` 401，符合匿名门禁预期。 |
| 商城 `/mall` | `商城 · 五金标准件在线采购 · MixmAPP 五金商城`；正文 2745 字符 | 24 张 / 0 破图 | 商品列表与筛选区域可渲染。 |
| 登录 `/login` | 解析到 `/pages/auth/login`，title `登录 · MixmAPP 五金商城` | 4 张 / 0 破图 | 模式 tabs 为 `密码 / 验证码 / 一键登录`，`aria-selected` 口径正确。 |
| 购物车 `/cart` | 匿名跳转 `/pages/auth/login` | — | 未登录交易门禁生效，与既有匿名 401 口径一致。 |
| 商品详情 `/pages/mall/detail?id=egl-110001030004` | 规范为 `/mall/detail/egl-110001030004`，动态标题 `EG 12.9级公制内六角圆柱头螺丝 M3-0.5x4 · MixmAPP 五金商城` | 10 张 / 0 破图 | 详情标题由商品 SEO 覆盖；底部动作栏区域存在。 |
| 关于 `/about` | `/pages/settings/about`，`关于与能力 · MixmAPP 五金商城`；正文 501 字符 | 4 张 / 0 破图 | 品牌板与说明卡片可渲染。 |
| 隐私 `/privacy` | `/privacy/`，`隐私政策与权限说明 · MixmAPP`；正文 1311 字符 | 0 张 | 目录与披露段落可渲染。 |
| 研究 `/research` | `/pages/research/index`，`研究报告 · MixmAPP 五金商城` | 4 张 | 当前生产 AI 为 disabled，页面呈本地 mock/占位与空态口径，不补假检索结果。 |
| 助手 `/assistant` | `/pages/assistant/index`，`智能助手 · MixmAPP 五金商城` | — | 显示 `DISABLED / AI 助手未开通`，无对话流与输入框；符合第三方关闭边界。 |
| 后台 `/admin` | `/pages/admin/index`，`管理控制台 · MixmAPP 五金商城` | — | 锁态展示令牌输入与读取落点；匿名侧未读取后台业务数据。 |
| 404 `/no-such-route-xyz` | 解析到 `/pages/error/not-found`，`页面不存在 · MixmAPP 五金商城` | — | 未知路由进入兜底页。 |
| 注册 `/register` | `/pages/auth/register`，`注册 · MixmAPP 五金商城` | 4 张 / 0 破图 | 注册模式 tabs 为 `手机号 / 邮箱 / 用户名 / 一键`。 |
| 通行证 `/me` | `/pages/me/index`，`我的通行证 · MixmAPP 五金商城`；正文 316 字符 | 4 张 / 0 破图 | 匿名侧展示保守入口与门禁文案。 |
| 收藏 `/favorites` | 匿名跳转 `/pages/auth/login` | — | 未登录收藏门禁生效。 |
| 订单 `/orders` | 匿名跳转 `/pages/auth/login` | — | 未登录订单门禁生效。 |
| 本机数据 `/local-data` | `/pages/settings/local-data`，`本地数据 · MixmAPP 五金商城`；正文 725 字符 | — | 本机存储分区说明可渲染。 |
| 注销 `/account-delete` | `/pages/settings/account-delete`，`注销账号 · MixmAPP 五金商城`；正文 494 字符 | — | 注销风险提示文案存在。 |

### 9.4 本轮复核后仍未覆盖的边界

- 已认证会话下的购物车行内勾选、步进、包装换算、失效行、三层优惠汇总、提交订单；订单票据、取消、支付发起；收藏夹夹级操作、移动、移除、默认夹、复制、清空、新建、改名、删除，仍需登录态现场验证。
- 研究前端数据层仍是本地 mock 工厂/占位报告；生产 AI 为 disabled，真实 `/ai/research` 端点、检索来源与报告持久化未落地。
- 支付、短信、地图、推送、AI、OAuth 等第三方生产渠道仍缺完整凭据；`/meta` 保持 `disabled/off/console/dev` 保守口径，未做真实联调。
- 生产 PostgreSQL 迁移 `0024_product_enrichment.sql`、`0025_comments.sql` 是否在生产库完整执行，仍需独立只读库连接复核。
- SSG 覆盖、GitLab 镜像、Gitee Go 发布、GitHub Pages/GHCR 自动触发、Android 上架密钥等边界，沿用 `docs/50` 与本轮未决项记录，不在本次匿名页面复核内扩线处理。

---

## 10. Wave 6 补遗：交易链无障碍、热区与死样式收口（2026-12-01）

> **定位**：Wave 5 本地收口与生产匿名复核完成后，对交易链（购物车 / 订单 / 收藏）与通行证页面做第二轮低风险加固。**不新增页面、不改 API 契约、路由表、第三方依赖、会话逻辑或生产数据**；只补语义、热区与被共享组件取代后的残留样式。

### 10.1 改动清单

| 文件 | 收口内容 |
| --- | --- |
| `components/mx-chip/mx-chip.vue` | 禁用态补 `aria-disabled`。 |
| `components/mx-list-row/mx-list-row.vue` | 禁用态补 `aria-disabled`。 |
| `pages/cart/index.vue` | 勾选框 `role="checkbox"`/`aria-checked`/`aria-disabled`/`aria-label`；地址卡 `role="radio"`+`radiogroup`；配送方式/时间段 `role="radio"`+`radiogroup`；移除、地址操作、新增地址、全选补 `role="button"`/`aria-label`；勾选、移除、地址操作热区对齐 44px；删除旧底栏、旧骨架死样式。 |
| `pages/orders/index.vue` | 详情展开 `role="button"`/`aria-expanded`/`aria-label`；分页按钮 `role="button"`/`aria-label`/`aria-disabled`；展开行热区对齐 44px；删除旧状态 tab、旧骨架死样式。 |
| `pages/me/favorites.vue` | 删除旧收藏夹包裹 chip 及其激活变体死样式，插槽内计数/默认标记基类保留。 |
| `pages/me/index.vue` | 四宫格磁贴、通行证动作、退出、发送验证码、设备号复制补 `role="button"`/`aria-label`/`aria-disabled`；通行证动作热区对齐 44px。 |

### 10.2 本地门禁记录

| 门禁 | 结果 |
| --- | --- |
| `pnpm lint` | ✅ 规则检查通过 |
| `pnpm typecheck` | ✅ `ids` / `contracts` / `app` / `api` 通过 |
| `pnpm test` | ✅ 29 文件通过 / 1 跳过；**254 通过 / 9 跳过**（PostgreSQL 集成用例无本地库跳过，口径同基线） |
| `pnpm build:api` | ✅ tsup 构建成功 |
| `pnpm build:h5` | ✅ uni-app 5.36 编译成功；SEO 完成；325 静态快照；sitemap 3000 商品 + 84 分类；产物约 **4292.9 KB**；SW 版本 `mixmapp-shell-0.0.2`；注入 API `https://api.mixm.top/mixmapp/api/v1`、媒体 `https://img.mixm.top` |

### 10.2.1 推送后工作流与生产探针（提交 `9302883`）

| 工作流 / 探针 | 实测 |
| --- | --- |
| CI run `46682043590` | `completed / success`；规则、类型、迁移、单元测试、真实 PG 集成、API/H5 构建、健康检查、小程序构建、产物上传全绿。 |
| Deploy run `46682043421` | `completed / success`；API+H5 原子发布 job `142766733939`，发布后版本断言、meta/healthz/站点健康校验通过。 |
| Android run `46682043374` | `completed / success`。 |
| 生产探针 | `healthz=ok`、`meta.version=0.0.2`、`env=production`。 |
| 双远端 | 本地、GitHub `origin/main`、Gitee `gitee/main` 均为 `93028830fe4bfdfdeb6186fe6dd1ad1e1b8c1ecb`。 |
| 非阻断注解 | Node.js 20 deprecated，相关 actions 被强制跑在 Node.js 24；与前序一致，不阻断本次发布。 |

### 10.3 边界与未覆盖项

- 本轮为本地门禁与静态语义/热区收口，**未重新执行已认证会话现场链路**：购物车行内勾选、步进、包装换算、失效行、三层优惠汇总、提交订单；订单取消/支付发起；收藏夹夹级操作，仍按 §9.4 既有边界，待登录态与真实凭据到位后单独复核。
- 第三方生产渠道（支付、短信、地图、推送、AI、OAuth）凭据缺口与 `disabled/off/console/dev` 保守口径不变；研究本地 mock 占位、生产库迁移 `0024/0025` 只读复核、GitLab 镜像、Gitee Go 发布、Pages/GHCR 自动触发、Android 上架密钥等边界沿用 §9.4 与 `docs/50`。
- 提交：`733f048`（代码）；文档回写见 `docs/53` 附录 C。

---

## 11. Wave 7 补遗：全站剩余控件语义与热区收口（2026-12-01）

> **定位**：Wave 6 交易链收口后，对全站其余可点控件做第三轮低风险加固。**不新增页面、不改 API 契约、路由表、第三方依赖、会话逻辑或生产数据**；只补无障碍语义与最小触控热区，不重排页面骨架。

### 11.1 改动清单

| 文件 | 收口内容 |
| --- | --- |
| `components/mx-product-card/mx-product-card.vue` | 整卡 `role="button"` + 标题 `aria-label`；收藏/加购/询价/锁定登录补 `role="button"`/`aria-label`/`aria-pressed`；收藏、加购圆形按钮热区对齐 88rpx（44px）。 |
| `components/mx-state/mx-state.vue` | 动作按钮补 `role="button"` 与 `aria-label`。 |
| `pages/auth/login.vue` | 验证码按钮、隐私入口、OAuth 渠道按钮补 `role="button"`/`aria-label`/`aria-disabled`；验证码热区对齐 88rpx。 |
| `pages/auth/register.vue` | 验证码按钮、同意复选框 `role="checkbox"`/`aria-checked`、同意内链 `role="link"`、游客按钮、OAuth 按钮补语义；验证码/游客入口热区对齐 88rpx。 |
| `pages/index/index.vue` | 品牌标、购物车、快捷磁贴、通行证卡、运营位、热门/分类 chip、搜索与清空按钮、分类空态入口补 `role="button"`/`aria-label`/`aria-pressed`。 |
| `pages/mall/index.vue` | 购物车、搜索、分类入口、分类/筛选 chip、排序、每页条数、抽屉遮罩/返回/层级项补 `role="button"`/`aria-label`/`aria-pressed`。 |
| `pages/cart/index.vue` | 清空购物车、空态去逛逛补 `role="button"`/`aria-label`。 |
| `pages/orders/index.vue` | 空态去商城、去支付、取消订单补 `role="button"`/`aria-label`/`aria-disabled`。 |
| `pages/research/index.vue`、`pages/research/detail.vue` | 历史记录行 `role="button"`/`aria-label`；错误态返回记录补 `role="button"`/`aria-label`。 |
| `pages/settings/account-delete.vue` | 验证码按钮、设备确认按钮补 `role="button"`/`aria-label`/`aria-disabled`；验证码热区对齐 88rpx。 |
| `pages/admin/index.vue` | 读取落点、记住令牌按钮补 `role="button"`/`aria-label`/`aria-disabled`。 |
| `pages/legal/privacy.vue` | 目录项、两条内链、门禁双按钮补 `role="button"`/`role="link"`/`aria-label`。 |
| `pages/me/index.vue`、`pages/error/not-found.vue` | 资料刷新重试、404 返回上一页补 `role="button"`/`aria-label`。 |

### 11.2 本地门禁记录

| 门禁 | 结果 |
| --- | --- |
| `pnpm lint` | ✅ 规则检查通过 |
| `pnpm typecheck` | ✅ `ids` / `contracts` / `app` / `api` 通过 |
| `pnpm test` | ✅ 29 文件通过 / 1 跳过；**254 通过 / 9 跳过**（PostgreSQL 集成用例无本地库跳过，口径同基线） |
| `pnpm build:api` | ✅ tsup 构建成功 |
| `pnpm build:h5` | ✅ uni-app 5.36 编译成功；SEO 完成；325 静态快照（详情 300 / 分类 24 / 商城 1）；sitemap 3000 商品 + 84 分类；产物约 **4296.7 KB**；SW 版本 `mixmapp-shell-0.0.2`；注入 API `https://api.mixm.top/mixmapp/api/v1`、媒体 `https://img.mixm.top` |

### 11.2.1 推送后工作流与生产探针（提交 `49da910`）

| 工作流 / 探针 | 实测 |
| --- | --- |
| CI run `46686343933` | `completed / success`；规则、类型、迁移、单元测试、真实 PG 集成、API/H5 构建、健康检查、小程序构建、产物上传全绿。 |
| Deploy run `46686343641` | `completed / success`；API+H5 原子发布 job `142782154190`（3m50s）；商品数据增强验收、本地资产硬验收、版本断言、meta/healthz/站点健康校验通过。 |
| Android run `46686343772` | `completed / success`。 |
| 生产探针 | `healthz=ok`；`meta.version=0.0.2`、`env=production`、`mall.demoMode=false`；匿名商品摘要正常返回 20 条。 |
| 双远端 | 本地、GitHub `origin/main`、Gitee `gitee/main` 均为 `49da910525a63d32ea5c9103f5ff02b11d9ab101`。 |
| 非阻断注解 | Node.js 20 deprecated，相关 actions 被强制跑在 Node.js 24；与前序一致，不阻断本次发布。 |

### 11.3 边界与未覆盖项

- 本轮为本地门禁与静态语义/热区收口，未重新执行已认证会话现场链路；第三方生产渠道凭据缺口与 `disabled/off/console/dev` 保守口径不变。
- 研究本地 mock 占位、生产库迁移 `0024/0025` 只读复核、SSG 覆盖率、GitLab 镜像、Gitee Go 发布、Pages/GHCR 自动触发、Android 上架密钥等边界沿用 §9.4 与 `docs/50`。
- 文档回写见 `docs/53` 附录 D；代码提交 `8433302`、文档提交 `49da910`，推送后工作流与生产探针复核结果见 §11.2.1。

---

## 12. Wave 8 补遗：长文本溢出 / 窄屏响应式与死样式复核清理（2026-12-02）

> **定位**：Wave 7 全站控件语义与热区收口后，做第四轮低风险排版治理。**不新增页面、不改 API 契约、路由表、Store 契约、第三方依赖、会话逻辑或生产数据**；只补 flex 子项防撑破的 `min-width:0`，并复核清理被共享组件取代的旧版残留死样式。

### 12.1 改动清单

| 文件 | 收口内容 |
| --- | --- |
| `pages/auth/register.vue` | 同意书长文本容器补 `min-width:0`，避免长词挤破窄屏。 |
| `pages/mall/index.vue` | 搜索输入框容器补 `min-width:0`；删除旧商品卡封面/名称/规格/价格/询价/状态徽章整段、旧 chip 计数死样式；骨架占位复用类保留。 |
| `pages/me/index.vue` | 验证码输入框容器补 `min-width:0`。 |
| `pages/settings/account-delete.vue` | 后果说明、保留项容器补 `min-width:0`。 |
| `pages/mall/detail.vue` | 规格值、富化规格值、产地值容器补 `min-width:0`；删除旧 meta 行、旧吸底栏 `bar-*` 整段死样式（现底栏由 `detail-bar__*` 承担）。 |
| `pages/research/detail.vue` | 报告标题、要点文本容器补 `min-width:0`。 |
| `pages/research/index.vue` | 删除旧骨架类残留（现骨架由共享 `mx-skeleton-list` 承担）。 |
| `pages/index/index.vue` | 精选信息区容器补 `min-width:0`；删除旧精选卡封面/名称/规格/价格/询价、旧封面角标与加购圆钮段（真实卡已改由 `mx-product-card` 渲染）及对应桌面媒体查询残留。 |
| `components/mx-product-card/mx-product-card.vue` | 删除旧状态包裹类死样式。 |

### 12.2 本地门禁记录

| 门禁 | 结果 |
| --- | --- |
| `pnpm lint` | ✅ 规则检查通过 |
| `pnpm typecheck` | ✅ `ids` / `contracts` / `app` / `api` 通过 |
| `pnpm test` | ✅ 29 文件通过 / 1 跳过；**254 通过 / 9 跳过**（PostgreSQL 集成用例无本地库跳过，口径同基线） |
| `pnpm build:api` | ✅ tsup 构建成功 |
| `pnpm build:h5` | ✅ uni-app 5.36 编译成功；SEO 完成；325 静态快照（详情 300 / 分类 24 / 商城 1）；sitemap 3000 商品 + 84 分类；产物约 **4287.1 KB**；SW 版本 `mixmapp-shell-0.0.2`；注入 API `https://api.mixm.top/mixmapp/api/v1`、媒体 `https://img.mixm.top` |

### 12.2.1 推送后工作流与生产探针（提交 `f7a88ea` / 文档 `64ec5a1`）

| 工作流 / 探针 | 实测 |
| --- | --- |
| CI run `46690591034` | `completed / success`；规则、类型、迁移、单元测试、真实 PG 集成、API/H5 构建、健康检查、小程序构建、产物上传全绿。 |
| Deploy run `46690590913` | `completed / success`；构建发布包 job `16:23:37→16:24:39`；API+H5 原子发布 job `16:24:43→16:27:54`（约 3m11s），版本断言、meta/healthz/站点健康校验通过。 |
| Android run `46690591558` | `completed / success`。 |
| 生产探针 | `healthz=ok`；`meta.version=0.0.2`、`env=production`、`mall.demoMode=false`；`thirdParty.ai=disabled`、`sms=console`、`wechatPay=off`、`alipay=off`；匿名商品摘要正常返回 20 条。 |
| 双远端 | 本地、GitHub `origin/main`、Gitee `gitee/main` 均为 `64ec5a1d3141995c6489160197c1a4bbcfd2d79c`。 |
| 非阻断注解 | Node.js 20 deprecated，相关 actions 被强制跑在 Node.js 24；与前序一致，不阻断本次发布。 |

### 12.3 边界与未覆盖项

- 死样式删除口径：扫描脚本仅作候选线索，删除任一候选类前在该文件模板段（含 `:class` 拼接变体）人工 grep 复核命中数；0 命中且非骨架/变体基类才删除。嵌套后代选择器、动态拼接类名、数字/单位 token 造成的脚本误报，以及 JS 运行时注入的 `App.vue` 备案/浮动按钮类均保留。
- 本轮未重新执行已认证会话现场链路；第三方生产渠道凭据缺口与 `disabled/off/console/dev` 保守口径不变；研究本地 mock 占位、生产库迁移 `0024/0025` 只读复核、SSG 覆盖率、GitLab 镜像、Gitee Go 发布、Pages/GHCR 自动触发、Android 上架密钥等边界沿用 §9.4 与 `docs/50`。
- 文档回写见 `docs/53` 附录 E。

---

## 13. 边界专项复核：交易链登录态冒烟、迁移口径与部署接线（2026-12-02）

> **定位**：Wave 8 收尾后，对前序一直「未扩线」的边界项逐项接管排查。本轮**不改 API 契约、路由表、Store 契约、第三方依赖、会话逻辑或生产数据**；只在本地可验证范围内做实测，被凭据 / 外部环境阻断的项单独定性，不伪造联调结果。

### 13.1 复核范围与方法

| 编号 | 边界项 | 方法 | 结论定性 |
| --- | --- | --- | --- |
| 78 | 未扩线边界现状盘点 | 只读核对仓库结构、迁移 SQL、七份 GitHub 工作流、Gitee Go 流水线、`.secrets` 键名、本地 PG 环境 | 完成，逐项定性见 13.2–13.5 |
| 79 | SSG 覆盖率口径 | 复核 `scripts/generate-seo.mjs` 预算与生产目录规模 | 产物预算内设计取舍，非缺陷（见 13.3） |
| 80 | 迁移与数据库口径复核 | 核对 `infra/sql/` 0024/0025/0026 幂等性与本地 / CI / 生产库可达性 | 迁移链可在干净库顺序执行；生产库完整性受只读凭据阻断（见 13.4） |
| 81 | 交易链登录态本地链路复核 | 本地内存 API 起服务，已认证会话走真实 HTTP 往返冒烟 | 本地 HTTP 链路全绿（见 13.2） |
| 82 | 部署 / 镜像 / 托管 / 上架接线核查 | 逐份重读工作流触发方式、凭据判定与缺变量清单 | 主发布通道通；其余按凭据 / 平台条件阻断（见 13.5） |

### 13.2 交易链登录态本地 HTTP 冒烟（任务 81）

本地以 `ALLOW_MEMORY_STORE=1`、`SEED_DEMO_PRODUCTS=1`、`MALL_DEMO_MODE=off` 起内存 API（端口 8099），注册邮箱账号取得 `accessToken` 后走真实 HTTP 往返，实测结果：

| 步骤 | 接口 | 实测 |
| --- | --- | --- |
| 注册 | `POST /auth/register/email` | ✅ 返回账号号与 `accessToken` |
| 加购 2 件 | `POST /mall/cart` | ✅ 行内数量 2，库存 120，可售，小计 59800 分 |
| 改量到 3 | `PATCH /mall/cart/:productId` | ✅ 行内数量 3 |
| 查购物车 | `GET /mall/cart` | ✅ 1 行、合计 3 件 |
| 创建订单 | `POST /mall/orders`（整车 `fromCart`） | ✅ 真实落单（订单号非 `DEMO-` 前缀），`status=pending`，应付 89700 分（3 × 29900，金额勾稽一致） |
| 订单列表 | `GET /mall/orders` | ✅ 回显 1 条 |
| 订单详情 | `GET /mall/orders/:orderNo` | ✅ `pending`、1 行明细 |
| 加入收藏 | `POST /mall/favorites/items` | ✅ 成功 |
| 收藏夹列表 | `GET /mall/favorites/folders` | ✅ 1 个默认夹 |
| 收藏态 | `GET /mall/favorites/state/:productId` | ✅ `favorited=true` |
| 收藏项列表 | `GET /mall/favorites/items` | ✅ 1 项 |
| 取消订单 | `POST /mall/orders/:orderNo/cancel` | ✅ `status=cancelled` |
| 匿名门禁 | `GET /mall/cart`（无 Token） | ✅ HTTP 401 拦截 |

补充口径：

- 内存驱动下随包发布的 `catalog.json` 快照由 catalog-source 只读层接管公开读；快照商品未 `catalog:sync` 入库，store 层 `findById` 不命中，加购会返回「尚未同步到本地」。冒烟选用内存种子商品（store 层有库存、`priceFen>0`、未下架）；种子商品带 `isDemo=true`，公开详情层按既有口径排除（404），但加购 / 下单路径不读详情层，不影响本次链路验证。
- 购物车行内勾选、步进、包装换算、失效行保留、三层优惠汇总、满减、支付幂等与回调、收藏夹夹级操作 / 移动 / 默认夹 / 复制 / 新建 / 改名 / 删除、评论链路，已由后端 MemoryStore 单测与真实 PG 集成测试断言（`test/mall.test.ts`、`pay-create-order.test.ts`、`order-stock-rollback.test.ts`、`pay-alipay-notify.test.ts`、`comments.test.ts`、`test/postgres.integration.test.ts`）。
- **仍未覆盖**：已认证会话在前端 H5 / App 真机或浏览器现场点击验证；本轮只到后端 HTTP 往返层。

### 13.3 SSG 覆盖率口径（任务 79）

- `scripts/generate-seo.mjs` 设计为「头部商品静态快照 + 全量 sitemap 索引」：详情快照上限 300（`MIXMAPP_SEO_PRODUCTS`），sitemap 商品 URL 上限 3000（`MIXMAPP_SEO_SITEMAP_PRODUCTS`），分类快照上限 24，sitemap 分类全量；数据取自生产公开只读接口，接口不可达时降级不阻断构建。
- 实测生产分类 84 个；本地 `release/prod-catalog/catalog.json` 含 15045 商品、7 分类。详情快照 300 < 商品总量、sitemap 商品 3000 < 商品总量，属产物体积 / 构建预算内的取舍，不是缺口缺陷。
- 分类列表中混入的女装类目（羽绒服 / 套装等）属已入库的既有数据，按硬约束保留不动，不再重新抓取或清洗。

### 13.4 迁移与数据库口径（任务 80）

- `infra/sql/` 0001–0026 中，本轮重点核对：
  - `0024_product_enrichment.sql`：`alter table products add column if not exists enrichment jsonb`。
  - `0025_comments.sql`：建 `product_comments`（作者外键 `on delete set null`，昵称留快照；公开读只放行 `approved`；`target_type='product'`、状态 `pending/approved`、正文 2–500 字约束）与目标索引。
  - `0026_demo_product_flag.sql`：`products.is_demo boolean not null default false`，标记 `mix-p-1001..1020` 且 `source_key` 为空的种子商品，并建部分索引。
  - 三者全部 `if not exists` 幂等；迁移器 `services/api/src/db/migrate.ts` 按文件名顺序记录到 `schema_migrations`。
- 本地：无 `.env`、无 `DATABASE_URL`；本机虽装有 PostgreSQL 17 且 5432 在监听，但 `mixmapp` 用户默认凭据验证失败；生产库连接串 / SSH 凭据不在本地。
- CI `ci.yml` 在 `postgres:16-alpine` 干净服务上跑全量 `db:migrate` + 真实 PG 集成测试且全 success，可证明迁移链能在干净库顺序执行、0024/0025/0026 不报错。
- **阻断项**：生产库是否已应用 0024/0025/0026，缺生产只读连接凭据，本地无法独立复核。

### 13.5 部署 / 镜像 / 托管 / 上架接线核查（任务 82）

| 通道 | 触发方式 | 凭据 / 变量判定 | 当前状态 |
| --- | --- | --- | --- |
| `deploy.yml`（腾讯云服务器主发布） | push main + `workflow_dispatch` | `SSH_READY = secrets.DEPLOY_SSH_KEY_B64 != ''`；缺凭据整段跳过 | **主通道已通**：Wave 8 Deploy run 成功，API+H5 原子发布、版本断言、健康校验通过；生产探针 `healthz=ok`、`version=0.0.2`、`env=production`、`demoMode=false`。 |
| `rollback.yml`（一键回滚） | 仅 `workflow_dispatch`（输入回退步数） | 同 `DEPLOY_SSH_KEY_B64 / DEPLOY_HOST / DEPLOY_USER`；与 deploy 共用 `deploy-production` 并发锁与远端 flock | 复用 `deploy/rollback.sh`（版本号回退 + 重启后健康检查）；回滚后只断言「正式号 + 服务健康」，不断言具体版本号。无凭据时跳过并提示。 |
| `image.yml`（GHCR 镜像） | push 自动段已注释，**仅手动 `workflow_dispatch`** | 内置 `GITHUB_TOKEN` 登录，无需额外 secret；镜像 `ghcr.io/<owner>/mixmapp`，打 `:sha` / `:latest`，含迁移 + 容器启动冒烟 | 自动推送暂停，项目收敛到腾讯云服务器。恢复自动推送取消 push 段注释即可。 |
| `pages.yml`（GitHub Pages） | push 自动段已注释，**仅手动 `workflow_dispatch`** | `PAGES_API_BASE` 默认 `api.mixm.top`；`deploy-pages@v4` 发布单文件 H5 | 自动发布暂停。恢复自动发布取消 push 段注释即可。 |
| `android.yml`（APK / AAB） | push main + `workflow_dispatch` | `HAS_SIGNING` 由 `ANDROID_KEYSTORE_BASE64 / ANDROID_KEYSTORE_PASSWORD / ANDROID_KEY_ALIAS / ANDROID_KEY_PASSWORD` 四项判定 | 最近 run 四项 secret 已配齐：decode keystore → `bundleRelease` → badging / AAB 签名校验 → 上传 AAB 全 success，**并非缺签名的自签名产物**。剩余只是**未上架应用商店、未过商店审核**。 |
| `.gitee/pipeline.yml`（Gitee Go → Cloudflare Pages） | push main/develop + PR main | gates 步全量门禁；publish 步 `node scripts/deploy-static.mjs` | 缺变量：`MIXMAPP_API_BASE`（缺失硬报错退出）、`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`（缺失则 SKIP 跳过静态端发布）；`CF_PAGES_PROJECT` 可选（默认 `mixmapp`）。 |
| `ops-nightly.yml`（定时巡检 + 备份） | cron `20 18 * * *`（北京 02:20） | SSH 到 `/opt/mixmapp/current`，读 `/etc/mixmapp/api.env`，`scripts/backup.mjs` 落 `/var/lib/mixmapp/backups` | 复用部署 SSH 凭据；随主发布通道同一把访问权限。 |

### 13.6 仍被外部条件阻断、本轮未打通的边界

- **第三方生产渠道凭据**：支付（微信 / 支付宝）、短信阿里云、地图高德、推送极光 / FCM、AI、OAuth；研究前端仍为本地 mock 占位。缺凭据时 `/meta` 保持 `disabled/off/console/dev` 保守口径，不做真实联调。
- **生产 PG 迁移完整性**：缺生产只读连接 / SSH 凭据，0024/0025/0026 是否已在生产库应用未独立复核。
- **托管 / 镜像自动发布**：GHCR、GitHub Pages 自动段为有意注释（仅手动）；Gitee Go → CF Pages 缺上述四个变量；GitLab 镜像未接通。
- **Android 上架**：签名链路已通，但 AAB 未上架应用商店、未过商店审核。
- **前端真机 / 浏览器现场点击**：已认证会话的 H5 / App 端到端点击验证未做，后端契约与逻辑已由单测 + PG 集成测试 + 本轮 HTTP 冒烟覆盖。
- **旧域**：`https://www.mix.top/` 仍 `/lander` 停放，与主域 `mixm.top` 解析状态不同；Node.js 20 deprecated，相关 actions 被强制跑 Node 24，非阻断。
- 复核基线：本地、GitHub `origin/main`、Gitee `gitee/main` 均为 `92d15d454be7cf1becba34495a232642e55825a7`；生产探针 `healthz=ok`、`meta.version=0.0.2`、`env=production`、`mall.demoMode=false`、匿名商品 20 条。
