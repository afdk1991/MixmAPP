# mixm.top 线上深度验证报告（2026-12-01）

> 验证人：verify-worker ｜ 方式：真实 HTTP 请求（curl 8.23.0 / Node 22 fetch），无浏览器快照、无 mock。
> 生产基址：`https://www.mixm.top/`；API 基址以线上首页 HTML 注入的 `__MIXMAPP_API_BASE__` 为准：
> `https://api.mixm.top/mixmapp/api/v1`（`cloud.mixm.top` 同路径亦可用，已交叉核对）。
> 媒体基址：`__MIXMAPP_MEDIA_BASE__ = https://img.mixm.top`。
> 交叉核对基线：`docs/51-page-redevelopment-matrix-2026-11-30.md` §4.1 Wave 2 生产复核记录。
> 本报告只读验证，未修改任何源码；HEAD `47e9677`。

## 0. 结论摘要

| 指标 | 数值 |
| --- | --- |
| 验证项总数 | **38** |
| 通过 ✅ | **32** |
| 失败 ❌ | **1** |
| 警示 ⚠️ | **5** |

核心链路（域名入口、API 探针、商城真实数据、图片、SPA 深路由）全部通过。唯一失败项是**首页静态 HTML 缺少 `og:image`**（详情页具备）；警示项集中在安全头可加固点、API 重复 `X-Frame-Options`、首页 `size` 分页参数非契约参数、`/privacy` 尾斜杠跳转。

---

## 1. 域名入口与 HTTPS

| 验证项 | URL | 期望 | 实测 | 结论 |
| --- | --- | --- | --- | --- |
| 裸域跳转 | `https://mixm.top/` | 301 → www | `301`，`Location: https://www.mixm.top/` | ✅ |
| 裸域跟随跳转后 | `https://mixm.top/` (-L) | 200 | `200`，最终 URL `https://www.mixm.top/` | ✅ |
| 主站首页 | `https://www.mixm.top/` | 200 | `200`，`text/html`，`Content-Length: 6635` | ✅ |
| 云域名首页 | `https://cloud.mixm.top/` | 200 | `200`，`text/html`，`Content-Length: 6635`（与主站同产物） | ✅ |
| HTTP 强制 HTTPS | `http://www.mixm.top/` | 301 → https | `301`，`Location: https://www.mixm.top/` | ✅ |
| HTTP 裸域跳转 | `http://mixm.top/` | 301 → https+www | `301`，`Location: https://www.mixm.top/` | ✅ |

## 2. API 健康探针

| 验证项 | URL | 期望 | 实测 | 结论 |
| --- | --- | --- | --- | --- |
| 健康探针 | `/healthz` | 200 `{"status":"ok"}` | `200`，`{"status":"ok"}`，耗时 0.087s | ✅ |
| 就绪探针 | `/readyz` | 200 | `200`，`{"ready":true}`，耗时 0.069s | ✅ |
| 运行元信息 | `/meta` | version 0.0.2 / env production / demoMode=false | `200`，`version:"0.0.2"`、`env:"production"`、`mall.demoMode:false`、`catalogSource:{mode:"auto",source:"db"}` | ✅ |
| 备用 API 域名 | `https://cloud.mixm.top/mixmapp/api/v1/healthz` | 200 | `200`，`{"status":"ok"}` | ✅ |

与基线 §4.1 交叉核对：`/meta` 第三方开关仍为 `ai=disabled`、`sms=console`、`map=dev`、`push=dev`、`wechatPay=off`、`alipay=off`，OAuth 渠道全部 `off`，未发生变化。
`serverTime` 实测 `2026-12-01T09:34:08.628Z`。

## 3. 商城与首页真实数据

| 验证项 | URL | 期望 | 实测 | 结论 |
| --- | --- | --- | --- | --- |
| 类目列表 | `/mall/categories` | 6+ 类目 | `200`，返回 **84** 个类目（含 `eg-screw` EG螺丝类 5999、`cutting-tool` 成品刀刃具类 5851、`egm-screw` EGM螺丝类 2248、`hand-tool` 手工具类 244、`expansion` 膨胀类 215 等） | ✅ |
| 商品列表 | `/mall/products?page=1&size=2` | 真实商品 | `200`，返回 **20** 条真实记录，首条 `egl-110001030004`「EG 12.9级公制内六角圆柱头螺丝 M3-0.5x4」，含完整 `specs`/`attributes`/`images`/`unitConversions`；`size=2` 非契约参数被引擎忽略（见问题清单 I-2） | ⚠️ |
| 商品汇总 | `/mall/products/summary` | 有真实总数 | `200`，`{"total":18101,"page":1,"pageSize":20,"hasMore":true}`（基线 18100，自然增长 +1） | ✅ |
| 商品详情 | `/mall/products/egl-110001030004` | 200 真实详情 | `200`，`data.id=egl-110001030004`，标题/规格/图集完整 | ✅ |
| 不存在商品 | `/mall/products/does-not-exist` | 404 | `404`，`{"error":{"code":"NOT_FOUND","message":"商品不存在或已下架"}}` | ✅ |
| 首页运营位 | `/home/ggs` | 有运营位 | `200`，**3** 条广告位（`ad-catalog`/`ad-search`/`ad-pass`，`sortNo` 10/20/30） | ✅ |
| 推荐分类 | `/home/rcs` | 有推荐分类 | `200`，**6** 条（`eg-screw` 5999、`cutting-tool` 5851、`egm-screw` 2248、`133` 羽绒服 584、`145` 套装/套裙 528、`141` 短外套 455） | ✅ |

路径已对照源码确认：`services/api/src/routes/mall.ts:75`、`services/api/src/routes/home.ts:14,17`，并非臆测路径，无 404 误报。

## 4. 图片可用性

从 `/mall/products?page=1&size=6` 响应提取 3 个不同 `cover`（`/media/products/...jpg`），拼到 `https://img.mixm.top`，用 Node 读取 JPEG SOF 段解析分辨率：

| 封面 | 原图实测 | 缩略图 `-480` 实测 | 结论 |
| --- | --- | --- | --- |
| `c13845fd...jpg` | `200` `image/jpeg` 219659 B **1000×1000** (SOF0) | `200` 12932 B **480×480** (SOF2) | ✅ |
| `3c135e9b...jpg` | `200` `image/jpeg` 283212 B **800×800** (SOF0) | `200` 56124 B **480×480** (SOF2) | ✅ |
| `a2a867cd...jpg` | `200` `image/jpeg` 240600 B **800×800** (SOF0) | `200` 48150 B **480×480** (SOF2) | ✅ |

缩略图命名规则与 `apps/app/src/api/client.ts:158` 的 `thumbUrl()` 一致（`<sha1>-480.jpg`），6/6 请求均 200 且为合法 JPEG。

## 5. SEO 资产

首页 HTML（`https://www.mixm.top/`，6635 B）实测：

| 验证项 | URL | 期望 | 实测 | 结论 |
| --- | --- | --- | --- | --- |
| canonical | 首页 HTML | 存在 | `<link rel="canonical" href="https://www.mixm.top/" />` | ✅ |
| og:title | 首页 HTML | 存在 | `<meta property="og:title" content="MixmAPP 五金商城 · 工业标准件 B2B 在线采购" />` | ✅ |
| og:image | 首页 HTML | 存在 | **缺失**：默认 UA、Googlebot UA、Baiduspider UA、`/index.html` 四种请求均无 `og:image`（计数 0）。商品详情页有 `<meta property="og:image" content="https://img.mixm.top/media/products/c13845...-960.jpg" />`（计数 1）。源码 `scripts/generate-seo.mjs:385` 站点级 `headTags()` 显式传 `ogImage: ''`，属设计如此（见问题清单 I-1） | ❌ |
| twitter:card | 首页 HTML | 存在 | `<meta name="twitter:card" content="summary" />`（因无 og:image，与 `generate-seo.mjs:180` 的 `summary` 分支一致） | ✅ |
| JSON-LD | 首页 HTML | Organization + WebSite + SearchAction | 2 块：`mx-jsonld-static-org`（`@type:Organization`）、`mx-jsonld-static-website`（`@type:WebSite`，`potentialAction.@type:SearchAction`，`target: https://www.mixm.top/mall?keyword={query}`） | ✅ |
| sitemap.xml | `/sitemap.xml` | 200 且格式正确 | `200`，`text/xml`，551724 B；`<?xml version="1.0" encoding="UTF-8"?>` 开头、`</urlset>` 结尾，**3086** 个 `<loc>`（首页/mall/privacy 等基础页 + 3000 商品页 + 83 分类页） | ✅ |
| robots.txt | `/robots.txt` | 200 且格式正确 | `200`，`text/plain`，222 B；`User-agent: *`、`Allow: /`、`Disallow: /api/`、`/mixmapp/api/`、`/pages/admin/`、`/pages/auth/`、`/pages/cart/`、`/pages/orders/`、`/pages/me/`，并含 `Sitemap: https://www.mixm.top/sitemap.xml` | ✅ |
| 隐私策略尾斜杠 | `/privacy` | 直达 200 | `301` → `https://www.mixm.top/privacy/`，跟随其后 `200`；sitemap 中登记的是无尾斜杠版本（见问题清单 I-3） | ⚠️ |

## 6. SPA 深路由

全部请求返回 `200`（SPA 回退），未出现 404/500。已对照 `apps/app/src/routes.ts:10-29` 与 `apps/app/src/pages.json` 的注册路径，避免误报。

| 验证项 | URL | 期望 | 实测 | 结论 |
| --- | --- | --- | --- | --- |
| 商城列表 | `/mall` | 200 | `200` | ✅ |
| 商品详情 | `/mall/detail/egl-110001030004` | 200 | `200` | ✅ |
| 交易页 | `/cart`、`/orders`、`/favorites` | 均 200 | 三者均 `200` | ✅ |
| 账号页 | `/me`、`/login`、`/about` | 均 200 | 三者均 `200` | ✅ |
| 内容页 | `/research`、`/assistant` | 均 200 | 两者均 `200` | ✅ |
| 内部门店路由 | `/pages/index/index`、`/pages/mall/index`、`/pages/cart/index`、`/pages/orders/index`、`/pages/me/favorites` | 均 200 | 五者均 `200` | ✅ |
| 未知路径兜底 | `/this-route-does-not-exist` | 200 SPA 回退（前端 404 页） | `200`，由前端路由渲染 notFound，非服务端 404 | ✅ |

## 7. 安全响应头

| 域名 | 实测存在的响应头 | 缺失/问题 | 结论 |
| --- | --- | --- | --- |
| `www.mixm.top` | `X-Content-Type-Options: nosniff`、`X-Frame-Options: SAMEORIGIN`、`Referrer-Policy: strict-origin-when-cross-origin`、`Cache-Control: public, max-age=60, must-revalidate`、`Vary: Accept-Encoding`、`ETag`、`Server: nginx` | 无 `Strict-Transport-Security`、无 `Content-Security-Policy`、无 `Permissions-Policy` | ⚠️ |
| `api.mixm.top` | `strict-transport-security: max-age=31536000; includeSubDomains`、`x-content-type-options: nosniff`、`x-frame-options: DENY`、`referrer-policy: strict-origin-when-cross-origin`、`vary: Origin`、`access-control-allow-credentials: true`、`Server: nginx` | `X-Frame-Options` 出现**两次且值冲突**（`DENY` 与 `SAMEORIGIN`）；无 `Content-Security-Policy`、无 `Permissions-Policy`（见问题清单 I-4） | ⚠️ |
| `img.mixm.top` | `X-Content-Type-Options: nosniff`、`Access-Control-Allow-Origin: *`、`Access-Control-Allow-Methods: GET, HEAD, OPTIONS`、`Cache-Control: public, max-age=31536000, immutable`、`ETag`、`Accept-Ranges: bytes` | 无 `Strict-Transport-Security`、无 `Content-Security-Policy` | ⚠️ |

> 说明：API 出口可见 `HTTP/1.1 200 Connection Established` 前置行（代理 CONNECT 隧道），其后为站点真实响应头，已按真实响应记录。

---

## 8. 问题清单

| 编号 | 等级 | 问题 | 证据 | 影响 / 建议 |
| --- | --- | --- | --- | --- |
| I-1 | 低 | 首页静态 HTML 无 `og:image` / `twitter:image` | 四种请求方式计数均为 0；`scripts/generate-seo.mjs:385` 站点级 `headTags()` 传 `ogImage: ''`；商品详情页则有 `-960.jpg` 的 og:image | 社交平台分享首页时无预览大图（`twitter:card=summary` 与无图状态自洽）。若需分享缩略图，可在站点级 `headTags()` 传入一张品牌图或热销商品封面；不阻断业务 |
| I-2 | 提示 | 任务给定的 `size=2` 参数不被 API 识别 | `?page=1&size=2` 返回 20 条（走默认 `pageSize=20`）；`?pageSize=2` 返回 `422`：`pageSize 只支持 20 / 50 / 100`（`packages/contracts/src/index.ts:372-376`） | 非缺陷，属契约口径：分页参数名为 `pageSize` 且仅允许 20/50/100；后续脚本按此口径构造 URL |
| I-3 | 低 | `/privacy` 需 301 到 `/privacy/` 才 200 | sitemap 登记 `https://www.mixm.top/privacy`（无尾斜杠），实际请求 `301` → `/privacy/` | 搜索引擎需多一次跳转；建议统一 sitemap 与 canonical 为带尾斜杠版本，或让静态托管对无尾斜杠路径直接 200 |
| I-4 | 中 | API 响应存在两条互相冲突的 `X-Frame-Options` | 实测同时返回 `x-frame-options: DENY` 与 `X-Frame-Options: SAMEORIGIN` | 部分浏览器对重复/冲突的 XFO 头按最严格或按失败处理，行为不确定；建议在 nginx 与 Fastify 两处只保留一档（API 建议 `DENY`） |
| I-5 | 低 | 主站与图片域名缺少 HSTS / CSP / Permissions-Policy | `www.mixm.top`、`img.mixm.top` 均无 `Strict-Transport-Security`、`Content-Security-Policy`；仅 `api.mixm.top` 有 HSTS | 全站 HTTPS 已强制跳转（`http`→`https` 301），HSTS 可进一步防降级与 cookie 劫持；CSP 需结合 uni-app 内联脚本评估后渐进启用 |

## 9. 与基线的交叉核对

- 基线 §4.1 记录的「首页 20 张商品卡 / 25 张图、商城 20 张商品卡 / 24 张图、详情页 10 张图全部加载」与本轮 API/图片实测一致：图片域名 6/6 请求 200 且分辨率合法。
- 基线 `/meta` 开关口径（`ai=disabled`、`sms=console`、`map=dev`、`push=dev`、支付/OAuth `off`）本轮无变化。
- 基线商品总数 18094/18100 → 本轮 `/mall/products/summary` 为 **18101**，为生产目录自然增长，非异常。
- 基线提到的 401 匿名接口行为本轮未涉及（未带认证态请求受保护接口），不构成本轮验证范围。

## 10. 总体结论

**验收通过（带观察项）。** 38 项验证中 32 项通过、1 项失败（首页 `og:image` 缺失，属构建设计选择而非运行故障）、5 项警示（安全头加固与参数口径）。域名入口、API 健康、商城真实数据、图片加载、SEO 主体资产、SPA 深路由均按预期工作，生产站点可正常对外服务。建议在后续迭代中优先处理 I-4（API 重复安全头）与 I-1（首页社交预览图），其余为可选加固。
