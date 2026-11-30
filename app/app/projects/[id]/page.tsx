export const dynamic = 'force-dynamic';

import { notFound } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { Workspace } from '@/components/workspace/workspace';
import { requireUser } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/env';

export default async function ProjectWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  if (!isSupabaseConfigured) return <SetupNotice />;

  const { id } = await params;
  const { notice } = await searchParams;
  const { supabase, user } = await requireUser();

  const [projectRes, memberRes, spaceRes, profileRes] = await Promise.all([
    supabase.from('projects').select('id, name, category, invite_code').eq('id', id).maybeSingle(),
    supabase
      .from('project_members')
      .select('role')
      .eq('project_id', id)
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('spaces')
      .select('id')
      .eq('project_id', id)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
  ]);

  const project = projectRes.data;
  if (!project) notFound();

  if (!memberRes.data) notFound();

  let spaceId = spaceRes.data?.id as string | undefined;

  if (!spaceId) {
    const { data: createdSpace } = await supabase
      .from('spaces')
      .insert({ project_id: id, name: '默认空间' })
      .select('id')
      .single();
    spaceId = createdSpace?.id;
  }

  if (!spaceId) notFound();

  const { data: canvas } = await supabase
    .from('canvases')
    .select('id')
    .eq('space_id', spaceId)
    .maybeSingle();

  let canvasId = canvas?.id as string | undefined;

  if (!canvasId) {
    const { data: createdCanvas } = await supabase
      .from('canvases')
      .insert({ space_id: spaceId })
      .select('id')
      .single();
    canvasId = createdCanvas?.id;
  }

  if (!canvasId) notFound();

  const displayName = profileRes.data?.display_name ?? user.email?.split('@')[0] ?? '同学';

  return (
    <Workspace
      project={{ id: project.id, name: project.name, category: project.category }}
      canvasId={canvasId}
      userId={user.id}
      displayName={displayName}
      inviteCode={project.invite_code}
      seedFailed={notice === 'seed-failed'}
    />
  );
}
