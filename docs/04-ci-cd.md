# 构建、测试、部署、运维自动化

目标：**提交代码 → 门禁 → 多端产物 → 静态发布 → API 原子发布 → 线上校验**，全程无需人工步骤；凭据缺失时显式 SKIP，绝不假绿。

---

## 1. 流水线总览

```
push / PR
   │
   ├─ ci.yml            门禁（版本/域名/规则/类型/测试/构建/健康检查）+ 三端产物 artifact
   ├─ android.yml       H5 → Capacitor sync → 单测/lint → assembleDebug → badging+AAB 验签 →（签名 Secrets 齐备）bundleRelease
   └─ deploy.yml（仅 main push / 手动 dispatch；v* tag 不触发生产）
        ├─ build         门禁 + H5 产物抽检 + 打 API / H5 / 可选 catalog 发布包
        └─ api           SSH 上传 → 原子发布 → 版本断言 + 线上健康校验
                                    
schedule（北京时间每日 02:20）
   └─ ops-nightly.yml   线上健康巡检 + 远端数据库备份

手动 dispatch（不再随 push 自动触发）
   ├─ rollback.yml      一键回滚 + 回滚后线上断言
   ├─ pages.yml         单文件 H5 发布 GitHub Pages（外部托管已暂停）
   └─ image.yml         ghcr 镜像构建 + 容器冒烟（外部镜像仓库已暂停）
```

共 7 个 GitHub Actions 工作流：`ci` / `deploy` / `android` / `ops-nightly` / `rollback` / `pages` / `image`。
本地等价入口：`pnpm verify`（规则检查 → 类型检查 → 自动化测试 → API 构建 → H5 构建，见 `scripts/verify.mjs`）；`version:check` 与 `domains:check` 是 CI 前置步骤，未纳入 `verify`。

---

## 2. 工作流明细

### `ci.yml`

- 触发：push 到 `main` / `develop`、`v*` tag、向 `main` 的 PR。
- 环境：`ubuntu-latest`、Node 22、pnpm 9.12.0（`--frozen-lockfile`）、PostgreSQL 16 service（`REQUIRE_DATABASE_URL=1`、`RUN_MIGRATIONS=1`）。
- 步骤：`version:check` → `domains:check` → `lint` → `typecheck` → `db:migrate` → `test` → 真实 PostgreSQL 集成测试 → `build:api` → `build:h5` → 启动 API 探 `readyz` / `healthz` / `meta` → `build:mp-weixin` → 上传 `mixmapp-artifacts`（api dist、h5、mp-weixin）。
- 并发：同一 ref 只跑一次，新提交自动取消旧任务。

### `android.yml`

- 触发：`apps/app/**`、`apps/mobile/**`、`packages/**`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、`version.json`、工作流自身变更；PR 同口径；手动 dispatch 可勾选是否同时出 release AAB。
- 步骤：读 `version.json` → `node scripts/build-h5.mjs`（注入壳内 API 源）→ `pnpm --filter @mixmapp/mobile sync:android`（sync + 注入）→ `android-inject-base.mjs --check` → `setup-java 21` → `testDebugUnitTest`（本地单测，失败阻断）→ `lint`（Android lint，失败阻断）→ `assembleDebug` →（签名 Secrets 齐备时）`bundleRelease` → `Verify APK badging & AAB signature`（`aapt2 dump badging` 核版本 + `jarsigner -verify` 核签名）→ 上传 APK/AAB；无签名 Secrets 时打 `::warning::`，不出 AAB。
- 本地等价：`pnpm --filter @mixmapp/mobile build:bundle` 直接出已签 AAB（对齐 CI 的 `bundleRelease` 能力）。
- Android SDK 用 runner 自带，**JDK 固定 21**（`actions/setup-java@v4`，temurin 21；Capacitor 7 按 Java 21 编译，JDK 17 会报「无效的源发行版: 21」）。
- 壳内 API 源默认 `https://api.mixm.top/mixmapp/api/v1`，可用仓库变量 `vars.MIXMAPP_API_BASE` 覆盖。

### `deploy.yml`

| Job | 内容 | 失败影响 |
|---|---|---|
| `build` | lint/typecheck/test/build:api → H5 绝对基址构建 + `deploy/check-h5-artifacts.mjs` 抽检 → `pnpm deploy --prod` 打 `api-<sha>.tar.gz`（含 `dist`、`node_modules`、`infra/sql`、`scripts`、`version.json`）与 `h5-<sha>.tar.gz`；可选 `catalog-<sha>.tar.gz` | 阻断发布 |
| `api` | scp 发布包与 `deploy/` 脚本 → 远端 `atomic-release.sh` → `deploy-engine.mjs --verify-only` 版本断言 → `healthcheck.mjs` | 自动回滚；无 SSH 凭据时全 SKIP |

> 原 `static` job（Cloudflare Pages 自动发布）已移除：外部托管暂停，Pages 改由 `pages.yml` 手动 dispatch。tag 为不可变历史快照，不触发生产部署。

### `ops-nightly.yml`

- cron `20 18 * * *`（UTC 18:20 = 北京时间 02:20），两个 job：`health`（有 `HEALTH_BASE_URL` 才跑，否则 SKIP）+ `backup`。
- 备份经 SSH 在远端执行：`BACKUP_DIR=/var/lib/mixmapp/backups node scripts/backup.mjs`（`pg_dump | gzip`，保留 14 天）；私钥用 `DEPLOY_SSH_KEY_B64` 单行传输；无凭据时 SKIP。

### `rollback.yml` / `pages.yml` / `image.yml`（均为手动 dispatch）

- `rollback.yml`：输入回退步数 → 写私钥 → ssh 执行 `deploy/rollback.sh <steps>` → `deploy-engine.mjs --verify-only --expect-version=any` 断言「线上是正式号且健康」；与 `deploy.yml` 共用 `deploy-production` 并发锁与远端 flock。
- `pages.yml`：单文件 H5（`MIXMAPP_H5_BASE=/MixmAPP/`）+ `index.html` / `404.html` / `.nojekyll` → `actions/deploy-pages@v4`；push 触发段已注释，仅手动。
- `image.yml`：构建并推送 `ghcr.io/<owner>/mixmapp`（用内置 `GITHUB_TOKEN`）→ 真起容器跑迁移与 `readyz` / `meta` 冒烟；push 触发段已注释，仅手动。

### `.gitee/pipeline.yml`

- 两 stage：`gates`（同 ci.yml 的门禁与三端构建）、`publish`（重建 H5 并发布 Pages）。
- Gitee Go 的变量需在仓库「流水线 → 变量」里配置，见下表。

---

## 3. 需要的 Secrets / Variables

| 名称 | 类型 | 用途 | 缺失时 |
|---|---|---|---|
| `DEPLOY_SSH_KEY_B64` | secret | API 服务器登录（base64 单行私钥，避免换行破坏 OpenSSH 私钥） | API 发布 / 备份 / 回滚 SKIP |
| `DEPLOY_HOST` | secret | 目标主机 | 同上 |
| `DEPLOY_USER` | secret | 登录用户 | 同上 |
| `ANDROID_KEYSTORE_BASE64` | secret | release 签名 | 只出 debug APK |
| `ANDROID_KEYSTORE_PASSWORD` | secret | 签名库口令 | 同上 |
| `ANDROID_KEY_ALIAS` | secret | 签名别名 | 同上 |
| `ANDROID_KEY_PASSWORD` | secret | 签名口令 | 同上 |
| `HEALTH_BASE_URL` | var | 线上健康校验基址（`ops-nightly` / `deploy`） | 跳过校验 |
| `MIXMAPP_API_BASE` | var | H5 / 壳内 API 绝对地址（目标 `https://api.mixm.top/mixmapp/api/v1`） | 用工作流内默认值 |
| `MIXMAPP_MEDIA_BASE` | var | 图片媒体基址（`https://img.mixm.top`） | 用默认值 |
| `PAGES_API_BASE` | var | `pages.yml` 单文件 H5 的 API 基址 | 用默认值 |
| `DEPLOY_CATALOG` | var | 置 `1` 才携带并校验商品数据包 | 不发布商品数据 |
| `SITE_BASE_URL` | var | 验收站点根（默认 `https://www.mixm.top`） | 用默认值 |
| `EXPECT_VERSION` | var | 可选，发布后版本精确期望值 | 仅要求非预览后缀 |

> 静态托管平台只发前端文件，没有 `/api/v1` 路由。`MIXMAPP_API_BASE` 会在构建时写入
> `window.__MIXMAPP_API_BASE__`，前端优先读取它；也可以部署后直接改 HTML 里的这一行，
> 不必重新构建。API 侧记得把静态站域名加进 `CORS_ORIGINS`（默认 `*` 时无需配置）。

> 私钥一旦带口令，`ssh -i` 在非交互环境无法签名，会表现为「服务端 Accepted 但客户端 Permission denied」；CI 必须用**无口令**私钥。

---

## 4. 部署拓扑

```
/opt/mixmapp/
├─ releases/            每次发布一个时间戳目录，保留最近 5 个
├─ current -> releases/<stamp>   （符号链接，原子切换）
└─ deploy/              发布与回滚脚本（由 CI 同步）
/etc/mixmapp/api.env    运行环境变量（systemd EnvironmentFile）
/var/log/mixmapp/       应用日志
```

服务：`mixmapp-api.service`（systemd，`Restart=always`，读取 `/etc/mixmapp/api.env`，暴露 8080）。
反代（2026-11-14 改版）：`infra/nginx/api.mixm.top.conf`（`/mixmapp/` 剥前缀、`/api/` 原样 → 127.0.0.1:8080）；站点入口 `infra/nginx/www.mixm.top.conf`，裸域 301 `infra/nginx/mixm.top.conf`。`cloud.mixm.top` 为兼容入口（在用；2026-11-15 曾标记退役、同日恢复），只服务存量 H5 与旧 APK 内嵌基址，新流量走 www / api。

### 原子发布流程（`deploy/atomic-release.sh`）

1. 解包到 `releases/<stamp>`，校验 `dist/index.js` 存在。
2. `ln -sfn` 切换 `current`（原子操作，切换前线上仍在跑旧版）。
3. `node dist/db/migrate.js` 执行迁移（幂等，失败即停）。
4. `systemctl restart mixmapp-api`。
5. 连续 20 次 `/api/v1/healthz` 探活（1 秒间隔）。
6. 任一步失败 → 把 `current` 切回上一版 → 重启 → 退出码非 0。
7. 成功后清理，只保留最近 5 个 release。

### 回滚

```bash
bash /opt/mixmapp/deploy/rollback.sh      # 回退 1 个版本
bash /opt/mixmapp/deploy/rollback.sh 2    # 回退 2 个版本
```

回滚只切符号链接并重启，不回滚数据库迁移（迁移必须是只增不改的幂等脚本）。

---

## 5. 部署前的一次性准备

```bash
# 服务器（Ubuntu 22.04 示例）
sudo useradd -r -s /usr/sbin/nologin mixmapp
sudo mkdir -p /opt/mixmapp/{releases,deploy} /var/log/mixmapp /etc/mixmapp
sudo cp infra/systemd/mixmapp-api.service /etc/systemd/system/
sudo cp infra/nginx/{www,api,img,mixm,cloud}.mixm.top.conf /etc/nginx/conf.d/   # cloud 为兼容入口（在用），vhost 保留
sudo systemctl daemon-reload && sudo systemctl enable mixmapp-api

# 环境变量（权限 600）
sudo install -m 600 .env.example /etc/mixmapp/api.env
sudo editor /etc/mixmapp/api.env    # 填 JWT_SECRET / DATABASE_URL / 各家凭据
```

发布用户在 `/etc/sudoers.d/mixmapp-deploy` 里只授权执行发布与回滚脚本所需命令，不给完整 root。

---

## 6. 门禁为什么这样定

| 关卡 | 拦什么 | 成本 |
|---|---|---|
| `lint`（`scripts/repo-lint.mjs`） | `console.log`、`.only`、硬编码密钥、TODO/FIXME、Vue 标签未闭合，外加路由 / API / 文档编号唯一性 | 不引 ESLint 全家桶 |
| `typecheck` | 跨包类型漂移（尤其 `contracts` 改动未同步端侧） | 5s |
| `test` | 发号碰撞、鉴权流程、支付签名往返与篡改检测 | 7s |
| `build:api` / `build:h5` | 构建期错误、依赖缺失 | 12s |

全量 `pnpm verify` 适合放进 pre-push 或本地循环（本次未实测耗时，旧文档的「约 25 秒」不再作为承诺）。
