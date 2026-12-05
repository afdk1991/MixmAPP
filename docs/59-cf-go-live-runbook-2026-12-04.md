# 59. Cloudflare 上线执行 Runbook（2026-12-04）

> 配套文档：`57-free-cloudflare-migration-2026-12-03.md`（方案与额度边界）、`58-d1-schema-mapping-draft-2026-12-03.md`（阶段 2 蓝本）。
> 本文件是**凭据到位后的逐步操作手册**：每一步给出命令 / 控制台落点 / 校验点；不重复背景论证。
> 接入域仅 `mixm.top` 主域；`laal.top` 已排除，不接入、不联调、不作别名/API/媒体/回调域（见 `deploy/domains.json` → `excludedZones`）。

---

## 1. 当前状态（2026-12-04 实测）

- 本地阶段 1 只读骨架已闭环并通过门禁：`repo-lint`、`domains check`、`typecheck`（ids/contracts/api/app）全绿；`wrangler pages dev` 本地回归 9 个只读端点 200，`summary.total=15045`，列表/详情形状对齐后端契约。
- `deploy/cf/_site/` 已组装：H5 产物 + `_redirects` + `data/` 分片（`meta.json` 0.14 MB、`index.json` 12.15 MB、`products/` 20.07 MB）+ 同级 `functions/`（10 路由 + `_lib/`）。
- **阻断项仍是 Cloudflare 账号凭据**：本机环境变量、`.secrets/`、`~/.wrangler` 登录态、GitHub Secrets、浏览器会话均无 CF 凭据；`mixm.top` NS 仍在 DNSPod（`gregary/dnspod.net` / `david/dnspod.net`），旧子域 A 记录仍指向到期 CVM `115.159.159.11`。DNSPod 解析权限本机已有（`.secrets/tencentcloud.env`，经 `scripts/dnspod.mjs` 实测有效），DNS 增删改可脚本执行。
- 旧 CVM 生产数据（用户/订单/支付/评论/收藏/地址/会话/OAuth 绑定、本机 pg_dump、`api.env`）未取回，**新库从零，旧生产数据不可恢复**。

### 1.1 2026-12-06 复测（线上不可达现状）

- 实测 `www.mixm.top` / `mixm.top` 仍解析到 `115.159.159.11`，80/443 TCP 全不通（超时）；`api`/`img`/`cloud`/`gray`/`preview`/`test`/`data.mixm.top`(A) 同样钉在旧停机 IP。
- 存活支线：`data.mixm.top` CNAME → `data.mixm.top.pages.dnsoe5.com`（EdgeOne Pages，200，标题 `Mim`）；`gy` CNAME → EdgeOne landing（443 通，SSL/落地页异常）。该活站是**早期 React/TSX 旧门户**（非当前 Vue uni-app H5），内嵌 API 仍指旧域，数据/登录链路随旧机离线。
- **决策（2026-12-06）：维持现状**——不改 DNS、不切 EdgeOne 旧门户、不另上静态托管；线上继续不可达，等 CF Token/Account ID 到位后按本手册正式发布。备选出口（GitHub Pages 临时上线当前 H5、切 EdgeOne 旧 React 门面）已评估但未采用，凭据到位前不执行外部写操作。


## 2. 前置凭据与资源清单

| 变量 / 资源 | 用途 | 权限要求（CF 侧） | 存放位置 |
| --- | --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Pages 部署、R2 上传、绑域 | Account → Cloudflare Pages: Edit；Account → R2 Storage: Edit；Zone → DNS: Edit | 本机 `.secrets/cloudflare.env`（已 gitignore）或 GitHub Secrets |
| `CLOUDFLARE_ACCOUNT_ID` | 账号归属 | 仪表板右侧栏或 URL 中读取 | 同上 |
| `CF_PAGES_PROJECT` | Pages 项目名，默认 `mixmapp` | — | 环境变量 / GitHub Vars |
| `CF_PAGES_DOMAINS` | 绑到 Pages 的自定义域（逗号分隔），如 `www.mixm.top,mixm.top` | — | 环境变量 / GitHub Vars |
| `CF_R2_BUCKET` | 商品图 R2 桶名 | 桶内对象读写 | 环境变量 |
| `MIXMAPP_MEDIA_BASE` | 媒体基址；缺省空 = 同源 `/media` | — | 环境变量 / GitHub Vars |

> Token 属敏感授权：不提交进仓库、不贴聊天记录；`.secrets/` 已在 `.gitignore`（第 27 行），`git ls-files .secrets` 应为空。

### 2.1 在 CF 控制台创建 API Token（手动一次）

1. 登录 `https://dash.cloudflare.com`（GitHub SSO 或邮箱密码；二次验证本人完成）。
2. 右上头像 → **My Profile** → **API Tokens** → **Create Token**。
3. 自定义权限（Custom token）：
   - **Account** → `Cloudflare Pages` → **Edit**
   - **Account** → `R2 Storage` → **Edit**
   - **Zone** → `DNS` → **Edit**
4. Zone Resources 选 `mixm.top`（或 All zones 待加站点后补）；创建后复制 Token（只显示一次）。
5. 同一页面/仪表板右侧复制 **Account ID**（32 位十六进制）。

## 3. 本地发布命令链（凭据到位后执行）

> 在仓库根 `F:\合并项目\MixmAPP`，Node 22 / pnpm 9.12。

```powershell
# 0. 写入凭据（示例，值来自 §2.1；.secrets/cloudflare.env 已 gitignore）
#    CLOUDFLARE_API_TOKEN=...
#    CLOUDFLARE_ACCOUNT_ID=...
#    CF_PAGES_PROJECT=mixmapp
#    CF_PAGES_DOMAINS=www.mixm.top,mixm.top
#    CF_R2_BUCKET=mixmapp-media

# 1. 构建 H5（同源只读 API 基址 /api/v1）
$env:MIXMAPP_API_BASE='/api/v1'
pnpm build:h5

# 2. 预编译目录分片（15045 商品 → data/）
pnpm cf:prepare

# 3. 组装 _site（H5 + _redirects + data + 基址注入）
pnpm cf:build

# 4. 发布 Pages（wrangler pages deploy；发布成功后按 CF_PAGES_DOMAINS 绑域）
pnpm cf:deploy

# 5. 上传商品图到 R2（默认干跑；确认清单后 DRY_RUN=0 实传）
DRY_RUN=0 pnpm cf:upload-r2
```

脚本口径：
- `scripts/cf/deploy-pages.mjs`：缺 Token/Account 时干净 SKIP 不染红；发布后经 REST API `POST /accounts/:account/pages/projects/:project/domains` 绑域，已存在跳过，绑域失败只警告不回滚本次发布。
- `scripts/cf/upload-r2.mjs`：以本地 `release/prod-catalog/products/` 实际文件为准（1096 张），key 前缀 `media/products/<basename>`；仅清单存在且本地落盘的对象才上传。
- CI 草案 `.github/workflows/cf-pages.yml`：push main 触发；检出无快照时只构建静态壳并 SKIP 数据/发布；Secrets 缺失时 deploy 步骤 SKIP。

## 4. Cloudflare 控制台步骤（无 Git 直连时的备选 / 复核点）

1. **Pages 项目**：Workers & Pages → Create → Pages → 直连 Git 仓库 `afdk1991/MixmAPP`，或用 wrangler 发布后项目自动生成；构建命令留空（产物由本地/CI 组装进 `deploy/cf/_site`），输出目录指向 `deploy/cf/_site`。
2. **R2 桶**：R2 → Create bucket，名 `mixmapp-media`（与 `CF_R2_BUCKET` 一致）；公开访问二选一：
   - **r2.dev 公开域**：Allow Access 开启，得到 `https://<bucket>.r2.dev`，媒体基址填 `https://<bucket>.r2.dev`；
   - **自定义域**：绑定 `media.mixm.top`，媒体基址填 `https://media.mixm.top`（需 DNSPod/CF 加对应解析，见 §5）。
3. **绑自定义域**：Pages 项目 → Custom domains → Add `www.mixm.top`、`mixm.top`；CF 自动签发边缘证书并做所有权校验。
4. 阶段 2 再建 D1 库（用户生成内容）；阶段 1 不绑 D1/KV。

## 5. DNS 接线（DNSPod → Cloudflare）

当前 NS：`mixm.top` → `gregary.dnspod.net`、`david.dnspod.net`。

### 5.0 实测审计（2026-12-04，经 `scripts/dnspod.mjs list mixm.top`）

DNSPod API 凭据取自 `.secrets/tencentcloud.env`，**本机仍有效**，记录增删改可脚本执行，无需手动登录控制台。全量 98 条：A 85 / CNAME 5 / TXT 6 / NS 2；其中 ENABLE 22、DISABLE 76（禁用的历史占位主机，保持不动）。

**9 条 ENABLE 且指向旧停机 IP `115.159.159.11`，上线时删除或替换：**

| RecordId | 主机记录 | 类型 | 现值 |
| --- | --- | --- | --- |
| 2403690323 | `@` | A | 115.159.159.11 |
| 2450669260 | `www` | A | 115.159.159.11 |
| 2450669261 | `api` | A | 115.159.159.11 |
| 2450669267 | `img` | A | 115.159.159.11 |
| 2450757602 | `cloud` | A | 115.159.159.11 |
| 2403690796 | `data.mixm.top` | A | 115.159.159.11 |
| 2459890953 | `gray` | A | 115.159.159.11 |
| 2459890924 | `preview` | A | 115.159.159.11 |
| 2459890947 | `test` | A | 115.159.159.11 |

**其余 ENABLE 记录（本轮保留不动）：**
- 2 条 DNSPod 默认 NS（方案 A 委派 CF 时才改）。
- EdgeOne / EdgePages 支线 CNAME：`data` → `data.mixm.top.pages.dnsoe5.com.`；`gy`、`gy.mixm.top` → `gale-engine-landing-6j02gsvv.edgeone.cool.` / `gy.mixm.top.pages.dnsoe5.com.`；`_dnsauth.gy` 校验 CNAME。
- 6 条 TXT：`edgeonereclaim.*` / `egeonereclaim.*` 归属校验与 `_dnsauth.mim`，属既有 EdgeOne 支线，不在本轮 CF 迁移范围。

脚本纪律：`scripts/dnspod.mjs` 仅支持 list / create / delete；把旧 A 改成 CNAME = 先 `delete` 旧 RecordId（删除前逐条复读当前值），再 `create` 新记录；不做批量盲删。方案 A 的 NS 委派需在 DNSPod 把两条 `@` NS 改为 CF 分配的 nameserver。

### 方案 A：NS 委派到 Cloudflare（推荐，证书/路由最顺）

1. CF 仪表板 → Add site → 输入 `mixm.top` → 选 Free 计划；CF 扫描现有记录后分配**两个 Cloudflare nameserver**（如 `xxx.ns.cloudflare.com`）。
2. 登录 DNSPod → `mixm.top` → 修改 NS 记录为 CF 分配的两个 nameserver。
3. 等待 NS 生效（分钟到数小时）；之后解析全部在 CF 侧管理，Pages 绑域自动补 CNAME/记录。
4. 旧指向 `115.159.159.11` 的 A 记录在 CF DNS 面板删除。

### 方案 B：不改 NS，子域 CNAME 到 pages.dev（DNSPod 侧加记录）

| 主机记录 | 记录类型 | 记录值 | 说明 |
| --- | --- | --- | --- |
| `www` | CNAME | `<project>.pages.dev` | 主入口 |
| `@`（裸域） | CNAME / CNAME flattening | `<project>.pages.dev` | 裸域 301 → `www.mixm.top`；若 DNSPod 裸域不支持 CNAME，回方案 A |
| `media`（若用 R2 自定义域） | CNAME | R2 公开域 / `media.<project>.r2.dev` | 商品图 |

> 阶段 1 API 同源 `/api/v1`，不需要 `api.mixm.top` 解析；旧 `api/img/cloud` 等子域先不解析或指向 Pages 占位，避免流量落到旧 IP。

## 6. 上线后校验清单

- [ ] `https://<project>.pages.dev/` 首页 200，静态资源 `/assets/*` 加载正常。
- [ ] `https://www.mixm.top/` 200，HTTPS 证书有效；`https://mixm.top/` 301 → `https://www.mixm.top/`。
- [ ] `GET /api/v1/mall/products/summary` → `{data:{total:15045,page:1,pageSize:20,hasMore:true}}`。
- [ ] `GET /api/v1/mall/products?page=1&pageSize=20` → `{data:[…]}` 20 条；详情 `/mall/products/:id` 描述与图片完整。
- [ ] 分类 `/mall/categories`、规格 `/mall/specs?c3=`、推荐 `/home/rcs?limit=6`、评论 `/mall/comments` 均 200。
- [ ] 抽查商品图可访问；R2 已传 1096 张（见 §7 缺失口径）。
- [ ] 旧 A 记录无残留指向 `115.159.159.11`。

### 6.1 更新 GitHub Vars（旧值仍指旧停机域）

当前仓库 Vars 指向旧 CVM，上线后按新域更新（`gh variable set` 或控制台）：

| Var | 旧值（旧机） | 新口径 |
| --- | --- | --- |
| `MIXMAPP_API_BASE` | `https://api.mixm.top/mixmapp/api/v1` | 同源 `/api/v1`（CI build 已注入；保留同源口径） |
| `PAGES_API_BASE` | `https://api.mixm.top/mixmapp/api/v1` | 同源 `/api/v1` |
| `MIXMAPP_MEDIA_BASE` | `https://img.mixm.top` | R2 公开域或 `https://media.mixm.top` |
| `SITE_BASE_URL` | `https://www.mixm.top` | `https://www.mixm.top`（域不变，复核可访问） |
| `HEALTH_BASE_URL` | `https://api.mixm.top/mixmapp` | 阶段 1 只读层同源；健康检查端点待阶段 2 后端接入后对齐 |

## 7. 已知边界与缺失口径（不视为上线缺陷）

- **本地图片快照不完整**：详情分片引用 841 个图片 basename，其中 **372 张本地目录缺失**（旧生产媒体随旧 CVM 回收，不可恢复）；目录现有 **1096 张**，其中 627 张未被当前分片引用（冗余，仍全传 R2，免费额度内成本可忽略）。缺失图片前端走兜底/裂图，需重新采集或补图后替换。
- **目录主数据不进 D1**：15045 条 + 规格文本超 D1 合理边界，留 R2/静态分片；D1 只存用户生成内容与运营上下架标记。
- **阶段 1 只读**：购物车/下单/收藏/写评论/账号/登录/支付/AI/地图/推送链路不开放；第三方凭据保持 `disabled/off/console/dev` 占位，不伪造联调。
- **旧 SSH 部署凭据**（`DEPLOY_HOST/DEPLOY_USER/DEPLOY_SSH_KEY_B64`）随旧机失效；CF 方案走 Pages/Functions 发布，不再走 SSH。
- **未使用/排除**：`laal.top` 不接入；`hznzcn` 源站不再采集，已入库 hzn 商品保留不动。

## 8. 回滚与风险

- Pages 每次部署生成独立预览部署，控制台可一键回退到上一部署；静态分片与 Functions 随部署包一起回退。
- DNS 改动可逆：NS 委派可在 DNSPod 改回原 NS；CNAME 记录删除即恢复。
- R2 桶误删/覆盖不可直接恢复；上传前确认桶名与 key 前缀 `media/products/` 不与其他站点混用。
- 新环境 `JWT_SECRET` / `ADMIN_TOKEN` 需重新生成强随机值（阶段 2 写链路启用前）；旧会话与旧 token 全部失效，与数据从零一致。
