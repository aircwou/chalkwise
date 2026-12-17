-- Apply after schema.sql, once historical draft storage has been reviewed.
begin;
create schema if not exists cw;
revoke all on schema cw from public,anon,authenticated;
set local search_path=cw,public;
create table if not exists accounts(
 id uuid primary key references auth.users(id) on delete restrict,
 email text, role text default 'professor' check(role in ('professor','admin')),
 active boolean default true, profile jsonb default '{}', deletion_requested timestamptz);
create table if not exists invitations(email text primary key,issued timestamptz default now());
create table if not exists settings(version bigint generated always as identity primary key, data jsonb not null);
insert into settings(data) select '{"paused":true}' where not exists(select from settings);
create table if not exists credentials(provider text primary key, encrypted text, suffix text, enabled boolean);
create table if not exists audit(id bigserial primary key, actor uuid, at timestamptz default now(), action text,target text,outcome text);
create table if not exists courses(
 id uuid primary key default gen_random_uuid(), owner uuid not null references accounts,
 rev int default 1, data jsonb not null, archived boolean default false,unique(owner,id));
create table if not exists course_versions(owner uuid,course uuid,rev int,data jsonb,primary key(course,rev));
create table if not exists items(
 id uuid primary key default gen_random_uuid(),owner uuid not null references accounts,
 course uuid, rev int default 1, status text default 'draft', data jsonb not null,
 created timestamptz default now(), updated timestamptz default now(),
 unique(owner,id),foreign key(owner,course) references courses(owner,id));
create index if not exists recent on items(owner,updated desc);
create table if not exists revisions(owner uuid,item uuid,rev int,data jsonb,course uuid,at timestamptz default now(),
 primary key(item,rev),foreign key(owner,item) references items(owner,id));
create table if not exists links(owner uuid,item uuid,rev int,source uuid,source_rev int,
 primary key(item,rev),foreign key(owner,item) references items(owner,id),foreign key(owner,source) references items(owner,id));
create table if not exists reviews(id uuid primary key default gen_random_uuid(),owner uuid,item uuid,rev int,context jsonb,findings jsonb,decisions jsonb default '{}',at timestamptz default now(),foreign key(owner,item) references items(owner,id));
create table if not exists approvals(owner uuid,item uuid,rev int,review uuid references reviews,ack boolean,at timestamptz default now(),primary key(item,rev),foreign key(owner,item) references items(owner,id));
create table if not exists requests(id uuid primary key,owner uuid, cancelled boolean default false, at timestamptz default now());
create table if not exists attempts(id bigserial primary key,owner uuid,request uuid,provider text,model text,source text,cost numeric,at timestamptz default now(),result text default 'uncertain',ms int);
create index if not exists attempts_period on attempts(at,owner);
-- An exclusive boundary prevents a registration racing the initial backfill.
lock table auth.users in share row exclusive mode;
do $$ begin
 if not exists(select from pg_trigger where tgname='cw_registration' and tgrelid='auth.users'::regclass) then
 insert into cw.accounts(id,email,active) select id,email,coalesce(banned_until<=now(),true) from auth.users on conflict do nothing;
 end if;
end $$;
create or replace function cw.register() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
 update cw.accounts set email=new.email where id=new.id;
 return new;
 end if;
 delete from cw.invitations where email=lower(new.email);
 if not found and not coalesce((select data->'domains' ? lower(split_part(new.email,'@',2)) from cw.settings order by version desc limit 1),false)
 then raise exception 'Invitation required'; end if;
 insert into cw.accounts(id,email) values(new.id,new.email);
 return new;
end $$;
drop trigger if exists cw_registration on auth.users;
create trigger cw_registration after insert or update of email on auth.users for each row execute function cw.register();
revoke all on public.materials,public.generation_usage from public,anon,authenticated;
revoke execute on function public.record_generation() from public,anon,authenticated;
-- Originals remain unchanged. Never copy raw draft inputs or individual feedback into history.
insert into items(id,owner,data,created,updated)
select id,user_id,jsonb_build_object('title',title,'tool',tool,'legacy_course',course_name,
 'sections',coalesce((select jsonb_agg(s order by n) from jsonb_array_elements(sections) with ordinality a(s,n)
 where coalesce(s->>'id','') not in ('draft_feedback','student_draft')),'[]'::jsonb)),created_at,updated_at
from public.materials on conflict do nothing;
insert into revisions select owner,id,rev,data,course,updated from items on conflict do nothing;
-- API connects as a dedicated non-login group member. No client schema access.
do $$ begin
 if not exists(select from pg_roles where rolname='cw_backend') then create role cw_backend nologin; end if;
end $$;
grant usage on schema cw to cw_backend;
grant select,insert,update,delete on all tables in schema cw to cw_backend;
grant usage on all sequences in schema cw to cw_backend;
do $$ declare t text; begin
 foreach t in array array['items','courses','course_versions','revisions','approvals','links','reviews'] loop
 execute format('alter table cw.%I enable row level security',t);
 execute format('drop policy if exists own on cw.%I',t);
 execute format('create policy own on cw.%I to cw_backend using (owner=current_setting(''cw.viewer'',true)::uuid and exists(select from cw.accounts where id=owner and active and role=''professor''))',t);
 end loop;
end $$;
commit;
