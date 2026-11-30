# MixmAPP 全站页面重新研发实施计划

> **For agentic workers:** 按任务顺序执行；每个 Wave 结束后运行门禁并复核产物，未通过前不进入生产部署。

**Goal:** 在保留现有 Fastify API、契约、数据库与生产数据的前提下，把 18 个前端页面重构为统一、可复用、状态完整的 uni-app/Vue3 页面层。

**Architecture:** 页面只编排状态与交互；领域判定留在 `api/mall.ts`、`api/comments.ts` 等领域模块；跨页重复结构提升为 `apps/app/src/components/*` 业务组件；视觉全部消费 `--mx-*` / SCSS 令牌。

**Tech Stack:** uni-app 3、Vue 3.4、TypeScript 5.6、SCSS、Fastify 5、Zod contracts、Vitest。

---

## 文件结构

### 新建

- `docs/51-page-redevelopment-matrix-2026-11-30.md`：18 页路由、API、状态分支、缺口与迁移 Wave 矩阵。
- `apps/app/src/components/mx-section-header/mx-section-header.vue`：分节标题、说明、右侧动作槽。
- `apps/app/src/components/mx-chip/mx-chip.vue`：分类/状态/筛选胶囊，支持选中态与禁用态。
- `apps/app/src/components/mx-list-row/mx-list-row.vue`：标题、说明、值、箭头与危险动作槽。
- `apps/app/src/components/mx-field/mx-field.vue`：表单标签、输入、辅助/错误说明与禁用态。
- `apps/app/src/components/mx-action-bar/mx-action-bar.vue`：吸底主/次按钮槽与安全区偏移。
- `apps/app/src/components/mx-product-price/mx-product-price.vue`：价格、单位、原价、询价/登录可见占位。
- `apps/app/src/components/mx-product-status/mx-product-status.vue`：询价、缺货、待确认、登录可见状态。

### 修改

- 现有页面在后续 Wave 中逐步接入共享组件；本 Wave 不改动 API 路由、数据库迁移、第三方适配器与生产凭据配置。
- `styles/` 只在现有令牌不足时补充通用令牌；不新增页面裸色值。

## Task 1: 建立全站页面矩阵

**Files:**
- Create: `docs/51-page-redevelopment-matrix-2026-11-30.md`

- [ ] **Step 1: 登记 18 个路由**

逐条对齐 `apps/app/src/routes.ts` 与 `apps/app/src/pages.json`，记录：页面路径、中文职责、主要 API/状态模块、公开/登录能力、必须覆盖的状态、已知 mock/关闭边界、所属 Wave。

- [ ] **Step 2: 标注禁止越界项**

在矩阵中明确：Research 仍是前端 mock；Assistant 受服务端 `/meta.thirdParty.ai` 控制；支付/短信/地图/推送/OAuth 缺凭据时不补假联调；商品匿名读与登录读不得混用。

- [ ] **Step 3: 运行规则门禁**

Run: `pnpm lint`
Expected: `✓ 规则检查通过`

## Task 2: 基础排版与选择器组件

**Files:**
- Create: `apps/app/src/components/mx-section-header/mx-section-header.vue`
- Create: `apps/app/src/components/mx-chip/mx-chip.vue`
- Create: `apps/app/src/components/mx-list-row/mx-list-row.vue`

- [ ] **Step 1: 实现分节标题**

`mx-section-header` props：`title: string`、`hint?: string`、`align?: 'start' | 'center'`。插槽：`default` 左侧附加、`action` 右侧动作。样式使用 `$fs-h3/$ink`、`$ink-3`、`$sp-2/$sp-3`，不写裸色。

- [ ] **Step 2: 实现选择胶囊**

`mx-chip` props：`label: string`、`active?: boolean`、`disabled?: boolean`、`tone?: 'default' | 'brand' | 'danger'`。事件：`select`。选中态使用 `$brand-soft/$brand-deep`，危险态使用 `$signal-soft/$signal`，禁用态降透明度并阻断事件。

- [ ] **Step 3: 实现列表行**

`mx-list-row` props：`title: string`、`hint?: string`、`value?: string`、`arrow?: boolean`、`danger?: boolean`、`disabled?: boolean`。插槽：`action`。点击事件 `select`；禁用态不触发事件。

- [ ] **Step 4: 类型检查**

Run: `pnpm typecheck`
Expected: 所有工作区包通过，无新增 Vue/TS 错误。

## Task 3: 表单与吸底动作组件

**Files:**
- Create: `apps/app/src/components/mx-field/mx-field.vue`
- Create: `apps/app/src/components/mx-action-bar/mx-action-bar.vue`

- [ ] **Step 1: 实现字段组件**

`mx-field` props：`label: string`、`type?: string`、`value: string`、`placeholder?: string`、`error?: string`、`hint?: string`、`disabled?: boolean`、`multiline?: boolean`、`autocomplete?: string`。事件：`update:modelValue`、`enter`。错误行使用 `$signal-soft/$signal`，输入框边框使用 `$paper-3/$line-strong`。

- [ ] **Step 2: 实现吸底动作栏**

`mx-action-bar` props：`variant?: 'default' | 'tab'`、`primaryText?: string`、`secondaryText?: string`、`primaryDisabled?: boolean`、`secondaryDisabled?: boolean`、`primaryKind?: 'primary' | 'danger'`。事件：`primary`、`secondary`。底部安全区与 tabBar 偏移复用 `app-shell.scss` 的 `.mx-sticky-bar` 契约。

- [ ] **Step 3: 构建检查**

Run: `pnpm build:h5`
Expected: H5 构建成功，产物注入现有 API/媒体基址。

## Task 4: 商品展示领域组件

**Files:**
- Create: `apps/app/src/components/mx-product-price/mx-product-price.vue`
- Create: `apps/app/src/components/mx-product-status/mx-product-status.vue`

- [ ] **Step 1: 实现价格组件**

`mx-product-price` 接收 `product: MallProductDto` 类型的必要字段；优先复用 `listPriceText`、`priceUnitLabel`、`priceText`、`INQUIRY_NOTICE`、`LOGIN_VISIBLE_TEXT`。询价与登录可见只显示占位，不显示 `¥0.00`。

- [ ] **Step 2: 实现状态组件**

`mx-product-status` 按 `isInquiryProduct`、`isOutOfStock`、`isStockUnconfirmed`、`isLoginGated` 输出唯一主状态；说明文字复用 `INQUIRY_NOTICE`、`OUT_OF_STOCK_NOTICE`、`STOCK_UNCONFIRMED_NOTICE`。

- [ ] **Step 3: 领域回归**

Run: `pnpm test`
Expected: 既有 API 测试全部通过；PostgreSQL 集成用例维持跳过口径。

## Task 5: Wave 1 收口

**Files:**
- Modify: 前述新建组件与矩阵文档

- [ ] **Step 1: 全量门禁**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build:api
pnpm build:h5
```

Expected: 全部退出码 0；H5 构建报告静态快照与 sitemap 生成成功。

- [ ] **Step 2: 页面迁移预留**

确认每个新组件都不直接发起 API 请求、不持有会话状态；页面后续接入时只通过 props/事件通信。

- [ ] **Step 3: 记录边界**

在矩阵中保留 Research mock、AI disabled、第三方渠道关闭、Gitee/GitLab 未接通等边界，不把后续手动发布误记为自动生产链路。

## 后续 Wave（本计划先完成 Wave 1 基础层，再按检查点拆分）

1. **Wave 2 交易主链路**：商城列表、商品详情、购物车、订单、收藏夹、首页推荐位。
2. **Wave 3 账号与设置**：登录、注册、通行证、关于、本地数据、账号注销。
3. **Wave 4 内容与运营**：研究列表/详情、AI 助手、后台、隐私政策、404。
4. **Wave 5 现场复核**：390px/1280px 浏览器核对、生产探针、第三方开关与文档边界。
