-- 0026 本地演示商品标记（is_demo）
--
-- 用途：把 0002_mall.sql 内置的演示种子商品与真实导入目录分开。
-- 公开商城列表、总数、分类计数和详情读路径排除 is_demo=true 的行；
-- 历史订单 / 购物车快照仍按商品 id 回显，不做物理删除。
--
-- 口径约定：
-- 1. 新列可空/默认 false，旧库与导入商品零影响；
-- 2. 只标记固定种子 id 段 mix-p-1001..1020，不改真实导入商品；
-- 3. 语句可重复执行，不覆盖后续运营人工调整；
-- 4. 公开读过滤在服务端完成，前端不依赖演示分类码做兜底。

alter table products add column if not exists is_demo boolean not null default false;

comment on column products.is_demo is '本地演示种子商品：true 时不进入公开商城列表、总数、分类计数与详情';

update products
   set is_demo = true
 where id in (
   'mix-p-1001', 'mix-p-1002', 'mix-p-1003', 'mix-p-1004',
   'mix-p-1005', 'mix-p-1006', 'mix-p-1007', 'mix-p-1008',
   'mix-p-1009', 'mix-p-1010', 'mix-p-1011', 'mix-p-1012',
   'mix-p-1013', 'mix-p-1014', 'mix-p-1015', 'mix-p-1016',
   'mix-p-1017', 'mix-p-1018', 'mix-p-1019', 'mix-p-1020'
 )
   and coalesce(source_key, '') = '';

create index if not exists products_is_demo_idx on products (is_demo) where is_demo = true;
