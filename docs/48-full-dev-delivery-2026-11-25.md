# 48 · 全量开发交付报告（2026-11-25）

> 基线口径：本报告只陈述本轮**实际读到 / 实测到**的当前仓库状态；未实测项显式标注，不沿用旧报告的过时断言。
> 仓库根：`F:\合并项目\MixmAPP`；版本单一事实源 `version.json` = `0.0.2 / release / released:[0.0.1,0.0.2]`；git tag 已有 `v0.0.1`、`v0.0.2`，README 展示 `V0.0.2`。

## 1. 需求梳理

- **项目定位**：一个账号跑通所有端——uni-app 单码多端（Vue 3 + TypeScript）+ Fastify API + 全局自动发号 + 四类第三方能力 + 从提交到交付的全链路自动化；绿地项目，全部代码在本仓自洽（`README.md:3-9`）。
- **本次目标**：把文档与当前实现对齐（页面数、PWA 宣称、工作流速览、JDK/出包方式、签名状态、版本口径、测试数），并产出一份可复核的全量开发交付报告；仅改文档，不动源码、不动 `version.json` 与版本块、不执行 git 写操作。
- **在途资产**：商品详情富化（0024）已实现且测试通过，但工作区仍为 M / `??` 状态，**未提交 git**；原交付文档 `docs/47-product-enrichment-delivery-2026-11-25.md` 原样保留。

## 2. 模块拆解

| 模块 | 职责（依据当前文件） |
|---|---|
| `apps/app` | uni-app 单码多端；`src/pages.json` 注册 **18 个页面**（含 research 两页、legal/privacy、me/favorites、settings/account-delete、settings/local-data、assistant、error/not-found），tabBar 4 项（首页/商城/购物车/通行证）。H5 路由 history 模式，base `/`（`src/manifest.json`）。 |
| `services/api` | Fastify 5 + zod + jose + pg；`modules/`（mall、auth、oauth、支付等）、`routes/`、`db/`（Memory / PostgreSQL 双驱动）；`/api/v1/healthz` 报进程与能力快照，`/readyz` 查数据库连通性。 |
| `packages/ids` | 雪花 ID / ULID / UUIDv7 / Crockford MixmAPP 号码，一次发号多值产出。 |
| `packages/contracts` | zod schema 与 DTO 契约；本轮含 `ProductEnrichment` / `ProductDto.enrichment`。 |
| `apps/mobile` | Capacitor 7.6.10 壳；`sync:android` = `cap sync` + API 源注入；release 签名回退 `.secrets/`；`OnBackPressedDispatcher` 返回键、站外链接 `ACTION_VIEW`；applicationId `top.mixm.app`。 |
| `infra` | SQL 迁移（含本次 `0024_product_enrichment.sql`）、Nginx vhost（www / api / img / mixm / cloud）、systemd 单元。 |
| `scripts` | 门禁（repo-lint / verify / version / domains）、构建（build-h5 / android-build / android-inject-base / android-smoke）、运维（backup / healthcheck / deploy-engine / serve-h5）。 |
| `deploy` | 原子发布与回滚（`atomic-release.sh` / `rollback.sh`）、域名单一真源 `domains.json`、H5 产物抽检与 catalog 验收脚本。 |
| `cloudbase` | 生产 API 数据层的云 PG SQL 桥（`public.mix_exec`）见于历史取证；静态托管已暂停（2026-11-13），回源候选切到 `api.mixm.top`。**当前实时状态需现场核验**。 |

## 3. 实现清单（本次完成的改动）

1. **文档对齐（本代理）**：`README.md`、`docs/04-ci-cd.md`、`docs/05-runbook.md`、`docs/android-build.md` 按当前实现修正；新建本报告。
2. **Android 合规（已落地）**：`variables.gradle` 的 compileSdk/targetSdk 升至 36、AGP 升至 8.13.0、`apps/app/src/manifest.json` 的 app-plus targetSdk 同步 36；edge-to-edge 用 `WindowCompat.setDecorFitsSystemWindows(false)` + `ViewCompat.setOnApplyWindowInsetsListener` 处理系统栏 insets，替代失效的 `windowOptOutEdgeToEdgeEnforcement`；`AndroidManifest.xml` 补 `resizeableActivity`；instrumentation 断言已改为 `top.mixm.app` 并新增 targetSdk=36 断言；签名的 release AAB 已产出并核验；CI（android.yml）新增单测/lint/badging+AAB 验签步骤，`apps/mobile/package.json` 补 `build:bundle`。**编译验证受本机 safe-delete 环境限制未在本沙箱完成，需现场 `gradlew assembleDebug` 回归（见 §7）。**
3. **前端现状核验**：`uni.scss` 色板已映射为 `var(--mx-*)`；`styles/theme.scss` 有 `prefers-color-scheme` 深色分支；`index.html` 无 `user-scalable=no` 且首屏同步主题；部分页面已有 `aria-label`；README 已补记。
4. **商品富化（在途，非本次提交）**：迁移 0024、`tools/product-enrichment/`、contracts 类型、API 模块与 `test/enrichment.test.ts`（3 例）均已落地；见 `docs/47`，本轮未改其内容。

## 4. 问题修复账

| 级别 | 问题 | 结论 |
|---|---|---|
| 🔴 | targetSdk 35，主流商店合规门槛为 36 | **已修**：compileSdk/targetSdk/manifest 升至 36、AGP 8.13.0、edge-to-edge insets、resizeableActivity；编译与真机回归待现场完成（本机 safe-delete 限制） |
| 🔴 | 商品富化资产未入库（M / `??`），有丢失风险 | **未修**：在途，待 team-lead 决定提交时机 |
| 🟡 | README：6 个页面 / PWA / 68 例 / 4.1 MB / 4 个 workflow 等过时 | **已修**（本代理，逐项有当前文件证据） |
| 🟡 | 04-ci-cd：JDK 17、`assembleRelease`、`static` job、5 条规则、旧 Secrets | **已修** |
| 🟡 | 05-runbook：Android 签名「未验证」、线上部署「未执行」 | **已修**：签名已完成；线上改为「需现场核验」 |
| 🟡 | android-build：重置态版本 0.0.0 / 签名核验「尚未做」 / targetSdk 写死 | **已修** |
| 🟡 | instrumentation 包名断言错误 | **已修**（另一代理） |
| 🟢 | PWA 能力缺失（无 Web App Manifest、无 Service Worker） | **未实现**：README 已改为准确表述；是否补齐待决定 |
| 🟢 | `aria-label` 仅部分页面 | **部分完成**：可继续覆盖交互元素 |

## 5. 验证矩阵

| 项 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 文档编号唯一性 | `node scripts/repo-lint.mjs` | ✅ 通过（报告落盘后已复跑） | `✓ 规则检查通过` |
| 版本一致性 | `node scripts/version.mjs check` | ✅ 通过 | `✓ 版本一致性校验通过：构建 0.0.2（versionCode 3）/ 展示 0.0.2（channel=release）` |
| 测试 | `pnpm test` | ✅ 21 文件通过 / 1 跳过；196 例通过 / 9 跳过 | Vitest 汇总（`enrichment.test.ts (3 tests)` 在内） |
| AAB 签名 | `jarsigner -verify app-release.aab` | ✅ 已签名 | X.509 `CN=MixmAPP, OU=Mobile, O=MixmAPP`，SHA384withRSA 2048，有效期 2026-11-14 ~ 2056-11-06 |
| typecheck | `pnpm -r --no-bail typecheck` | ✅ 4 包通过（team-lead 本轮实测） | contracts / ids / services/api / apps/app 全 Done，exit 0 |
| build:api | `pnpm build:api` | ✅ 通过（team-lead 本轮实测） | tsup v8.3.5，5 个 ESM 产物，246ms，exit 0 |
| build:h5 | `pnpm build:h5` | ⚠️ 环境受限（team-lead 本轮实测） | 非项目缺陷：WorkBuddy 沙箱 safe-delete 拦截 `dist/build/h5/static` 清理（`genie-trash`: Some operations were aborted），编译前清空失败；用户正常终端不受影响 |
| 真实 API 调用 | `curl localhost:8094/api/v1/*` | ✅ 全通过（team-lead 本轮实测） | `/healthz` 200、`/meta` version=0.0.2、`/mall/categories` 6 中文类目计数正确、`/mall/products` 25,995 B、注册 201 并分配 `MixmAPP-039R-…` 号、`/me` 认证态正常（内存驱动，仅验证逻辑） |
| enrichment 端到端（真实 PG） | 富化跑批 + 详情回显 | ⚠️ 环境受限 | 逻辑由 `enrichment.test.ts` 3 例 + 全量测试覆盖；真实 PG 需 `DATABASE_URL`，本沙箱无 `.env` 未实测，`docs/47` 报告为开发机 15,037 条真实结果 |
| API 线上状态 | `curl https://www.mixm.top/api/v1/healthz`、`/meta` | **未实测**（本轮未连生产机） | 需现场核验，不编造 |
| 浏览器 / H5 预览 | Edge headless + CDP（`ui-review/audit.mjs`） | **未实测**（本轮未启动浏览器，且 build:h5 受环境限制） | 需现场在产物可用后跑 10 页 × 3 视口截图 |

## 6. 文档状态表

| 文档 | 状态 | 本轮动作 |
|---|---|---|
| `README.md` | 已对齐 | 修页面数、PWA、workflow、APK/AAB 体积、测试数、签名、深色模式；版本块未动 |
| `docs/04-ci-cd.md` | 已对齐 | JDK 21、7 workflow、`bundleRelease`、ci.yml 步骤、实际 Secrets/变量 |
| `docs/05-runbook.md` | 已对齐 | 签名状态、线上部署「需现场核验」 |
| `docs/android-build.md` | 已对齐 | 签名核验、targetSdk 口径、版本 0.0.2 / code 3、产物体积 |
| `docs/47-...enrichment...` | 在途，原样保留 | 未改；对应源码未提交 git |
| `docs/48-...`（本文） | 新建 | 编号 48 无冲突（现最大编号 47） |
| 其他 docs（01/02/03/06/07…） | 未逐篇复核 | 本轮不承诺其全部时效 |

## 7. 已知限制与未验证项

1. 线上生产实时状态、真实短信 / 支付 / 地图 / 推送 / AI、iOS / 鸿蒙 / 小程序发布均**未实测**，缺凭据或外部条件。
2. typecheck 与各类 build 本轮未重跑；验收请以 team-lead 的实测基线为准并现场复跑。
3. targetSdk 36 升级已落地，但编译未在本沙箱验证（safe-delete 环境限制）；升级后预测性返回、edge-to-edge 遮挡与真机冒烟需现场回归。若现场 `gradlew` 因 AGP 8.13 出现不兼容，回退到 8.9.1（满足 API 36 下限）并重编译。
4. 商品富化未提交 git；`docs/47` 中的数据库富化结果在开发环境，生产数据未改动。
5. PWA（manifest + Service Worker）未实现；`apps/app/src/manifest.json` 不是 PWA manifest。
6. AAB 签名证书为自签名，`jarsigner` 的 PKIX 链告警属预期；上架侧是否Accept需以商店为准。

## 8. 下一步建议

1. 现场回归 targetSdk 36：`gradlew assembleDebug` → `aapt2 dump badging`（核 targetSdk=36）→ `node scripts/android-smoke.mjs`（返回键 / edge-to-edge 遮挡 / 预测性返回）。
2. 由 team-lead 决定商品富化在途资产的提交与发布节奏（含 0024 迁移在生产机执行）。
3. 现场复核 `curl https://www.mixm.top/api/v1/healthz` 与 `/meta` 的版本字段，确认与 `version.json`（0.0.2）一致。
4. 决策是否补齐 PWA（manifest + SW）与全站 `aria-label` 覆盖。
5. 发布前跑一次完整 `pnpm verify` 并归档输出。
