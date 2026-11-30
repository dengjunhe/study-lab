'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildNode } from '@/lib/canvas/reducer';
import { NODE_META, type CanvasNode } from '@/lib/canvas/types';
import { parsePlan, type SeedPlan } from '@/lib/flow/guide';
import { createClient } from '@/lib/supabase/server';

export interface CreateProjectState {
  error?: string;
}

const CATEGORIES = ['general', 'coursework', 'competition', 'research'];

export async function createProjectAction(
  _prev: CreateProjectState,
  formData: FormData,
): Promise<CreateProjectState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const category = String(formData.get('category') ?? 'general');

  if (name.length < 2) return { error: '课题名称至少 2 个字。' };

  const { data, error } = await supabase.rpc('create_project', {
    p_name: name,
    p_description: description,
    p_category: category,
  });

  if (error) return { error: `创建失败：${error.message}` };

  revalidatePath('/app');
  redirect(`/app/projects/${data as string}`);
}

function seedNodes(plan: SeedPlan, author: string): CanvasNode[] {
  const base = Math.floor(Date.now() / 1000);
  const questionStep = NODE_META.question?.w ? NODE_META.question.w + 20 : 340;
  const noteStep = NODE_META.note?.w ? NODE_META.note.w + 20 : 340;

  const nodes: CanvasNode[] = plan.questions.map((question, index) =>
    buildNode('question', 80 + index * questionStep, 120, {
      title: question.title,
      content: question.content,
      author,
      z: base + index,
    }),
  );

  const materialsText = plan.materials.length
    ? plan.materials.map((item, index) => `${index + 1}. ${item}`).join('\n')
    : '待团队补充';

  nodes.push(
    buildNode('note', 80, 380, {
      title: '资料清单（类型建议）',
      content: `${materialsText}\n\n仅为资料类型建议，非真实文献。`,
      author,
      z: base + nodes.length,
    }),
    buildNode('note', 80 + noteStep, 380, {
      title: '方法与风险',
      content: `【方法】\n${plan.method || '待团队补充'}\n\n【风险】\n${plan.risks || '待团队补充'}`,
      author,
      z: base + nodes.length + 1,
    }),
  );

  return nodes;
}

/** 种画布失败不能吞掉已建好的项目，只回报失败让调用方带 notice 跳转。 */
async function seedCanvas(
  supabase: SupabaseClient,
  projectId: string,
  userId: string,
  plan: SeedPlan,
): Promise<boolean> {
  try {
    const { data: space } = await supabase
      .from('spaces')
      .select('id')
      .eq('project_id', projectId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!space) return true;

    const { data: canvas } = await supabase
      .from('canvases')
      .select('id')
      .eq('space_id', space.id)
      .maybeSingle();

    if (!canvas) return true;

    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', userId)
      .maybeSingle();

    const nodes = seedNodes(plan, profile?.display_name ?? '同学');

    const { error } = await supabase.from('canvas_ops').insert(
      nodes.map((node) => ({
        canvas_id: canvas.id,
        actor_id: userId,
        op_id: crypto.randomUUID(),
        payload: { op: 'node.create', node },
      })),
    );

    return Boolean(error);
  } catch {
    return true;
  }
}

export async function createProjectFromPlanAction(
  _prev: CreateProjectState,
  formData: FormData,
): Promise<CreateProjectState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const category = String(formData.get('category') ?? 'general');

  if (name.length < 2 || name.length > 60) return { error: '课题名称需 2-60 个字。' };
  if (description.length > 400) return { error: '一句话说明不超过 400 字。' };
  if (!CATEGORIES.includes(category)) return { error: '课题类型不合法。' };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get('plan') ?? ''));
  } catch {
    return { error: '提案数据无法解析，请重新定题。' };
  }

  const parsed = parsePlan(raw);
  if (!parsed.ok) return { error: parsed.error };

  const { data, error } = await supabase.rpc('create_project', {
    p_name: name,
    p_description: description,
    p_category: category,
  });

  if (error) return { error: `创建失败：${error.message}` };

  const projectId = data as string;
  const failed = await seedCanvas(supabase, projectId, user.id, parsed.plan);

  revalidatePath('/app');
  redirect(failed ? `/app/projects/${projectId}?notice=seed-failed` : `/app/projects/${projectId}`);
}

export async function joinByCodeAction(
  _prev: CreateProjectState,
  formData: FormData,
): Promise<CreateProjectState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const code = String(formData.get('code') ?? '').trim();
  if (!code) return { error: '请填写邀请码。' };

  const { data, error } = await supabase.rpc('join_project_by_code', { p_code: code });

  if (error) {
    if (error.message.includes('INVITE_CODE_NOT_FOUND')) return { error: '邀请码不存在或已失效。' };
    return { error: `加入失败：${error.message}` };
  }

  revalidatePath('/app');
  redirect(`/app/projects/${data as string}`);
}
