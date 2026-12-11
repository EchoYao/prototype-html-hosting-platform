alter table project_updates
  add column if not exists archive_path text,
  add column if not exists archive_name text,
  add column if not exists archive_content_type text,
  add column if not exists archive_size bigint not null default 0;

alter table project_updates
  drop constraint if exists project_updates_archive_size_non_negative;

alter table project_updates
  add constraint project_updates_archive_size_non_negative check (archive_size >= 0);
