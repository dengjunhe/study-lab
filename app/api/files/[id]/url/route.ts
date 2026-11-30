import type { NextRequest } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'materials';
const SIGNED_URL_TTL = 60;

interface FileRow {
  id: string;
  project_id: string;
  storage_path: string;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isSupabaseConfigured) {
    return Response.json({ error: 'Supabase 尚未配置' }, { status: 503 });
  }

  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return Response.json({ error: '请先登录' }, { status: 401 });

  const { data } = await supabase
    .from('files')
    .select('id, project_id, storage_path')
    .eq('id', id)
    .maybeSingle();

  const file = data as FileRow | null;
  if (!file) return Response.json({ error: '文件不存在' }, { status: 404 });

  const { data: member } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', file.project_id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!member) return Response.json({ error: '你不是该项目成员' }, { status: 403 });

  const { data: signed, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(file.storage_path, SIGNED_URL_TTL);

  if (error || !signed?.signedUrl) {
    return Response.json(
      { error: `签名失败：${error?.message ?? '未知错误'}` },
      { status: 502 },
    );
  }

  // redirect=1 供 <a target="_blank"> 直接打开，避免异步 window.open 被弹窗拦截。
  if (new URL(request.url).searchParams.get('redirect') === '1') {
    return new Response(null, {
      status: 302,
      headers: { Location: signed.signedUrl, 'Cache-Control': 'no-store' },
    });
  }

  return Response.json({ url: signed.signedUrl }, { headers: { 'Cache-Control': 'no-store' } });
}