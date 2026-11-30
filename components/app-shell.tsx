import Link from 'next/link';
import { Logo } from '@/components/logo';
import { logoutAction } from '@/app/(auth)/actions';
import { requireUser } from '@/lib/auth';

export async function AppShell({
  children,
  active,
}: {
  children: React.ReactNode;
  active: 'projects' | 'join';
}) {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .maybeSingle();

  const name = profile?.display_name ?? user.email?.split('@')[0] ?? '同学';

  return (
    <div className="shell">
      <aside className="sidebar">
        <Logo />

        <div>
          <p className="sidebar__label">WORKSPACE</p>
          <nav className="sidebar__nav">
            <Link className={`sidebar__link ${active === 'projects' ? 'is-active' : ''}`} href="/app">
              我的课题
              <span>01</span>
            </Link>
            <Link className={`sidebar__link ${active === 'join' ? 'is-active' : ''}`} href="/join">
              加入课题
              <span>02</span>
            </Link>
            <span className="sidebar__link" aria-disabled="true" style={{ opacity: 0.45 }}>
              公开发现
              <span>二期</span>
            </span>
            <span className="sidebar__link" aria-disabled="true" style={{ opacity: 0.45 }}>
              资料库
              <span>二期</span>
            </span>
          </nav>
        </div>

        <div className="sidebar__foot">
          <div className="sidebar__user">
            <span className="avatar">{name.slice(0, 1)}</span>
            <div>
              <b>{name}</b>
              <i>{user.email}</i>
            </div>
          </div>
          <form action={logoutAction}>
            <button className="link-btn" type="submit">
              退出登录 →
            </button>
          </form>
        </div>
      </aside>

      <main className="main">{children}</main>
    </div>
  );
}
