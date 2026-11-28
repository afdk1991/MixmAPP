# 前端与移动端

[返回 Wiki 首页](./README.md)

## 1. 范围与技术栈

业务前端位于 [apps/app](../../apps/app)，采用 uni-app、Vue 3.4、TypeScript 和 SCSS。它同时服务于 H5、微信小程序、App-Plus 和 HarmonyOS 构建。[apps/mobile](../../apps/mobile) 是 Capacitor 7 Android 容器，只复用 H5 产物。

前端没有引入 Pinia；会话和购物车角标使用 Vue 自带的 `reactive`、`ref`、`computed`。共享请求逻辑集中在 [api/client.ts](../../apps/app/src/api/client.ts)，页面路径集中在 [routes.ts](../../apps/app/src/routes.ts)。

## 2. 应用启动

```text
main.ts createSSRApp
  └─ H5：normalizeSeoEntry → 主题 → 运行期 SEO → 备案页脚 → 滚动按钮
App.vue onLaunch
  ├─ restore() 恢复本地会话
  ├─ 写入 mixmapp:lastLaunch 冷启动信息
  └─ PRIVACY_GATE_MODE='launch' 时才执行启动隐私门禁
App.vue onPageNotFound
  └─ reLaunch 到独立 notFound 页面
```

关键文件：

| 文件 | 职责 |
| --- | --- |
| [main.ts](../../apps/app/src/main.ts) | 创建 Vue 应用；安装 H5 全局能力 |
| [App.vue](../../apps/app/src/App.vue) | 应用生命周期、全局样式、未注册页面兜底 |
| [pages.json](../../apps/app/src/pages.json) | uni-app 页面注册和 tabBar 配置 |
| [routes.ts](../../apps/app/src/routes.ts) | 代码内唯一页面路径表 |
| [navigation.ts](../../apps/app/src/navigation.ts) | `goTo()`、tab 跳转和一次性 query 传递 |
| [privacy.ts](../../apps/app/src/privacy.ts) | 隐私同意与门禁模式 |
| [device.ts](../../apps/app/src/device.ts) | 设备上下文快照 |

默认 `PRIVACY_GATE_MODE='register'`，即注册环节取得同意，不是每次启动强制弹窗。只有改成 `launch` 才启用首次启动拦截。

## 3. 页面信息架构

当前 `pages.json` 注册 18 个页面；其中首页、商城、购物车、通行证是 4 个 tab。

| 页面路径 | 主要职责 | Tab |
| --- | --- | --- |
| `/pages/home/index` | 首页、运营位和功能入口 | 是 |
| `/pages/privacy/index` | 隐私政策及可选启动门禁 | 否 |
| `/pages/register/index` | 多方式注册与隐私同意 | 否 |
| `/pages/login/index` | 密码、短信、OAuth 等登录 | 否 |
| `/pages/me/index` | 通行证、资料、绑定、设备与账号入口 | 是 |
| `/pages/favorites/index` | 收藏夹和收藏内容 | 否 |
| `/pages/mall/index` | 商品目录、筛选、搜索 | 是 |
| `/pages/mallDetail/index` | 商品详情、规格、价格与购买动作 | 否 |
| `/pages/cart/index` | 四态购物车、选择与结算 | 是 |
| `/pages/orders/index` | 订单列表、状态与支付/取消等动作 | 否 |
| `/pages/about/index` | 关于、运行环境与冷启动信息 | 否 |
| `/pages/accountDelete/index` | 账号注销流程 | 否 |
| `/pages/localData/index` | 本地数据查看和清理 | 否 |
| `/pages/admin/index` | 运营后台前端入口 | 否 |
| `/pages/research/index` | Deep Research 列表与创建，当前为 mock | 否 |
| `/pages/researchDetail/index` | Research 详情，当前为 mock | 否 |
| `/pages/assistant/index` | AI 助手聊天 | 否 |
| `/pages/notFound/index` | 路由兜底与回首页动作 | 否 |

### 页面跳转约定

- 页面路径写入 `ROUTES`，不要在组件中散落新的 `/pages/...` 字面量。
- 仓库 lint 要求 `ROUTES` 与 `pages.json` 一一对应。
- `goTo()` 自动选择 `switchTab` 或 `navigateTo`。
- tab 页不能依赖普通 `navigateTo` query 时，`mixmapp:tabQuery` 作为一次性缓存传递，目标页通过 `consumeTabQuery()` 消费。

## 4. 状态与本地存储

### 4.1 会话

[stores/session.ts](../../apps/app/src/stores/session.ts) 提供：

| 符号 | 作用 |
| --- | --- |
| `restore()` | 从本地令牌和资料恢复会话 |
| `applyAuth()` / `applySession()` | 写入认证结果和完整会话 |
| `loginByPassword()` | 密码登录 |
| `loginBySms()` | 短信登录 |
| `loginByOAuth()` | OAuth code 换登录态 |
| `refreshProfile()` | 重新获取当前用户资料 |
| `logout()` | 注销并清理会话 |
| `isLoggedIn` | 页面使用的登录态派生值 |
| `getPostLoginTarget()` | 解析登录后回跳，只接受站内路径或同源 URL |

回跳白名单避免开放重定向。页面不应自行实现另一套 token 持久化。

### 4.2 购物车角标

[stores/cart-badge.ts](../../apps/app/src/stores/cart-badge.ts) 保存角标数量及同步方法。购物车变更后应通过现有同步函数更新，不直接散落调用 uni-app tabBar API。

### 4.3 本地数据治理

[storage-map.ts](../../apps/app/src/storage-map.ts) 描述本地 key 的用途和清理分类，配合 localData 页面使用。`mixmapp:lastLaunch`、`mixmapp:tabQuery`、API Base 覆盖和令牌等数据具有不同生命周期，不能一律视为可长期保留的用户资料。

## 5. API 访问与登录续期

### 5.1 API Base 解析

[api/client.ts](../../apps/app/src/api/client.ts) 按以下优先级确定 API Base：

1. H5 运行时 `window.__MIXMAPP_API_BASE__`；
2. 非 release 构建的本地存储覆盖；
3. 构建时环境变量；
4. 开发或生产默认值。

release 构建会清除旧 `mixmapp:apiBase` 本地覆盖，防止同一份发布包被历史设置改向。根构建脚本还从 `MIXMAPP_API_BASE` 或 [apps/mobile/api-base.json](../../apps/mobile/api-base.json) 获取并校验地址。

### 5.2 核心函数

| 符号 | 职责 |
| --- | --- |
| `rawRequest()` | 底层 uni-app 请求和响应处理 |
| `apiRequest<T>()` | 统一业务请求、认证、刷新和错误转换 |
| `ApiError` | 向页面暴露结构化错误 |
| `readTokens()` / `writeTokens()` / `clearTokens()` | 本地访问与刷新令牌管理 |
| `ensureRefreshed()` | 刷新令牌，合并并发刷新 |
| `mediaUrl()` | 规范化媒体地址 |
| `thumbUrl()` | 选择 480/960 等缩略图 |
| `productCover()` | 获取商品封面 |
| `placeholderArt()` | 无图时的统一 SVG 占位艺术图 |

收到 401 后，多个请求共享同一个 `refreshing` Promise；刷新成功会重放原请求。只有刷新凭据确实失效才清除本地令牌，网络故障不应被误判为注销。

### 5.3 API 分组

`client.ts` 导出 `authApi`、`meApi`、`accountApi`、`deviceApi`、`metaApi`、`adminApi`、`mallApi`、`homeApi` 和 `integrationsApi` 等分组。

- `mallApi.addToCart` 对相同商品、规格和数量的在途请求做单飞，减少连点重复写入。
- [api/mall.ts](../../apps/app/src/api/mall.ts) 扩展商品导入字段，并提供询价、缺货、货源待确认、登录可见、价格/包装/规格格式化。
- `fetchMallProducts` / `fetchMallProduct` 会在有可用登录态时携带认证；`client.ts` 中较基础的匿名商品读则 `auth:false`。因此，同一商品在匿名和登录视角下可能呈现不同信息。

## 6. Research 与 AI 助手的边界

[api/research.ts](../../apps/app/src/api/research.ts) 文件头明确说明：当前没有真实 `/ai/research` 后端，`researchApi.listResearch()`、`createResearch()`、`getResearch()` 使用前端 mock 数据。

这与 assistant 页面不同：AI 助手通过后端 `/ai/chat` 进入 `OpenAiCompatProvider` 或开发 Provider，是否可用由服务端配置决定。**Research 页面可运行不代表已有生产研究服务。**

## 7. 共享组件与样式系统

### 7.1 共享组件

| 组件 | 用途 |
| --- | --- |
| `mx-icon` | 统一图标 |
| `mx-logo` | 品牌标识 |
| `mx-bar` | 页面栏和宽屏导航 |
| `mx-state` | 加载、空态、错误等状态展示 |
| `mx-pull-refresh` | 下拉刷新交互 |

优先扩展现有组件；只有真正跨页面复用的结构才应提升为新的共享组件。

### 7.2 主题

[styles/theme.scss](../../apps/app/src/styles/theme.scss) 是唯一全局 `--mx-*` 明暗主题令牌来源：

- 品牌青为 `#0f9d8f`；
- 定义画布、壳层、彩色正文、深场、语义色、骨架屏和动效时长；
- 同时支持跟随系统与 `:root[data-mx-theme='dark']` 手动深色；
- 覆盖 uni-app tabBar、modal、placeholder 等框架样式；
- [App.vue](../../apps/app/src/App.vue) 在 theme 后导入 `app-shell.scss`，提供安全区、二级页骨架和交互壳层。

页面应消费令牌，避免散落新裸色值。全局 `:root` 规则应留在只加载一次的 `theme.scss`，不要移到会被 Vite 重复注入的 `uni.scss`。

## 8. H5：SEO、页脚与 PWA

### SEO 与全局注入

- [seo.ts](../../apps/app/src/seo.ts) 管理运行期 SEO。
- `normalizeSeoEntry()` 在应用挂载前规范化入口。
- [site-footer.ts](../../apps/app/src/site-footer.ts) 注入备案页脚。
- [site-scroll-buttons.ts](../../apps/app/src/site-scroll-buttons.ts) 注入滚动按钮。
- [scripts/generate-seo.mjs](../../scripts/generate-seo.mjs) 由应用构建脚本在 H5 构建后调用，尝试生成 SEO 内容，失败不阻断 SPA 构建。
- 根 [build-ssg.mjs](../../scripts/build-ssg.mjs) 则提供独立商品 SSG 产物，默认 Top 500 商品且不静态化价格。

### PWA

当前工作区已有 [manifest.webmanifest](../../apps/app/public/manifest.webmanifest)、[sw.js](../../apps/app/public/sw.js) 和 [index.html](../../apps/app/index.html) 中的条件式注册逻辑。

注册条件包括生产 HTTPS、非 Capacitor、非 localhost。缓存策略边界：

- API 与媒体响应不进入 SW 缓存；
- 带 hash 的静态资源采用缓存优先；
- 页面导航采用网络优先；
- 构建后处理替换 SW 版本，促使发布更新。

因此不能把它理解为“整个应用离线可用”，也不能继续沿用旧文档的“无 PWA”结论。

## 9. Android Capacitor 壳

[capacitor.config.json](../../apps/mobile/capacitor.config.json) 的关键配置：

| 配置 | 当前值/含义 |
| --- | --- |
| `appId` | `top.mixm.app` |
| `webDir` | `../app/dist/build/h5` |
| Android scheme | `https` |
| mixed content | 禁止 |

[api-base.json](../../apps/mobile/api-base.json) 当前指向：

- API：`https://api.mixm.top/mixmapp/api/v1`
- 媒体：`https://img.mixm.top`

修改业务页面时先改 `apps/app` 并重新构建 H5，再同步到 Android 工程。不要因为 Android 表现异常就复制一套原生页面；应先区分业务、H5 构建、容器桥接或原生工程问题。

## 10. 修改前端时的检查清单

1. 新页面是否同时注册到 `pages.json` 和 `ROUTES`？
2. 是否使用 `goTo()` 并正确处理 tab query？
3. 输入/输出类型是否来自 `@mixmapp/contracts` 或明确的领域 DTO 扩展？
4. 私有请求是否通过 `apiRequest`，而不是另写 token 逻辑？
5. 加载、空态、错误、无图和未登录状态是否完整？
6. 新颜色是否使用 `--mx-*`，深浅色是否都可读？
7. H5 修改是否影响 SEO、PWA 或 Capacitor 条件分支？
8. 商品匿名读与登录读是否被混为一谈？
9. Research mock 是否被误写成真实后端能力？
10. 最后执行 lint、typecheck、针对性测试与构建，详见[开发运行](./development.md)。
