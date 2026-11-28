# 全站对标改造方案（2026-11-24）

> 任务：整个项目借鉴其他网站。
> 范围：内容社区、电商、SaaS/工具官网、WordPress 主题站四类对标对象；先出方案，再落地代码，同时划清合规边界。
> 原则：**借结构、借交互、借信息层级，不借像素、不借素材、不借文案、不借品牌识别。**

***

## 1. 结论先行

1. 全站不缺「功能页」，缺的是**统一的消费级界面语言**：目前首页像目录、商城像后台、个人页像证件，三类页面的卡片、圆角、阴影、字号各自为政。
2. 最值得借的是三件事：**电商的商品卡与吸底购买栏**、**内容社区的双列卡片节奏与个人页入口磁贴**、**SaaS 官网的深色转化块与留白层级**。
3. 不能借的也很明确：别抄整站版式与配色组合、别搬图片/图标/文案/字体文件、别做到「整体外观混淆」的程度——这三条都在判例里被判过侵权或不正当竞争。
4. 本轮已落地 Phase 1（首页、商城列表、商品详情、个人中心入口、全局吸底栏）、Phase 2（购物车、订单、收藏、关于、登录/注册、桌面四栏）与 Phase 3（后台控制台、研究列表/详情、隐私政策长文、自有线性图标）；信息型页面保持低装饰排版，只沿用按钮与面板语言。

***

## 2. 四类对标对象：借什么、不借什么

| 对标类型 | 可复用模式 | 本项目落点 | 明确不借 |
|---|---|---|---|
| 内容社区（小红书式） | 双列卡片流；卡片 12–16px 圆角、近乎无阴影；图片主导、信息后置；个人页四宫格入口 | 首页商品流 `.pick-grid/.pick-card`；个人中心 `.tile-grid/.tile` | 奶油粉底 + 正红单一强调色的整站配色；笔记封面比例规范；社区互动组件 |
| 电商（得物/淘宝式） | 商品图铺满卡片上半；价格前置且唯一高饱和；吸底购买栏（缩略图 + 价格 + 主 CTA）；规格选择弹层 | 商城 `.card/.cover/.p-*`；详情 `.mx-sticky-bar/.bar-*` | 得物的青色主色与「先鉴定后发货」等平台信任话术；商品图与品牌素材 |
| SaaS/工具官网（Linear/Stripe 式） | 深色转化块与整页浅色留白的对比；三层信息密度；定价/权益「先给结论再给细节」；单一主 CTA + 幽灵次 CTA | 首页 `.passcard` 深色卡；详情底部主/次按钮层级 | Linear 的纯黑品牌皮与几何图形；Stripe 的渐变插画与文案 |
| WordPress 主题站（zibll 式） | 运营位/专题卡的服务端下发；专题卡可带图、可跳转；页脚信息收口 | 首页 `.spotlight/.spot-card`（已存在，保留结构） | 子比主题的源码、CSS、图标包、演示图与文案 |

**共同规律**：真正好用的部分都是「结构」，不是「皮肤」。皮肤（颜色、字体、插画）一旦照搬，就从借鉴变成仿制。

***

## 3. 借鉴后收敛出的全站视觉规则

1. **卡片语言统一**：白卡、圆角 24–28rpx、`$shadow-card` 软阴影、去掉 1rpx 描边。描边只留给表单与分割线。
2. **商品卡三段式**：方图（1:1）→ 两行标题 → 价格行。标题用墨黑，价格用玫红 `$acc-4`，其它信息降为 `$ink-3/$ink-4`。
3. **强调色只给动作与价格**：品牌青 `$brand-deep` 用于主 CTA、选中态、加购按钮；不再给商品标题、序号、分类名上色。
4. **深色块只留一个**：首页通行证 CTA 是整站唯一深色转化块；详情首屏主图是唯一深色商品场。其余页面保持纸面留白。
5. **吸底栏统一**：白底 + 上发丝线 + 向上软阴影（新增 `$shadow-bar`），按钮 999rpx 胶囊；主按钮深青、次按钮描边。
6. **个人页两类密度**：高频购物动作做四宫格磁贴，低频设置保留列表行，避免一屏全是同权重入口。

***

## 4. Phase 1 已落地（本轮改动）

| 页面 | 改动 | 代码位置 |
|---|---|---|
| 首页 | 快捷入口改为白卡磁贴 + 图标底色，首格用品牌浅底；通行证卡改为深色渐变转化块；分类卡去描边、选中态整块品牌色；商品卡改 1:1 方图、深色序号角标、品牌色加购按钮、价格放大 | `apps/app/src/pages/index/index.vue` `.quick-*` `.passcard*` `.cat-*` `.pick-*` |
| 商城列表 | 去掉卡顶渐变彩条；卡片去描边、圆角 28rpx；封面 320rpx；标题回归墨黑；标签改白底胶囊；加购按钮品牌深青；价格 42rpx | `apps/app/src/pages/mall/index.vue` `.card` `.cover*` `.p-*` |
| 商品详情 | 底部按钮改胶囊；主按钮由墨黑改品牌深青，次按钮保留描边 | `apps/app/src/pages/mall/detail.vue` `.bar-btn*` |
| 个人中心 | 商城/购物车/订单/收藏收敛为四宫格磁贴（购物车保留角标），其余入口仍为列表行；列表标题改墨黑 | `apps/app/src/pages/me/index.vue` `.tile-*` `.link-*` |
| 全局 | 新增 `$shadow-bar` 令牌；吸底栏统一向上投影 | `apps/app/src/uni.scss`、`styles/app-shell.scss` |

**刻意未做**：没有引入任何新的颜色、字体、图标或第三方 UI 库；没有改路由、接口、业务逻辑；没有复制任何站点的图片或文案。

### 4.1 截图核对（390×844，H5 构建产物）

截图存于 `docs/screenshots/benchmark-2026-11-24/`，除桌面核对图外均为 390 宽长图：

| 截图 | 核对结论 |
|---|---|
| `home.png` | 快捷入口已是白卡磁贴（首格品牌浅底）；通行证为深色渐变块；分类选中态整块品牌色；商品卡 1:1 方图 + 深色序号 + 品牌色加购 |
| `mall.png` | 卡顶彩虹条已去掉；封面 320rpx 方图；标签白底胶囊；价格放大；同行卡片顶部对齐、无被拉高留白 |
| `detail.png` | 吸底栏为白底 + 向上软阴影；主按钮胶囊化并改品牌深青；页面内容未被遮挡 |
| `me.png` | 登录态下通行证卡正常；入口区四宫格磁贴（商城/购物车/订单/收藏）与下方列表行形成两级密度；购物车角标保留 |
| `cart.png` | 商品行改白卡；勾选框与步进器圆角化；优惠汇总独立白卡；结算条一行排布（合计在左、胶囊主按钮在右） |
| `orders.png` | 票据卡带状态 chip；条目为「首字缩略块 + 两行标题 + 小计」；待支付订单主按钮品牌深青 |
| `favorites.png` | 收藏夹 chip 选中态品牌深青；条目复用商品卡语言，「移除」降为无边框文字动作 |
| `about.png` | 深色品牌板 + 三段式白卡（服务端能力 / 运行环境 / 本机信息），每段先一句结论再列证据；能力为空时有明确说明 |
| `login.png` | 品牌头 → 模式切换 → 单张表单卡；第三方按钮去描边改白卡 |
| `mall-desktop.png` | 1280 宽下商品网格四栏、封面 1:1，单卡限宽 320px |

***

## 5. Phase 2 已落地（本轮第二批改动）

| 页面 | 改动 | 代码位置 |
|---|---|---|
| 全局面板 | `.sheet` 去描边、统一 24rpx 圆角 + `$shadow-card`；`.btn--ghost` 文字从靛蓝改墨色；新增 `.btn--primary`（品牌深青）供交易主 CTA 使用；吸底栏补 `display:flex` 使「合计 + 按钮」同行 | `styles/theme.scss`、`styles/app-shell.scss` |
| 购物车 | 商品行改白卡；勾选框与步进器改品牌色/胶囊；优惠汇总改白卡；结算条一行排布，主按钮品牌深青胶囊 | `pages/cart/index.vue` `.line` `.tick-box` `.step` `.summary` `.bar-btn` |
| 订单 | 票据卡保留，条目加首字缩略块 + 两行标题；订单号回墨色；主按钮品牌深青；高亮态改描边光环 | `pages/orders/index.vue` `.item*` `.ticket--active` `.tk-no` |
| 收藏夹 | 夹 chip 改白卡阴影、选中态品牌深青；条目沿用卡片语言；「移除」降为无边框文字动作 | `pages/me/favorites.vue` `.folder*` `.fav-remove` |
| 关于 | 三段式白卡各加一句结论；能力为空时给出说明而不是留白；重试/复制链接改品牌色 | `pages/settings/about.vue` `.block-lede` |
| 登录/注册 | 模式下划线、验证码按钮改品牌深青；第三方按钮去描边改白卡阴影 | `pages/auth/login.vue`、`pages/auth/register.vue` |
| 响应式 | 桌面端商城四栏、封面 1:1、单卡限宽 320px；首页精选流在 1200px 起也切四栏 | `pages/mall/index.vue`、`pages/index/index.vue` |

**顺带修掉的一个构建缺陷**：`scripts/build-h5.mjs` 原来用「HTML 是否包含 `__MIXMAPP_API_BASE__`」判断是否注入，而模板本身自带一条默认绝对地址脚本，导致 `MIXMAPP_API_BASE` 永远被跳过、产物始终打向线上域名。现改为先剥掉旧脚本再注入，同域相对路径与绝对地址都能生效。

**Phase 2 时仍未动**：后台控制台、研究页、隐私政策正文——已在 §5.1 补齐。

### 5.1 Phase 3 已落地（第三批改动）

| 页面 | 改动 | 代码位置 |
|---|---|---|
| 图标系统 | 新增 `mx-icon` 自有线性图标（bag / cart / receipt / bookmark / box / user），用 view + 边框与百分比定位绘制，颜色走 `currentColor`，可按底色亮度自动反白；替换首页快捷入口、个人中心四宫格、商城/详情/购物车/订单/收藏的无图占位；tabBar 商城图标按同一袋身比例重绘 PNG | `apps/app/src/components/mx-icon/mx-icon.vue`、`static/tab/mall*.png` |
| 研究列表 | 开研按钮改 `.btn--primary`；历史记录改白卡条目：两位编号 + 两行标题 + 状态 chip 入 meta 行 + 相对时间/来源数 + 箭头；骨架卡化，hero 去分隔线 | `pages/research/index.vue` `.rs-hist*` |
| 研究详情 | 头部改白卡 + 状态 chip；报告章节加两位编号；吸底 dock 改白底无描边、胶囊按钮；三个空态改品牌主按钮 | `pages/research/detail.vue` `.rs-head` `.report-*` `.dock` |
| 隐私政策 | 顶部横向目录 14 项，点击按 section id 滚动；14 个 `s1–s14` 锚点；原 5 列收集表改为逐条披露卡（字段 + 必需 chip + 来源/用途/期限）；本版变更块白卡 + 左品牌条；≥768px 页宽 750px 居中 | `pages/legal/privacy.vue` `.toc*` `.collect*` `.section` |
| 后台控制台 | 深场页头改用 `$deep/$deep-2/$deep-3`；2×2 指标改白卡；按钮改 `height:auto + min-height` 并等分，长文案不再换行裁切；页头副标题缩为「本机 PG 权威 · 云 PG 备援」；云 PG 连接串单独占行，避免窄屏折出孤行；≥768px 750px 居中 | `pages/admin/index.vue` `.hero` `.metric*` `.btn*` `.row--stack` |
| 购物车 | 行模板重排为「标题/移除 → 状态 → 单价/包装 → 步进/小计」；步进器改 80/72rpx；步进器展示包装数而非 `packQty`（2 盒曾被显示成 2000）；包装行单位改用 `unitName`；零优惠行隐藏并显示「本单暂无优惠」 | `pages/cart/index.vue` `.name-row` `.unit-row` `.summary-none` |
| 收藏夹 | 无图封面改用 `productCover` 过滤 + `coverTint` 铺底 + `@error` 回退；价格与单位合并为「¥x / 支」；默认角标仅在夹名不含「默认」时显示 | `pages/me/favorites.vue` `.fav-cover*` `.fav-unit` `.folder-flag` |
| 商城 | 未登录门禁文案缩为「价格与库存 登录可见」并禁止折行；登录门禁下不再渲染本地 `余 0` 库存 chip；商品卡恢复参差高度，避免拉伸后右列出现大片空白 | `pages/mall/index.vue` `.p-thousand-item--gated` `.status-chip` |
| 全局 | `.sec-title` 去渐变改墨色；`.btn--disabled` 改中性面可读；`.btn--ghost` 改用墨色 16% 细边；`.btn-text` 改 `color:inherit`，ghost 按钮不再白字落白底；购物车/订单/收藏页大标题改墨色；关于页 `.block-title`、详情页标题与「购买方式」去渐变；100% 折扣不再展示 | `styles/theme.scss`、`pages/me/index.vue`、`pages/settings/about.vue`、`pages/mall/detail.vue` |
| 我的 | 分节标题改 block 左对齐墨色；头像改 `$brand-soft` 圆底 + `mx-icon user`；「更换头像」改 `btn--sm btn--block`；`.link-row` 改 grid 两行；设备号中段省略展示，避免 UUID 折行 | `pages/me/index.vue` `.sec-head` `.link-row` `shortDeviceId()` |
| 桌面顶栏 | ≥1000px 隐藏移动端 `home-head`，只保留 `mx-bar` 的品牌 + 一级导航，消除同一页两条顶栏、logo 与购物车入口重复的问题 | `pages/index/index.vue` `.home-head` 媒体查询 |

**构建核验**：Phase 3 三次重建均在删除 `dist` 后带 `MIXMAPP_API_BASE=/mixmapp/api/v1` 执行，构建日志确认「已注入 API 源（同域相对路径）」，并在同一条命令内读回 `index.html`，`window.__MIXMAPP_API_BASE__` 为 `/mixmapp/api/v1`；本地 4173 预览的反代健康检查返回 200。

### 5.2 Phase 3 截图核对（390×844，H5 构建产物）

截图统一存于 `docs/screenshots/benchmark-2026-11-24/`，本轮 15 张全部替换为最终构建产物：

| 截图 | 核对结论 |
|---|---|
| `home.png` | 四个快捷入口统一为自有线性图标；底部商城 tab 与页内袋形一致；精选卡片保持方图 + 序号 + 价格层级 |
| `mall.png` | 登录门禁合并为一行且不折行；未登录不再出现「在售 · 余 0」；商品卡与询价卡各自高度，无拉伸留白 |
| `mall-desktop.png` | 1280 宽四栏、封面 1:1、单卡不超过 320px；顶部导航选中态清晰 |
| `home-desktop.png` | 1280 宽首页只保留一条 `mx-bar` 顶栏（品牌 + 一级导航），不再出现第二条 logo/购物车栏；搜索、快捷入口、精选流从导航下方开始 |
| `detail.png` | 商品标题与「购买方式」改墨色；无 100% 折扣噪音；购买方式、库存门禁与规格表层级清楚 |
| `me.png` | 分节标题左对齐墨色；头像为浅底线性人像；「更换头像」文字可读；链接行标题/说明两行不再截断；设备号单行省略 |
| `cart.png` | 长标题、徽章、单位、库存分层；步进器显示包装数 2 且包装行写「2 盒」；零优惠行已收掉 |
| `orders.png` | 大标题改墨色；条目缩略块 + 两行标题；已发货 chip 与已支付同层级；主次按钮对比明确 |
| `favorites.png` | 默认角标不再重复；价格与单位同一行；无图封面显示线性包装图标 |
| `about.png` | 三段式白卡，结论句 + 证据行；空能力有说明；页脚备案信息完整 |
| `login.png` | 品牌头 → 模式切换 → 白卡表单；登录主按钮反白可读；注册链接品牌色 |
| `research.png` | 历史记录白卡 + 两位编号 + 状态 chip + 相对时间；开研按钮禁用态为中性灰 |
| `research-detail.png` | 头部白卡 + 状态 chip；章节两位编号；报告正文行距与项目符号可读；dock 胶囊按钮 |
| `privacy.png` | 目录 chips 横排可滑；逐条披露卡字段/chip/三行来源用途清楚。因页面超长，单张截图仅覆盖前 3 节，后 11 节复用同一 `.section` 结构未逐屏截取 |
| `admin.png` | 深场页头副标题单行；指标白卡；按钮文案不裁切；云 PG 连接串单行展示；≥768px 居中规则已加 |

***

## 6. 合规边界（重点）

### 6.1 著作权：版式不受保护，具体表达受保护

- 仅「栏目设置、色彩搭配、悬浮框效果」等**版式设计**，法院倾向于不单独作为作品保护；但页面中**文字、图片、美术作品的选择与编排**若体现独创性，可能构成汇编作品。抄袭到「文字图片摆放位置、比例、标题内容高度一致」即可能被认定实质性相似。
- 因此：可以借「双列瀑布流 + 方图卡片 + 吸底购买栏」这类**通用结构**；不能借具体页面的**图文组合、插画、图标、摄影图、文案措辞**。
- 实操红线：不查看、不下载对标站源码；不使用其 CSS/JS 片段；不以截图直接改色复用。

### 6.2 反不正当竞争：避免「整体混淆」

- 判例中，网页整体布局、LOGO 位置、配色、宣传语、荣誉图高度雷同时，即使单个元素不完全相同，也可能构成不正当竞争。
- 本项目已有独立品牌资产（MixmAPP 字标、青/石墨令牌、`mx-logo` 组件），改造中**必须保留**；不得改成对标站的品牌色 + 字标组合。
- 商品图、品牌名、平台信任话术（如「先鉴定后发货」）不得照搬，避免用户误认关联。

### 6.3 素材、字体、商标

- 图标：只用项目自有 `static/` 资源或明确开源许可的图标集，保留许可证文件；不下载对标站图标。
- 字体：继续用系统字体栈（PingFang SC / HarmonyOS Sans / 系统无衬线），不内嵌未授权商业字体。
- 图片：商品图必须来自自有供应链或已授权素材；运营位图片由服务端下发，需保留授权来源记录。

### 6.4 数据与抓取

- 不爬取对标站商品数据、评价、价格来填充本项目；如需外部数据，走官方开放平台/联盟接口并遵守其条款。
- 本项目现有 `catalog` 同步链路只服务自有站点（hznzcn），不扩展到第三方站点。

### 6.5 一句话判断法

改造评审时问三句话：**换掉 LOGO 和品牌色，还像不像那家？图文素材是否全部自有？用户会不会误以为两家有关联？** 任一为「是/否/会」，就打回。

***

## 7. 验收与回滚

- 验收：`pnpm build:h5` 通过；390×844 截图逐页核对（首页、商城、详情、我的、购物车、订单、收藏、关于、登录、研究列表、研究详情、隐私政策、后台）；1280 宽核对桌面四栏与首页单顶栏；深色主题下卡片与价格仍可读；触控目标不小于 88rpx；自有图标在 20–52px 下可辨认，tabBar 与页内袋形一致。
- 已知边界：隐私政策正文长度超过单张截图上限，核对覆盖前 3 节；后 11 节复用同一 `.section` / `.collect-card` 结构，改动随全局样式一起生效。
- 回滚：改动集中在 14 个页面文件 + `theme.scss` / `uni.scss` / `app-shell.scss` + `mx-icon` 组件 + `static/tab/mall*.png` + 1 个构建脚本，`git diff` 可直接反向应用；不涉及数据、接口与路由。

***

## 8. 参考来源

- 上海知识产权法院：抄袭他人网页版式设计构成不正当竞争案 — <https://www.shzcfy.gov.cn/detail.jhtml?id=10013376>
- 北京互联网法院案例（中央网信办转载）：网站页面编排构成汇编作品 — <https://www.12377.cn/jsal/2022/fbb32844_web.html>
- 最高人民法院第一批涉互联网典型案例：网页抄袭与虚假宣传 — <https://www.court.gov.cn/zixun/xiangqing/112611.html>
- 小红书设计语言拆解（双列瀑布流、圆角与阴影） — <https://open-design.ai/plugins/design-system-xiaohongshu/>
- 得物购物链路与商品详情页要素 — <https://www.woshipm.com/evaluating/5299808.html/comment-page-1>
- 移动端商品详情页吸底加购栏的转化依据 — <https://helpcenter.everspring.app/en/help/articles/9385270-how-to-design-the-ideal-product-detail-page>
- Linear / Stripe 定价与首页结构拆解 — <https://csscreme.com/inspiration/best-saas-pricing-pages>、<https://moda.app/blog/saas-landing-page>

***

## 9. 后续专项：全站「两个顶部」收敛（2026-11-25）

### 9.1 根因清单（按页面 / 断点 / 来源）

先说结论：这不是"两条导航栏"。`pages.json` 的 `globalStyle.navigationStyle` 早已是 `custom`，Capacitor 壳是 `NoActionBar` + edge-to-edge（`activity_main.xml` 只有一个 WebView），`manifest.json` 的 `app-plus` 段没有 `titleNView` —— H5 与 APK 都没有原生标题栏。DOM 探针在 390/768/1000/1280/1440 上逐页只找到 1 条 `position:fixed` 顶栏。

真正的重复是「1 条 `mx-bar` + 1 块页面自带 hero」：

| 页面 | 断点 | 第二块"顶部"的来源 |
| --- | --- | --- |
| 商城 `pages/mall/index` | 全断点 | `mx-bar` 无 title 只有 logo；下方 hero 再写 display 级「商城」 |
| 购物车 `pages/cart/index` | 全断点 | 同上，「购物车」写两遍 |
| 通行证 `pages/me/index` | 全断点 | bar logo + hero「星际联邦通行证」+ 通行证卡内第二枚 `mx-logo` 胶囊 |
| 收藏 `pages/me/favorites` | 全断点 | bar「我的收藏」+ hero「收藏夹」 |
| 订单 `pages/orders/index` | 全断点 | bar「我的订单」+ hero「通行证订单」 |
| 研究 `pages/research/index` | 全断点 | bar「研究助手」+ hero「深度研究」 |
| 智能助手 `pages/assistant/index` | 全断点 | bar 与 hero 完全同名「智能助手」 |
| 登录 / 注册 `pages/auth/*` | 全断点 | bar 标题 + 紧贴 bar 的 brand 块（第二枚 `mx-logo`）+ hero「欢迎回来」/「创建 MixmAPP 账号」 |
| 关于 `pages/settings/about` | 全断点 | bar「关于 MixmAPP」+ 深色品牌面板内的 `mx-logo` 胶囊 |
| 后台 `pages/admin/index` | 全断点 | bar 只有 logo；深场面板再用 display 字号写「数据库落点」 |
| 隐私 `pages/legal/privacy` | 全断点 | bar + display 级标题 |
| 商品详情 `pages/mall/detail` | ≥1000 | 真·第二条：`.mx-sticky-bar` 只写了 `position:fixed` 却没锚底，桌面双栏下 static 位置落在视口顶部（0–65px），与 49px 的 `mx-bar` 叠在一起，露出 16px 白条 |
| 首页 `pages/index/index` | ≥1000 | 上轮已修（`.home-head` 在 1000px 媒体查询内隐藏），本轮只校核 |
| 隐私 gate 态 | 全断点 | 同一根因：未锚底的结算条被推到长文档末尾，「同意并继续」实际不可达 |

### 9.2 根部修法：`.mx-sticky-bar` 显式锚底

`position: fixed` 不写 `bottom` 时会停在文档流原位，而不是贴住视口底边。补上 `bottom: 0` 后：

- 详情页桌面端的"第二条顶栏"消失，吸底询价/加购条真正贴底；
- 隐私 gate 的「同意并继续」重新可达；
- 滚动按钮 `site-scroll-buttons.ts` 的避让逻辑（只认"真正贴在视口底部"的条）随之生效。

### 9.3 页面收敛规则（Rule T）

1. `mx-bar` 是全站唯一顶栏，每个断点只出现一条；页面名写进 `mx-bar` 的 `title`。
2. bar 下方只保留紧凑 meta strip（`eyebrow` + 一行计数/说明，整块 ≤56px），不再出现 `$fs-h1` 级别的第二个页面标题。
3. 页面内分区标题（推荐看看 / 按类找货 / 服务端能力 / 设备与网络 …）是内容层级，保留。
4. 顶部区域不再出现第二枚 `mx-logo` 胶囊：登录/注册删 brand 块，关于页与通行证卡改用纯文字字标。
5. 首页保持双态各一条：<1000 用 static `home-head`，≥1000 用 `mx-bar`（品牌 + 一级导航）。

### 9.4 落地清单

- 页面模板：`mall/index`、`cart/index`、`me/index`、`me/favorites`、`orders/index`、`research/index`、`assistant/index`、`settings/about`、`settings/account-delete`、`admin/index`、`auth/login`、`auth/register`、`legal/privacy`（research/detail、local-data、not-found、mall/detail、index 只校核）。
- 样式：`styles/app-shell.scss` 的 `.mx-sticky-bar` 增加 `bottom: 0`；各页 hero 的 padding / 字号 / 颜色按样板收紧（`$sp-5`→`$sp-4`、`$acc-2`/`$acc-6`→`$ink-3`、margin `10rpx`→`8rpx`）。
- 配置：`apps/app/src/pages.json` 18/18 页面全部显式 `"navigationStyle": "custom"`（新增 15 处，保留 3 处），不再依赖 `globalStyle` 继承。
- 原生壳核查报告：`.tmp/topbar-native-audit.md`（逐文件行号依据 + 真机排查顺序）。

### 9.5 验收证据

- 构建：`MIXMAPP_API_BASE=/mixmapp/api/v1 MIXMAPP_MEDIA_BASE=https://img.mixm.top pnpm build:h5`，产物 `index.html` 实测注入 `window.__MIXMAPP_API_BASE__="/mixmapp/api/v1"`。
- 探针：19 个路由 × 5 个断点（390/768/1000/1280/1440）= 95 组合，判据为「固定顶栏恰好 1 条 + 顶部 `mx-logo` 组件 ≤1 + 顶部 260px 内无 2× 正文基准字号的 display 标题」，结果 **0 处异常**；首页低断点按 static 头单独放行、隐私 gate 按 0 条顶栏单独放行。
- 截图：`docs/screenshots/topbar-2026-11-25/`（19 页 × 390 / 1280，共 38 张）。
- 复跑命令：`node .tmp/preview-benchmark.mjs`（4173 预览）→ `node .tmp/verify-topbar.mjs`（探针 + 截图）。
- 未改动：路由、接口、埋点、隐私 gate 逻辑、后台鉴权、tabBar 与吸底栏业务行为。
