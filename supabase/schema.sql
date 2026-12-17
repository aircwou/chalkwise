-- Historical baseline. For a new project apply v11.sql immediately afterwards.
begin;
do $$ begin
 if to_regclass('cw.accounts') is not null then
 raise exception 'v1.1 already installed. Never reinstate legacy grants.';
 end if;
end $$;
-- Chalkwise database schema for Supabase (PostgreSQL)
-- Run once in Supabase: SQL Editor -> New query -> paste everything -> Run.
-- Safe to re-run: every statement checks whether the object already exists.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- My Saved Materials
-- ---------------------------------------------------------------------------
create table if not exists public.materials (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_name text not null check (char_length(course_name) between 1 and 160),
  title       text not null check (char_length(title) between 1 and 200),
  tool        text not null check (tool in ('assignment', 'rubric', 'policy', 'prep')),
  inputs      jsonb not null default '{}'::jsonb,
  sections    jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint materials_size_limit check (pg_column_size(sections) + pg_column_size(inputs) < 600000)
);

create index if not exists materials_user_course_idx
  on public.materials (user_id, course_name, updated_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists materials_set_updated_at on public.materials;
create trigger materials_set_updated_at
  before update on public.materials
  for each row execute function public.set_updated_at();

alter table public.materials enable row level security;

-- Each professor can only see and change their own materials.
drop policy if exists "materials: read own"   on public.materials;
drop policy if exists "materials: add own"    on public.materials;
drop policy if exists "materials: change own" on public.materials;
drop policy if exists "materials: delete own" on public.materials;

create policy "materials: read own" on public.materials
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "materials: add own" on public.materials
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "materials: change own" on public.materials
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "materials: delete own" on public.materials
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.materials from anon;
grant select, insert, update, delete on public.materials to authenticated;

-- ---------------------------------------------------------------------------
-- Daily usage counter (protects the shared free AI keys)
-- Professors can read their own count; only record_generation() can raise it,
-- and nobody can lower it.
-- ---------------------------------------------------------------------------
create table if not exists public.generation_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default ((now() at time zone 'utc')::date),
  count   integer not null default 0 check (count >= 0),
  primary key (user_id, day)
);

alter table public.generation_usage enable row level security;

drop policy if exists "usage: read own" on public.generation_usage;
create policy "usage: read own" on public.generation_usage
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.generation_usage from anon, authenticated;
grant select on public.generation_usage to authenticated;

create or replace function public.record_generation()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_count integer;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.generation_usage (user_id, day, count)
  values (auth.uid(), (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day)
  do update set count = public.generation_usage.count + 1
  returning count into new_count;
  return new_count;
end;
$$;

revoke all on function public.record_generation() from public, anon;
grant execute on function public.record_generation() to authenticated;

-- Optional housekeeping: remove usage rows older than 90 days.
-- delete from public.generation_usage where day < (now() at time zone 'utc')::date - 90;

commit;
