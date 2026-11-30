-- ============================================================
-- StudyLab · Supabase schema
-- 在 Supabase SQL Editor 中整段执行；重复执行会覆盖函数与策略。
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- 基础表 ----------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '同学',
  school text,
  major text,
  skills text[] default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  category text not null default 'general',
  invite_code text not null unique default substr(md5(random()::text), 1, 8),
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  recruit_status text not null default 'open' check (recruit_status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 兼容重复执行：老库补 invite_code 列
alter table public.projects add column if not exists invite_code text;
update public.projects
  set invite_code = substr(md5(random()::text || id::text), 1, 8)
  where invite_code is null;
alter table public.projects alter column invite_code set not null;
create unique index if not exists projects_invite_code_idx on public.projects (invite_code);

create table if not exists public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null default '默认空间',
  created_at timestamptz not null default now()
);

create table if not exists public.canvases (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null unique references public.spaces (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 操作日志是画布的唯一真相；节点 / 连线状态由回放得到。
create table if not exists public.canvas_ops (
  seq bigint generated always as identity primary key,
  canvas_id uuid not null references public.canvases (id) on delete cascade,
  actor_id uuid not null references auth.users (id) on delete cascade,
  op_id uuid not null unique,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists canvas_ops_canvas_seq_idx on public.canvas_ops (canvas_id, seq);

-- ---------- 权限判定（security definer，避免 RLS 递归） ----------

create or replace function public.is_project_member(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.project_members
    where project_id = p_project_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_project_owner(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects
    where id = p_project_id and owner_id = auth.uid()
  );
$$;

create or replace function public.is_canvas_member(p_canvas_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.canvases c
    join public.spaces s on s.id = c.space_id
    where c.id = p_canvas_id and public.is_project_member(s.project_id)
  );
$$;

-- ---------- RLS ----------

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.spaces enable row level security;
alter table public.canvases enable row level security;
alter table public.canvas_ops enable row level security;

drop policy if exists "profiles readable by authenticated" on public.profiles;
create policy "profiles readable by authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "projects readable" on public.projects;
create policy "projects readable"
  on public.projects for select
  to authenticated
  using (visibility = 'public' or public.is_project_member(id));

drop policy if exists "projects insert own" on public.projects;
create policy "projects insert own"
  on public.projects for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "projects update owner" on public.projects;
create policy "projects update owner"
  on public.projects for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "projects delete owner" on public.projects;
create policy "projects delete owner"
  on public.projects for delete
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "members readable by project members" on public.project_members;
create policy "members readable by project members"
  on public.project_members for select
  to authenticated
  using (public.is_project_member(project_id));

drop policy if exists "members insert by owner" on public.project_members;
create policy "members insert by owner"
  on public.project_members for insert
  to authenticated
  with check (public.is_project_owner(project_id));

drop policy if exists "members delete by owner" on public.project_members;
create policy "members delete by owner"
  on public.project_members for delete
  to authenticated
  using (public.is_project_owner(project_id) and user_id <> auth.uid());

drop policy if exists "spaces readable by project members" on public.spaces;
create policy "spaces readable by project members"
  on public.spaces for select
  to authenticated
  using (public.is_project_member(project_id));

drop policy if exists "spaces insert by project members" on public.spaces;
create policy "spaces insert by project members"
  on public.spaces for insert
  to authenticated
  with check (public.is_project_member(project_id));

drop policy if exists "canvases readable by project members" on public.canvases;
create policy "canvases readable by project members"
  on public.canvases for select
  to authenticated
  using (public.is_canvas_member(id));

drop policy if exists "canvases insert by project members" on public.canvases;
create policy "canvases insert by project members"
  on public.canvases for insert
  to authenticated
  with check (
    exists (
      select 1 from public.spaces s
      where s.id = space_id and public.is_project_member(s.project_id)
    )
  );

drop policy if exists "ops readable by canvas members" on public.canvas_ops;
create policy "ops readable by canvas members"
  on public.canvas_ops for select
  to authenticated
  using (public.is_canvas_member(canvas_id));

drop policy if exists "ops insert by canvas members" on public.canvas_ops;
create policy "ops insert by canvas members"
  on public.canvas_ops for insert
  to authenticated
  with check (public.is_canvas_member(canvas_id) and actor_id = auth.uid());

-- ---------- 新用户自动建 profile ----------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 建项目时一次性创建 默认空间 + 画布 ----------
-- 把三个 insert 放进一个函数，避免前端出现「项目建了但画布不存在」的半成品状态。

create or replace function public.create_project(
  p_name text,
  p_description text default '',
  p_category text default 'general'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_project uuid;
  v_space uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then
    raise exception 'PROJECT_NAME_TOO_SHORT';
  end if;

  insert into public.projects (owner_id, name, description, category)
  values (v_uid, btrim(p_name), coalesce(p_description, ''), coalesce(p_category, 'general'))
  returning id into v_project;

  insert into public.project_members (project_id, user_id, role)
  values (v_project, v_uid, 'owner');

  insert into public.spaces (project_id, name)
  values (v_project, '默认空间')
  returning id into v_space;

  insert into public.canvases (space_id) values (v_space);

  return v_project;
end;
$$;

grant execute on function public.create_project(text, text, text) to authenticated;

-- ---------- 邀请码加入（比赛 Demo 用；正式版替换为审批流） ----------

create or replace function public.join_project_by_code(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_project uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select id into v_project
  from public.projects
  where lower(invite_code) = lower(btrim(p_code))
  limit 1;

  if v_project is null then
    raise exception 'INVITE_CODE_NOT_FOUND';
  end if;

  insert into public.project_members (project_id, user_id, role)
  values (v_project, v_uid, 'member')
  on conflict (project_id, user_id) do nothing;

  return v_project;
end;
$$;

grant execute on function public.join_project_by_code(text) to authenticated;

-- ---------- updated_at ----------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists projects_touch_updated_at on public.projects;
create trigger projects_touch_updated_at
  before update on public.projects
  for each row execute function public.touch_updated_at();

-- ---------- Realtime ----------
-- 只广播 canvas_ops 的 INSERT；客户端按 seq 递增回放。

do $$
begin
  alter publication supabase_realtime add table public.canvas_ops;
exception
  when duplicate_object then null;
end $$;
