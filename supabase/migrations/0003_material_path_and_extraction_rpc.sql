-- ============================================================
-- StudyLab · M7-B 证据可见性与引用闭环
-- 前置：已执行 schema.sql 与 0002_files_materials.sql
-- 在 Supabase SQL Editor 中整段执行；重复执行会覆盖函数与策略。
-- ============================================================

-- ---------- 1. 路径判定：先校验 uuid 格式，再判成员 ----------
-- 不匹配直接返回 false，避免非法路径触发 ::uuid 的 22P02 异常。

create or replace function public.is_material_path_member(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_project text := split_part(coalesce(p_name, ''), '/', 1);
begin
  if v_project !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.is_project_member(v_project::uuid);
end;
$$;

-- ---------- 2. 重建 storage.objects 两条策略 ----------

drop policy if exists "materials read by project members" on storage.objects;
create policy "materials read by project members"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'materials' and public.is_material_path_member(name));

drop policy if exists "materials insert by project members" on storage.objects;
create policy "materials insert by project members"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'materials' and public.is_material_path_member(name));

-- ---------- 3. 成员可用的解析结果写回 ----------
-- security definer 会绕过 RLS，因此函数内的成员校验是唯一闸门。
-- files 表的 UPDATE RLS 保持不变（仍仅上传者），成员写回只走这里。

create or replace function public.update_file_extraction(
  p_file_id uuid,
  p_status text,
  p_excerpt text,
  p_page_count integer,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if p_status is null or p_status not in ('ready', 'failed') then
    raise exception 'INVALID_STATUS';
  end if;
  if p_page_count is not null and p_page_count < 0 then
    raise exception 'INVALID_PAGE_COUNT';
  end if;

  select project_id into v_project from public.files where id = p_file_id;
  if v_project is null then
    raise exception 'FILE_NOT_FOUND';
  end if;
  if not public.is_project_member(v_project) then
    raise exception 'NOT_PROJECT_MEMBER';
  end if;

  update public.files
     set status       = p_status,
         text_excerpt = left(coalesce(p_excerpt, ''), 20000),
         page_count   = p_page_count,
         error        = left(coalesce(p_error, ''), 500)
   where id = p_file_id;
end;
$$;

grant execute on function public.update_file_extraction(uuid, text, text, integer, text)
  to authenticated;