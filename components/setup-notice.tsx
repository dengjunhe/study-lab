import Link from 'next/link';

export function SetupNotice({ compact = false }: { compact?: boolean }) {
  const body = (
    <div className="setup">
      <p className="eyebrow">SETUP REQUIRED</p>
      <h1>还差一步：连接你的 Supabase</h1>
      <p>
        当前进程没有读到 <code>NEXT_PUBLIC_SUPABASE_URL</code> 与{' '}
        <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>，登录、项目与实时画布会不可用。
      </p>
      <ol>
        <li>
          在 Supabase 新建项目，进入 <b>SQL Editor</b>，整段执行{' '}
          <code>supabase/schema.sql</code>。
        </li>
        <li>
          复制 <code>.env.example</code> 为 <code>.env.local</code>，填入 Project URL 与 anon key。
        </li>
        <li>
          在 <b>Authentication → Providers → Email</b> 中关闭 “Confirm email”，方便比赛现场快速注册。
        </li>
        <li>重启 <code>npm run dev</code>，回到这里刷新。</li>
      </ol>
      {!compact && (
        <p style={{ marginTop: 24 }}>
          <Link className="btn btn--solid" href="/">
            返回首页
          </Link>
        </p>
      )}
    </div>
  );

  if (compact) return body;

  return <div style={{ minHeight: '100dvh', background: 'var(--paper)' }}>{body}</div>;
}
