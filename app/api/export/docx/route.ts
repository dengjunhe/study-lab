import type { NextRequest } from 'next/server';
import { Packer } from 'docx';
import { loadCanvasState } from '@/lib/canvas/replay';
import { isSupabaseConfigured } from '@/lib/env';
import { buildReport } from '@/lib/export/report';
import { accessDate } from '@/lib/files/citation';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function safeName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, '-')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .trim()
    .slice(0, 60)
    .trim();
  return cleaned || '未命名课题';
}

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) {
    return Response.json({ error: 'Supabase 尚未配置' }, { status: 503 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return Response.json({ error: '请先登录' }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const projectId = params.get('projectId') ?? '';
  const canvasId = params.get('canvasId') ?? '';

  if (!projectId || !canvasId) {
    return Response.json({ error: '缺少 projectId 或 canvasId' }, { status: 400 });
  }

  const { data: canvas } = await supabase
    .from('canvases')
    .select('id, space_id')
    .eq('id', canvasId)
    .maybeSingle();

  if (!canvas) return Response.json({ error: '画布不存在' }, { status: 404 });

  const { data: space } = await supabase
    .from('spaces')
    .select('project_id')
    .eq('id', canvas.space_id)
    .maybeSingle();

  if (!space) return Response.json({ error: '空间不存在' }, { status: 404 });

  if (projectId !== space.project_id) {
    return Response.json({ error: '项目与画布不匹配' }, { status: 403 });
  }

  const { data: member } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', space.project_id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!member) return Response.json({ error: '你不是该项目成员' }, { status: 403 });

  // 成员校验通过后才回放，非成员不会因读失败拿到 502。
  const state = await loadCanvasState(supabase, canvasId).catch(() => null);
  if (!state) {
    return Response.json({ error: '画布上下文读取失败' }, { status: 502 });
  }

  const { data: project } = await supabase
    .from('projects')
    .select('name')
    .eq('id', projectId)
    .maybeSingle();

  const projectName = project?.name?.trim() || '未命名课题';
  const exportedAt = new Date();
  const stamp = accessDate(exportedAt).replace(/-/g, '');
  const base = safeName(projectName);
  const asciiBase = base.replace(/[^\w.-]/g, '').replace(/^-+|-+$/g, '');

  const doc = buildReport({
    projectName,
    nodes: Object.values(state.nodes),
    edges: Object.values(state.edges),
    exportedAt,
  });

  const buffer = await Packer.toBuffer(doc);
  const payload = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;

  const filename = `${base}-开题报告-${stamp}.docx`;
  const asciiFilename = asciiBase ? `${asciiBase}-report-${stamp}.docx` : `report-${stamp}.docx`;
  const disposition =
    `attachment; filename="${asciiFilename}"; ` +
    `filename*=UTF-8''${encodeURIComponent(filename)}`;

  return new Response(payload, {
    headers: {
      'Content-Type': DOCX_MIME,
      'Content-Disposition': disposition,
      'Cache-Control': 'no-store',
    },
  });
}