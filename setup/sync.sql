create table if not exists public.day_mart_records (
  owner text primary key,
  revision integer not null default 1 check (revision > 0),
  records jsonb not null
);
alter table public.day_mart_records enable row level security;
revoke all on public.day_mart_records from anon, authenticated;
grant select, insert, update on public.day_mart_records to service_role;
