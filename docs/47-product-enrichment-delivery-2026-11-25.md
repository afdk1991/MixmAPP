# 47 · 商品详情富化（0024）交付报告（2026-11-25）

- 规格冻结稿：`.tmp/enrichment-spec.md`；核验清单：`.tmp/verification-checklist.md`
- 迁移文件：`infra/sql/0024_product_enrichment.sql`（`alter table products add column if not exists enrichment jsonb`，可重复执行）
- 富化引擎：`tools/product-enrichment/`（`templates.mjs` 纯 ESM 模板、`enrich.mjs` 分批扫描写库 CLI、`templates.test.mjs` 引擎单测）
- 后端贯通：`packages/contracts/src/index.ts`（`ProductEnrichment` / `ProductDto.enrichment`）、`services/api/src/db/*`、`services/api/src/modules/mall.ts`、`services/api/test/enrichment.test.ts`
- 前端呈现：`apps/app/src/api/mall.ts`、`apps/app/src/pages/mall/detail.vue`（「商品详情」tab：概述 → 用途 → 结构化规格表 → 标准/处理说明 → 包装计价口径 → 溯源块）
- 记录日期：2026-11-25；本轮为 D 单元核验交付：本地 H5 预览 + 接口抽样核验 + 390px 截图 + 交付文档 + 终检；**未改 src 逻辑，未提交 git，未访问 hznzcn.com，未改生产 `apps/mobile/api-base.json`**。

## 1. 背景与口径

### 1.1 本轮目标

把商城商品的「详细介绍」补到可上线水准：结构化概述、按类目中性说明、包装计价口径、溯源快照。富化结果落在新增的 `products.enrichment` jsonb 列，由本地模板按商品自有 specs 派生，可空；旧商品 / 未富化商品该列为 `null`，接口不下发该字段，零影响既有链路。

### 1.2 数据基线（本地 PG 17，库 `mixmapp`）

- products 表共 15,043 行：15,037 条源站商品（sourceUrl 主机均为 `eg.egluosi.com`），6 条演示品（`mix-p-1001…1006`，source_key/source_url 为 null）。
- 六个一级类目：EG螺丝类（eg-screw）、成品刀刃具类（cutting-tool）、EGM螺丝类（egm-screw）、手工具类（hand-tool）、膨胀类（expansion）、汽车螺丝类（auto-screw）。
- 3,810 条无图商品走前端占位兜底；本轮**不** AI 生成图、不乱配图；317 条 `price_source='inquiry'` 标询价。
- 价格口径不变：`priceFen = round(元/千支 ÷ 10)`，原始面价留在 specs；本轮富化不改任何价格、库存、图片、标题、描述字段。

### 1.3 文案与合规口径

- **不编造**：等级 / 材质 / 标准 / 规格 / 包装 / 价格只取自该商品自有 specs 与行字段；源站缺失的省略对应短语，不写「未知 / null / 无」，不按类目模板补数字、牌号或参数。
- **中性常识**：类目用途说明只写中性标准常识，不出现他站品牌话术，不复制竞品详情页段落，不使用「最佳 / 顶级 / 畅销」等宣传词。
- **底稿声明**：每条详情末尾保留恒定声明「内部选品底稿，非对外报价；规格与价格以实物及对接确认为准。」，并随溯源块展示来源站点、来源链接、抓取日期。

## 2. 字段映射（ProductEnrichment ← 来源 specs / 行字段）

契约类型以 `packages/contracts/src/index.ts` 为事实源；下表列出各字段取值与派生规则。

| ProductEnrichment 字段 | 来源 specs / 行字段 | 派生规则 |
| --- | --- | --- |
| `templateVersion` | 模板常量 `TEMPLATE_VERSION = 'v1'` | 恒定 `'v1'`；模板升级后据此判断是否需要重跑。 |
| `overview` | 行字段 `title`；specs `规格`、`材质`、`等级`、`牙别`、`表面处理`、`标准` | 以品名起头；规格未出现在标题中时附「，规格 {规格}」；依次补入材质 / 等级 / 牙别 / 表面处理 / 标准短语。任一字段缺失即省略该段，不补造参数。 |
| `useCase` | 行字段 `category` → 类目定稿表 | 按六类目中性常识整段套用；无把握或类目未知时不出行（未知类目整体跳过）。 |
| `standardNote` | specs `材质`、`等级`、`牙别`、`表面处理`、`标准` | 只对命中字段逐条出说明；词典命中走定稿释义，未收录值回显原值并加中性框架；标准值为「无」在清洗阶段剔除，不出行。 |
| `packagingNote` | specs `包装` 或行字段 `packagingDesc`；`priceSource`、`priceFen` | 优先拼「包装换算：{原文}。」；计价口径：询价品（`priceSource==='inquiry'` 或 `priceFen<=0`）出「该商品为询价品，价格需联系报价确认，页面所列面价仅供参考。」，否则出「标价按源站千支面价折算，实际成交价格、起订量与交期以对接确认为准。」；末尾恒定追加底稿声明。 |
| `provenance.site` | 行字段 `sourceUrl` | 解析 URL 主机名（小写）；解析失败为空串。 |
| `provenance.sourceUrl` | 行字段 `sourceUrl` | 原样保留来源详情页完整 URL。 |
| `provenance.capturedAt` | 行字段 `priceCapturedAt` | 价格 / 数据抓取时刻 ISO；缺失为 `null`。 |
| `provenance.disclaimer` | 恒定常量 `DISCLAIMER` | 「内部选品底稿，非对外报价；规格与价格以实物及对接确认为准。」 |
| `enrichedAt` | 跑批传入的 `nowIso` | 本次富化时刻 ISO；不设独立数据库列，时刻存在 jsonb 内。 |

存储层口径：`mapProduct` 读取 `row['enrichment']`（null → null）；select 用 `select *`，未改列清单；upsert 的 insert/update 列清单不加 enrichment（导入链路不写该列）；`toProductDto` 非空时透传 `enrichment`；`stripUpstreamFields` 只删 sourceUrl / priceSource / priceCapturedAt，**不删** enrichment（溯源快照按设计随详情下发）。

## 3. 六类目模板规则与 useCase 定稿（v1）

`useCase` 定稿文案冻结于 `tools/product-enrichment/templates.mjs` 的 `USE_CASES`，抽样页面与接口回显与下表一致。

| 类目 code | 中文名 | useCase 定稿 | 模板规则要点 |
| --- | --- | --- | --- |
| `eg-screw` | EG螺丝类 | 螺纹连接件，常用于机械设备、仪器仪表、家具与钢结构等场合的装配紧固；具体适配规格以实物为准。 | 材质 / 等级 / 牙别 / 表面处理 / 标准按命中字段入概述与说明段；等级 12.9 等数值型走性能等级框架释义。 |
| `cutting-tool` | 成品刀刃具类 | 金属切削加工刀具，用于钻孔、铣削、车削或可转位刀片更换等工序；适用工件材料与切削参数以实物刃口规格为准。 | 该类目 specs 基本无材质 / 等级 / 标准 / 牙别，`standardNote` 多数为空（不出说明块）；概述仅由品名与命中规格拼成。 |
| `egm-screw` | EGM螺丝类 | 高强度螺纹连接件，用于需要较高紧固强度的机械与装备装配；具体适配规格以实物为准。 | 同螺丝类规则；高强度等级（含 14.9 等）走数值型性能等级框架，未收录牌号走中性回显。 |
| `hand-tool` | 手工具类 | 手动装配与维修工具，用于紧固件的拧动、拆装与调校；具体规格以实物为准。 | S2 走工具钢牌号释义；CR-V 等未收录等级回显原值加中性框架；表面处理按命中字段出说明。 |
| `expansion` | 膨胀类 | 锚固固件，用于混凝土、砖墙、砌块等基材上的构件固定；钻孔直径与埋深以实物规格为准。 | 材质 / 表面处理（镀锌、达克罗等）按命中字段入段；未收录处理方式回显原值加中性框架。 |
| `auto-screw` | 汽车螺丝类 | 汽车专用紧固件，用于轮毂及底盘相关部位装固；具体车型与螺纹适配以实物规格为准。 | 材质 / 等级 / 牙别按命中字段入段；车型与螺纹适配不在模板内补造，以实物规格为准。 |

说明词典（中性；未收录走中性框架）：

- **等级**：数值型（如 12.9）→「整数部分约对应抗拉强度（×100 MPa），小数点后部分对应屈强比×10」；S2 → 工具钢牌号标识，常用于手动工具；其余回显原值。
- **表面处理**：发黑 → 氧化膜防锈与装饰；镀锌 → 提高耐锈蚀能力；发红 → 着色工艺，效果以实物为准；其余回显原值。
- **牙别**：全牙 → 螺纹布满螺杆全长；半牙 → 部分带螺纹，光杆段用于定位或配合；其余回显原值。
- **标准**：值非「无」→「{值} 为产品标注的执行标准号，具体标准内容以标准文本为准。」

## 4. 跳过规则与幂等口径

### 4.1 跳过规则（`buildEnrichment` 返回 `{ enrichment: null, reason }`）

| 跳过原因 | 判定条件 | 处理 |
| --- | --- | --- |
| `demo` | `source_key` 为空（6 条演示品） | 不富化，enrichment 保持 null。 |
| `hzn` | sourceUrl 主机命中 `hznzcn.com` 任意子域（www. / m. / 图床等），或 source_key 前缀 `hzn:` | 不改任何字段；本轮库存 hzn 商品保留不动。 |
| `manual` | `importBatch === 'manual'` | 跳过，不覆盖人工后来改过的字段。 |
| `unknown-category` | `category` 不在六个已知类目、且无兜底模板可安全生成 | 跳过并计入 unknownCategory。 |

### 4.2 幂等口径

- 按 `source_key` 定位，`update products set enrichment = $2 where source_key = $1`，**只写** enrichment 列；重复跑批覆盖同一行，不产生重复行，不触碰 title / description / specs / price / images / stock。
- 重跑不改变条数；二次跑批条数不变、无新增行；6 条演示品 enrichment 保持 null；占位词（未知 / null / 无）泄漏 0 行。
- 模板版本号 `templateVersion` 随结果落库；后续模板升级后可据此筛选需要重跑的商品。

## 5. 复跑命令

仓库根：`F:\合并项目\MixmAPP`（Windows / PowerShell；Bash 禁用）。

### 5.1 富化跑批

```powershell
# 预演：只统计、出报告，不写库
node tools/product-enrichment/enrich.mjs --dry-run

# 全量写库（按 source_key 幂等覆盖 enrichment 列）
node tools/product-enrichment/enrich.mjs
```

- 连接串：优先 `DATABASE_URL`，回落 `DATABASE_URL_LOCAL`，默认 `postgres://postgres:postgres@127.0.0.1:5432/mixmapp`。
- 报告落点：`tools/product-enrichment/out/enrich-report.json`；分批 500 行扫描；失败行记入 `failed` 并以退出码 1 收尾。

### 5.2 本地后端 / H5 预览

```powershell
# 本地后端（8094）
$env:PORT='8094'; $env:DATABASE_URL='postgres://postgres:postgres@127.0.0.1:5432/mixmapp'
$env:ADMIN_TOKEN='import-token'; $env:STORAGE_DIR='F:\合并项目\MixmAPP\storage'
node services/api/dist/index.js

# 构建 H5（同域相对路径 /api/v1；不写生产 api-base.json）
$env:MIXMAPP_API_BASE='/api/v1'; pnpm build:h5

# 静态托管 + /api 反代（4173 → 8094）
$env:API_ORIGIN='http://127.0.0.1:8094'; node scripts/serve-h5.mjs
```

详情页路由（history 模式）：`http://127.0.0.1:4173/pages/mall/detail?id=<productId>`。

### 5.3 终检

```powershell
pnpm -r --no-bail typecheck
pnpm -r --no-bail test
node scripts/repo-lint.mjs
```

## 6. 抽样证据表（六类目 16 条）

抽样口径：六类目各 ≥2 条，每类含询价品；无图优先取 `images=0`；`egm-screw` / `hand-tool` 库内无无图商品，回退正常品并在备注注明。截图视口 390×844（H5），「商品详情」tab 激活；接口核验走 `GET http://127.0.0.1:8094/api/v1/mall/products/<id>`。

字段齐 = `overview` / `useCase` / `packagingNote` / `provenance`（site + sourceUrl + disclaimer）四要素均非空；`standardNote` 按类目稀疏口径允许为空。

| # | id | 类目 | 角色 | 截图文件 | 接口 / 页面核验结果 |
| --- | --- | --- | --- | --- | --- |
| 1 | 114800741717114880 | eg-screw | inquiry | `enrichment-eg-screw-inquiry.png` | 字段齐；图 6；priceFen=0 询价态，页面「询价 · 联系报价」，无加购步长 / 无假购买入口；standardNote 有；溯源块齐。 |
| 2 | 114800750005059584 | eg-screw | noimg（兼询价） | `enrichment-eg-screw-noimg.png` | 字段齐；图 0；询价态；standardNote 有；占位兜底，无破图；溯源块齐。 |
| 3 | 114800736704921600 | eg-screw | normal | `enrichment-eg-screw-normal.png` | 字段齐；图 6；priceFen=9 匿名计价；standardNote 有（材质 / 等级 / 牙别 / 发黑 / DIN912）；溯源块齐。 |
| 4 | 114800771635085313 | cutting-tool | inquiry | `enrichment-cutting-tool-inquiry.png` | 字段齐；图 5；询价态，无加购步长；无 standardNote（刃具类稀疏口径）；溯源块齐。 |
| 5 | 114800774583681024 | cutting-tool | noimg | `enrichment-cutting-tool-noimg.png` | 字段齐；图 0；priceFen=24000 匿名计价；无 standardNote；占位兜底无破图；溯源块齐。 |
| 6 | 114800771144351744 | cutting-tool | normal | `enrichment-cutting-tool-normal.png` | 字段齐；图 5；匿名计价；无 standardNote；溯源块齐。 |
| 7 | 114800763439415296 | egm-screw | inquiry | `enrichment-egm-screw-inquiry.png` | 字段齐；图 6；询价态；standardNote 有（材质 / 半牙）；溯源块齐。 |
| 8 | 114800760352407552 | egm-screw | normal | `enrichment-egm-screw-normal.png` | 字段齐；图 6；priceFen=42 匿名计价；standardNote 有（含 14.9 等级框架 / 发黑 / DIN912）；溯源块齐。 |
| 9 | 114800769735065600 | hand-tool | inquiry | `enrichment-hand-tool-inquiry.png` | 字段齐；图 6；询价态；standardNote 有；溯源块齐。 |
| 10 | 114800768636157952 | hand-tool | normal | `enrichment-hand-tool-normal.png` | 字段齐；图 6；priceFen=20 匿名计价；standardNote 有；溯源块齐。 |
| 11 | 114800770129330176 | expansion | inquiry | `enrichment-expansion-inquiry.png` | 字段齐；图 6；询价态；standardNote 有（材质 / 镀锌）；溯源块齐。 |
| 12 | 114800770238382080 | expansion | noimg（兼询价） | `enrichment-expansion-noimg.png` | 字段齐；图 0；询价态；standardNote 有（35K / 达克罗）；占位兜底无破图；溯源块齐。 |
| 13 | 114800770037055488 | expansion | normal | `enrichment-expansion-normal.png` | 字段齐；图 6；priceFen=19 匿名计价；standardNote 有；溯源块齐。 |
| 14 | 114800767960875008 | auto-screw | inquiry | `enrichment-auto-screw-inquiry.png` | 字段齐；图 5；询价态；standardNote 有（材质 / 12.9 等级）；溯源块齐。 |
| 15 | 114800768036372482 | auto-screw | noimg（兼询价） | `enrichment-auto-screw-noimg.png` | 字段齐；图 0；询价态；standardNote 有（材质 / 12.9 等级 / 半牙）；占位兜底无破图；溯源块齐。 |
| 16 | 114800767881183232 | auto-screw | normal | `enrichment-auto-screw-normal.png` | 字段齐；图 5；priceFen=1500 匿名计价；standardNote 有；溯源块齐。 |

页面侧复核（截图信号采集）：

- 询价品 8 条：页面均显示「询价 · 联系报价」，购买方式区无数量步长（stepper），底部操作为「询价 / 联系报价」，未出现假购买 / 加购入口。
- 匿名计价品 8 条：需求包装数步长正常显示，计价口径为千支面价折算说明。
- 无图 4 条（#2 / #5 / #12 / #15）：封面走占位块，无 `naturalWidth=0` 的破图元素；其余有图商品图片全部加载成功。
- cutting-tool 3 条：仅出「包装与计价口径」块，无「标准与处理说明」块，与该类目 specs 稀疏分布一致。

截图目录：`docs/screenshots/`，文件名 `enrichment-<category>-<role>.png`（role：`inquiry` / `noimg` / `normal`）。

## 7. 全量报告摘要

来源：`tools/product-enrichment/out/enrich-report.json`（`ranAt: 2026-11-25T10:05:18.176Z`，driver `pg-direct`，`dryRun: false`）。

### 7.1 总览

| 指标 | 数值 |
| --- | --- |
| total（扫描总行数） | 15,043 |
| covered（已富化） | 15,037 |
| skipped · hzn | 0 |
| skipped · demo | 6 |
| skipped · manual | 0 |
| skipped · unknownCategory | 0 |
| failed（失败行） | 0 |

### 7.2 字段填充率（按 covered=15,037 统计）

| 字段 | 命中条数 | 填充率 |
| --- | --- | --- |
| overview | 15,037 | 1.0000 |
| useCase | 15,037 | 1.0000 |
| standardNote | 9,091 | 0.6046 |
| packagingNote | 15,037 | 1.0000 |

### 7.3 分类覆盖

| code | 中文名 | total | covered | skipped |
| --- | --- | --- | --- | --- |
| eg-screw | EG螺丝类 | 6,160 | 6,160 | 0 |
| cutting-tool | 成品刀刃具类 | 5,947 | 5,947 | 0 |
| egm-screw | EGM螺丝类 | 2,251 | 2,251 | 0 |
| hand-tool | 手工具类 | 253 | 253 | 0 |
| expansion | 膨胀类 | 249 | 249 | 0 |
| auto-screw | 汽车螺丝类 | 177 | 177 | 0 |
| featured | featured（演示品） | 2 | 0 | 2 |
| life | life（演示品） | 2 | 0 | 2 |
| wear | wear（演示品） | 1 | 0 | 1 |
| digital | digital（演示品） | 1 | 0 | 1 |

幂等复核：二次跑批条数不变、无新增行；6 条演示品 enrichment 保持 null；占位词泄漏 0 行。

## 8. 未覆盖项与已知限制

1. **材质 / 牌号词典未展开**：未收录的材质牌号（如 35K、40CrMoV、60Si2CrVAT 等）目前只回显原值并加中性框架「{值} 为产品标注的材质，具体以实物为准」，未做牌号常识展开；后续可按类目扩充词典。
2. **cutting-tool 的 standardNote 覆盖率低**：刃具类 specs 基本不含材质 / 等级 / 标准 / 牙别，全量 standardNote 填充率 0.6046 主要由螺丝 / 工具 / 膨胀类贡献；刃具类目不出标准说明块属预期口径，非缺陷。
3. **egm-screw / hand-tool 无无图商品**：库内这两类 images 均 >0，无图兜底分支仅在 eg-screw、cutting-tool、expansion、auto-screw 四类抽样验证；两类的无图渲染路径沿用既有占位组件，未单独截图例证。
4. **hzn 路径仅单测覆盖**：本地库 hzn 商品 0 条（skipped hzn=0），hzn 主机 / `hzn:` 前缀跳过规则由引擎单测与 api 测试覆盖，未走真实 hzn 行；已入库 hzn 商品本轮未做任何字段改动。
5. **缺失参数不补造**：源站缺等级 / 材质 / 标准 / 规格 / 包装时，模板省略对应短语，不按类目常识补数字或牌号；详情中相关信息以实物及对接确认为准。
6. **演示品不富化**：6 条 `mix-p-1001…1006` 演示品 enrichment 保持 null，接口不下发该字段。
7. **本地预览媒体基址**：截图预览时在浏览器侧注入 `window.__MIXMAPP_MEDIA_BASE__` 指向本地后端 8094 以直出商品图；未修改生产 `apps/mobile/api-base.json`，生产媒体基址仍由构建配置注入。
8. **登录门禁口径不变**：折后千支价、库存、库存状态对未登录用户仍按「登录可见」占位；enrichment 溯源快照在匿名视角照常下发，不被登录门禁屏蔽（api 测试已覆盖）。
