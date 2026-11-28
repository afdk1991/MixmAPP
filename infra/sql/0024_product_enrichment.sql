-- 0024 商品详情富化（enrichment）：products 增补 enrichment jsonb 列。
--
-- 用途：存放本地模板按商品自有 specs / 字段派生的结构化详情富化结果
-- （概述、类目用途、标准/处理说明、包装计价口径、溯源快照）。口径见
-- .tmp/enrichment-spec.md 第 3 节；契约类型 ProductEnrichment 以
-- packages/contracts/src/index.ts 为事实源。
--
-- 口径：
-- 1. 列可空，旧数据 enrichment 为 null，对既有列表 / 详情 / 下单链路零影响。
-- 2. 导入链路（upsert）不写该列；富化由独立脚本按 source_key 定位更新，
--    只覆盖 enrichment 本身，不触碰 title / description / specs / 价格 / 图片 / 库存。
-- 3. 本文件语句自带 if not exists，迁移器重复执行 / 列已存在时不报错、无副作用。

alter table products add column if not exists enrichment jsonb;
