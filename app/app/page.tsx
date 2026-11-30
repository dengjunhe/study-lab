export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { AppShell } from '@/components/app-shell';
import { CreateProjectForm } from '@/components/create-project-form';
import { SetupNotice } from '@/components/setup-notice';
import { requireUser } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/env';

interface Membership {
  role: string;
  projects: {
    id: string;
    name: string;
    description: string;
    category: string;
    updated_at: string;
  } | null;
}

const CATEGORY_LABEL: Record<string, string> = {
  general: '通用课题',
  coursework: '课程大作业',
  competition: '学科竞赛',
  research: '科研训练',
};

export default async function DashboardPage() {
  if (!isSupabaseConfigured) return <SetupNotice />;

  const { supabase, user } = await requireUser();

  const { data } = await supabase
    .from('project_members')
    .select('role, projects(id, name, description, category, updated_at)')
    .eq('user_id', user.id)
    .order('joined_at', { ascending: false });

  const memberships = (data ?? []) as unknown as Membership[];
  const projects = memberships.map((m) => m.projects).filter(Boolean);

  return (
    <AppShell active="projects">
      <div className="page-head">
        <div>
          <p className="eyebrow">MY PROJECTS</p>
          <h1>我的课题</h1>
          <p>每一个课题都自带一张共享画布。先创建一个，再把邀请码发给队友。</p>
        </div>
        <div className="stat-row">
          <div className="stat">
            <b>{projects.length}</b>
            <span>参与中的课题</span>
          </div>
        </div>
      </div>

      <div className="dash-grid">
        <section className="panel">
          <div className="panel__head">
            <h2>进行中</h2>
            <span>{projects.length} ITEMS</span>
          </div>

          {projects.length === 0 ? (
            <div className="empty">
              <b>还没有课题</b>
              用右侧表单创建一个。建议先用「科研训练」模板，能最快看到完整流程。
            </div>
          ) : (
            <div className="project-grid">
              {memberships.map((m) =>
                m.projects ? (
                  <Link key={m.projects.id} className="project-card" href={`/app/projects/${m.projects.id}`}>
                    <div className="project-card__top">
                      <span className="badge">{CATEGORY_LABEL[m.projects.category] ?? '课题'}</span>
                      <span className="project-card__role">{m.role}</span>
                    </div>
                    <h3>{m.projects.name}</h3>
                    <p>{m.projects.description || '还没有写说明，进入画布开始整理。'}</p>
                    <div className="project-card__foot">
                      <span>{new Date(m.projects.updated_at).toLocaleDateString('zh-CN')}</span>
                      <span>进入工作区 →</span>
                    </div>
                  </Link>
                ) : null,
              )}
            </div>
          )}

        </section>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="panel">
            <div className="panel__head">
              <h2>新建课题</h2>
              <span>NEW</span>
            </div>
            <CreateProjectForm />
          </section>

          <section className="panel">
            <div className="panel__head">
              <h2>最近动作</h2>
              <span>STATUS</span>
            </div>
            <div className="side-list">
              <div className="side-list__item">
                <i>✓</i>
                <span>账号与项目空间已就绪</span>
              </div>
              <div className="side-list__item">
                <i>✓</i>
                <span>画布操作日志与实时订阅已接入</span>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
