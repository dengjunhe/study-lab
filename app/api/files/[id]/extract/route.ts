import type { NextRequest } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';
import { extractFileText } from '@/lib/files/extract-text';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'materials';

interface FileRow {
  id: string;
  project_id: string;
  name: string;
  mime: string;
  storage_path: string;
  status: string;
  text_excerpt: string;
  page_count: number | null;
}

export async function POST(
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
    .select('id, project_id, name, mime, storage_path, status, text_excerpt, page_count')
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

  const force = new URL(request.url).searchParams.get('force') === '1';
  if (file.status === 'ready' && !force) {
    return Response.json({
      id: file.id,
      status: 'ready',
      pageCount: file.page_count,
      excerpt: file.text_excerpt,
    });
  }

  // 解析结果统一走 definer RPC：项目成员都能写回，files 的 UPDATE RLS 不放宽。
  const fail = async (reason: string) => {
    const { error: rpcError } = await supabase.rpc('update_file_extraction', {
      p_file_id: file.id,
      p_status: 'failed',
      p_excerpt: '',
      p_page_count: null,
      p_error: reason,
    });

    if (rpcError) {
      return Response.json({ error: `解析结果写入失败：${rpcError.message}` }, { status: 502 });
    }
    return Response.json({ id: file.id, status: 'failed', error: reason });
  };

  const { data: blob, error: downloadError } = await supabase.storage
    .from(BUCKET)
    .download(file.storage_path);

  if (downloadError || !blob) {
    return fail(`文件下载失败：${downloadError?.message ?? '对象不存在'}`);
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  const result = await extractFileText(buffer, file.mime, file.name);

  if (!result.ok) return fail(result.error ?? '解析失败');

  const { error: rpcError } = await supabase.rpc('update_file_extraction', {
    p_file_id: file.id,
    p_status: 'ready',
    p_excerpt: result.text,
    p_page_count: result.pageCount,
    p_error: null,
  });

  if (rpcError) {
    return Response.json({ error: `解析结果写入失败：${rpcError.message}` }, { status: 502 });
  }

  return Response.json({
    id: file.id,
    status: 'ready',
    pageCount: result.pageCount,
    excerpt: result.text,
  });
}