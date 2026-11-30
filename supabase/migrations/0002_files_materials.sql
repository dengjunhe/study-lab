-- ============================================================
-- StudyLab · M7-A 资料入库与文本抽取
-- 前置：已整段执行 supabase/schema.sql（依赖 is_project_member）
-- 在 Supabase SQL Editor 中整段执行；重复执行会覆盖策略与桶配置。
-- ============================================================

-- ---------- files：文件元数据与解析结果 ----------
-- 文件挂 project（画布与会话挂 space）；一个项目下的成员共享资料库。

create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  uploader_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  mime text not null,
  size bigint not null check (size > 0 and size <= 20971520),
  storage_path text not null unique,
  text_excerpt text not null default '',
  page_count integer,
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  error text,
  created_at timestamptz not null default now(),
  -- 路径必须落在本项目目录下，避免把别的项目的对象登记到自己项目
  check (storage_path like project_id::text || '/%')
);

create index if not exists files_project_created_idx
  on public.files (project_id, created_at desc);

alter table public.files enable row level security;

drop policy if exists "files readable by project members" on public.files;
create policy "files readable by project members"
  on public.files for select
  to authenticated
  using (public.is_project_member(project_id));

drop policy if exists "files insert by project members" on public.files;
create policy "files insert by project members"
  on public.files for insert
  to authenticated
  with check (public.is_project_member(project_id) and uploader_id = auth.uid());

-- 解析结果只允许上传者本人回写；其他成员的重新解析走 M7-B 的 definer RPC。
drop policy if exists "files update by uploader" on public.files;
create policy "files update by uploader"
  on public.files for update
  to authenticated
  using (uploader_id = auth.uid() and public.is_project_member(project_id))
  with check (uploader_id = auth.uid() and public.is_project_member(project_id));

-- 不建 DELETE 策略：M7-A 不提供删除入口。

-- ---------- 私有桶 materials ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materials', 'materials', false, 20971520, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain'
])
on conflict (id) do update
  set public = false,
      file_size_limit = 20971520,
      allowed_mime_types = excluded.allowed_mime_types;

-- 路径首段即 project_id；只按项目成员判定，不依赖 storage 的 owner 列（版本差异大）。
drop policy if exists "materials read by project members" on storage.objects;
create policy "materials read by project members"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'materials'
    and public.is_project_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "materials insert by project members" on storage.objects;
create policy "materials insert by project members"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'materials'
    and public.is_project_member(((storage.foldername(name))[1])::uuid)
  );