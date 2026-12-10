-- 用户与部门改为多对多：一个用户可以同时属于多个部门，并保留一个主部门用于展示和默认归属。
create table if not exists user_departments (
  user_id uuid not null references users(id) on delete cascade,
  department_id uuid not null references departments(id) on delete restrict,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, department_id)
);

create unique index if not exists user_departments_primary_unique
  on user_departments (user_id)
  where is_primary;

create index if not exists user_departments_department_idx
  on user_departments (department_id);

insert into user_departments (user_id, department_id, is_primary)
select id, department_id, true
  from users
on conflict (user_id, department_id) do update set is_primary = excluded.is_primary;

alter table users drop column if exists department_id;
