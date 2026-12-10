-- 原型删除改为软删除：先进入回收站，可单独恢复或清空回收站后彻底删除。
alter table projects add column if not exists deleted_at timestamptz;

create index if not exists projects_owner_deleted_idx
  on projects (owner_id, deleted_at desc)
  where deleted_at is not null;
