-- =====================================================================
--  회식·여행 경비 정산 (온라인판) — Supabase 설정 SQL
--  Supabase 대시보드 → SQL Editor → New query 에 전체를 붙여넣고 [Run]
--  여러 번 실행해도 안전하도록 작성했습니다. (기존 다른 앱의 표는 건드리지 않음)
-- =====================================================================

-- 1) 프로젝트(모임) 표 --------------------------------------------------
create table if not exists public.expense_projects (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null default '',
  memo        text not null default '',
  data        jsonb not null default '{}'::jsonb,   -- {people, expenses, rounding}
  share_token text unique,                            -- null이면 공유 안 함
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint expense_projects_data_size check (octet_length(data::text) < 2000000),
  constraint expense_projects_token_len check (share_token is null or length(share_token) >= 16)
);
create index if not exists expense_projects_user_idx on public.expense_projects(user_id);

alter table public.expense_projects enable row level security;

drop policy if exists "expense_projects_select_own" on public.expense_projects;
drop policy if exists "expense_projects_insert_own" on public.expense_projects;
drop policy if exists "expense_projects_update_own" on public.expense_projects;
drop policy if exists "expense_projects_delete_own" on public.expense_projects;
create policy "expense_projects_select_own" on public.expense_projects
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "expense_projects_insert_own" on public.expense_projects
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "expense_projects_update_own" on public.expense_projects
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "expense_projects_delete_own" on public.expense_projects
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.expense_projects to authenticated;
revoke all on public.expense_projects from anon;

-- 2) 공유 링크로 읽기 전용 조회 (로그인 없이) --------------------------
create or replace function public.expense_get_shared(p_token text)
returns table (id uuid, name text, memo text, data jsonb, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.memo, p.data, p.updated_at
  from public.expense_projects p
  where p_token is not null and length(p_token) >= 16 and p.share_token = p_token
  limit 1;
$$;
revoke all on function public.expense_get_shared(text) from public;
grant execute on function public.expense_get_shared(text) to anon, authenticated;

-- 공유 중인 프로젝트에 들어 있는 영수증 파일인지 확인 (Storage 정책에서 사용)
create or replace function public.expense_receipt_is_shared(p_path text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.expense_projects p,
         jsonb_array_elements(coalesce(p.data->'expenses','[]'::jsonb)) e,
         jsonb_array_elements(coalesce(e->'receipts','[]'::jsonb)) r
    where p.share_token is not null and r->>'path' = p_path
  );
$$;
revoke all on function public.expense_receipt_is_shared(text) from public;
grant execute on function public.expense_receipt_is_shared(text) to anon, authenticated;

-- 3) 영수증 사진 저장소 (비공개 버킷) ------------------------------------
--    파일 경로: {사용자ID}/{프로젝트ID}/{파일ID}.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expense-receipts', 'expense-receipts', false, 10485760,
        array['image/jpeg','image/png','image/webp','image/heic','image/heif','image/gif'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "expense_receipts_select_own"    on storage.objects;
drop policy if exists "expense_receipts_insert_own"    on storage.objects;
drop policy if exists "expense_receipts_update_own"    on storage.objects;
drop policy if exists "expense_receipts_delete_own"    on storage.objects;
drop policy if exists "expense_receipts_select_shared" on storage.objects;

-- 본인 폴더만 올리기·보기·지우기
create policy "expense_receipts_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'expense-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "expense_receipts_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'expense-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "expense_receipts_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'expense-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "expense_receipts_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'expense-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 공유 링크로 보는 사람: 공유 중인 프로젝트에 붙은 사진만 보기 가능
create policy "expense_receipts_select_shared" on storage.objects for select to anon, authenticated
  using (bucket_id = 'expense-receipts' and public.expense_receipt_is_shared(name));
