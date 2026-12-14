-- 앱 서랍 v1.00 | Supabase SQL Editor에서 전체 실행
-- Authentication > Users에서 확인한 관리자 이메일로 아래 한 곳을 수정하세요.
begin;
create table if not exists public.drawer_admin_v1 (
 id boolean primary key default true check (id),
 uid uuid not null references auth.users(id) on delete cascade
);
alter table public.drawer_admin_v1 enable row level security;
revoke all on public.drawer_admin_v1 from public, anon, authenticated;
grant select on public.drawer_admin_v1 to authenticated;
drop policy if exists own_admin on public.drawer_admin_v1;
create policy own_admin on public.drawer_admin_v1 for select to authenticated using (uid=(select auth.uid()));
do $$
declare
 admin_email text := 'YOUR_EMAIL@example.com';
 admin_uid uuid;
begin
 select id into admin_uid from auth.users where lower(email)=lower(trim(admin_email)) and deleted_at is null and email_confirmed_at is not null;
 if admin_uid is null then raise exception '인증된 관리자 이메일을 확인하세요.'; end if;
 insert into public.drawer_admin_v1(id,uid) values(true,admin_uid) on conflict(id) do update set uid=excluded.uid;
end $$;
-- 칸 번호 0~99를 포함한 배치를 한 번에 저장해 위치 교환 시 충돌을 방지합니다.
create table if not exists public.app_drawer_v1 (
 id integer primary key check(id=1),
 revision integer not null default 0,
 layout jsonb not null check(jsonb_typeof(layout->'apps')='array' and jsonb_array_length(layout->'apps')<=100)
);
insert into public.app_drawer_v1(id,layout) values(1,'{"apps":[{"slot":0,"name":"회식·여행 경비 정산","icon":"₩","path":"expense-settlement"}],"hidden":[]}') on conflict(id) do nothing;
alter table public.app_drawer_v1 enable row level security;
revoke all on public.app_drawer_v1 from public,anon,authenticated;
grant select on public.app_drawer_v1 to anon,authenticated;
grant update(layout,revision) on public.app_drawer_v1 to authenticated;
drop policy if exists drawer_read on public.app_drawer_v1;
create policy drawer_read on public.app_drawer_v1 for select to anon,authenticated using(true);
drop policy if exists drawer_write on public.app_drawer_v1;
create policy drawer_write on public.app_drawer_v1 for update to authenticated
 using(exists(select 1 from public.drawer_admin_v1 where uid=(select auth.uid())))
 with check(exists(select 1 from public.drawer_admin_v1 where uid=(select auth.uid())));
notify pgrst,'reload schema';
commit;
