-- 0025 商品评论（product_comments）
--
-- 用途：B2B 商城商品详情页的用户评论。MVP 只支持挂载到商品（target_type='product'），
-- 公开读只返回 status='approved'，按 created_at desc 分页；写入需登录，
-- 服务端存储前剥离 HTML 标签，表里只存纯文本，不存标记。
--
-- 口径约定：
-- 1. MVP 写入即 approved；status 同时保留 pending，供后续后台审核链路使用；
-- 2. target_id 不建外键：评论可能挂到尚未入库的目录源商品上，仅做长度约束；
-- 3. author_id 引用 users(id)，账号注销时置空（on delete set null），评论行保留、昵称留快照；
-- 4. 本迁移只新增一张表与索引，不改任何既有表；全部 create ... if not exists，重复执行无副作用；
-- 5. 不建种子数据：评论由用户发表时按需写入。

create table if not exists product_comments (
  id          text primary key,
  target_type text not null,
  target_id   text not null,
  author_id   text references users (id) on delete set null,
  nickname    text not null default '',
  body        text not null,
  status      text not null default 'approved',
  created_at  timestamptz not null default now(),
  constraint product_comments_target_type_chk check (target_type = 'product'),
  constraint product_comments_status_chk check (status in ('pending', 'approved')),
  constraint product_comments_target_id_chk check (char_length(btrim(target_id)) between 1 and 64),
  constraint product_comments_body_chk check (char_length(btrim(body)) between 2 and 500)
);

comment on table product_comments is '商品评论：纯文本入库，公开读只出 approved，按创建时间倒序分页';
comment on column product_comments.id is '评论主键';
comment on column product_comments.target_type is '挂载目标类型；MVP 仅 product';
comment on column product_comments.target_id is '被评论对象 id（商品 sourceId / 主键），1–64 字符';
comment on column product_comments.author_id is '发表人；账号注销后置空，留行展示昵称快照';
comment on column product_comments.nickname is '展示昵称快照，最长 24 字符';
comment on column product_comments.body is '评论正文（纯文本，入库前已剥离 HTML 标签），2–500 字符';
comment on column product_comments.status is '审核状态：pending 待审核 / approved 已通过；MVP 写入即 approved';
comment on column product_comments.created_at is '发表时间，列表按此倒序';

-- 列表读法：按目标对象过滤 + 创建时间倒序分页
create index if not exists product_comments_target_idx
  on product_comments (target_type, target_id, created_at desc);
