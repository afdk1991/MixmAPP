# Cloudflare Pages 阶段 1 只读静态站

承接旧腾讯云 CVM（`115.159.159.11`，已到期不续费）的纯免费迁移第一阶段。方案与额度边界见
[`docs/57-free-cloudflare-migration-2026-12-03.md`](../../docs/57-free-cloudflare-migration-2026-12-03.md)。

## 目录结构

```
deploy/cf/
├── wrangler.toml          # Pages 配置草案（静态目录 _site，functions 自动识别）
├── _site/                 # 组装后的发布目录（脚本生成，不手工编辑）
│   ├── index.html + assets/…   # H5 构建产物
│   ├── _redirects              # SPA history 回退
│   └── data/                   # 目录分片（meta/index/products/<code>.json）
└── functions/
    ├── _lib/              # 目录查询 / 搜索归一 / 响应工具
    └── api/v1/            # 只读 API：meta、healthz、mall/products、categories、specs、home、comments
```

## 已开放的只读接口（阶段 1）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/meta` | 降级快照：demoMode=true，第三方全 off |
| GET | `/api/v1/healthz` | 存活探针 |
| GET | `/api/v1/mall/products` | 商品列表（过滤/排序/分页） |
| GET | `/api/v1/mall/products/summary` | 列表总数摘要 |
| GET | `/api/v1/mall/products/:id` | 商品详情 |
| GET | `/api/v1/mall/categories` | 一级分类 / 树节点下钻 |
| GET | `/api/v1/mall/specs?c3=` | 分类筛选候选 |
| GET | `/api/v1/home/ggs` | 广告位（空数组） |
| GET | `/api/v1/home/rcs?limit=` | 推荐分类 |
| GET | `/api/v1/mall/comments` | 评论（空列表） |

未开放（阶段 2 评估）：注册/登录、购物车、下单、收藏、写评论、地址、后台、支付/短信/地图/推送/AI/OAuth。

## 本地组装与预览

```bash
# 1. 生成 H5 产物（同源只读 API，API 基址 /api/v1）
MIXMAPP_API_BASE=/api/v1 pnpm build:h5

# 2. 预编译目录分片 → deploy/cf/_site/data/
node scripts/cf/prepare-catalog.mjs

# 3. 组装 _site（复制 H5 产物 + _redirects + 注入基址）
node scripts/cf/build-pages.mjs

# 4. 本地预览（需 npx wrangler；无需上线凭据即可起开发服务）
npx wrangler pages dev deploy/cf/_site --compatibility-date=2026-12-03
```

## 发布到 Cloudflare（需账号凭据）

前置环境变量：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`CF_PAGES_PROJECT`（默认 `mixmapp`）。

```bash
npx wrangler pages deploy deploy/cf/_site --project-name="$CF_PAGES_PROJECT"
```

商品图片上传 R2（草案脚本，凭据齐全后跑）：

```bash
CF_API_TOKEN=… CF_ACCOUNT_ID=… CF_R2_BUCKET=… DRY_RUN=0 node scripts/cf/upload-r2.mjs
```

## 数据口径与约束

- 目录数据来自 `release/prod-catalog/catalog.json` 快照；稳定 id、询价/价格来源、分类/规格聚合、
  搜索归一与后端 `services/api/src/modules/catalog-source.ts`、`lib/search.ts` 对齐，改动需三处同步。
- 快照库存恒为 0、`inStock=false`（需登录源站才可见），前端据此禁用加购/下单。
- 不伪造第三方联调；缺凭据的渠道在 `/meta` 保持 `off`，前端隐藏入口。
- 旧 CVM 生产运行时数据（用户/订单/收藏/评论等）未取回，新库从零开始。
