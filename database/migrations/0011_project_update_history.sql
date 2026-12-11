create table if not exists project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  source_name text not null,
  source_kind text not null check (source_kind in ('html', 'zip', 'rar', 'folder')),
  file_size bigint not null check (file_size >= 0),
  actor_id uuid references users(id) on delete set null,
  actor_name text not null,
  kind text not null default 'update' check (kind in ('initial', 'update')),
  created_at timestamptz not null default now()
);

create index if not exists project_updates_project_created_idx
  on project_updates (project_id, created_at desc);

-- Give existing projects one truthful baseline record. Updates made before this
-- migration cannot be reconstructed, so history starts from the published version.
insert into project_updates
  (project_id, source_name, source_kind, file_size, actor_id, actor_name, kind, created_at)
select p.id,
       p.source_name,
       p.source_kind,
       p.file_size,
       p.owner_id,
       coalesce(u.name, '未知用户'),
       'initial',
       p.created_at
  from projects p
  left join users u on u.id = p.owner_id
 where not exists (
   select 1 from project_updates pu where pu.project_id = p.id
 );
