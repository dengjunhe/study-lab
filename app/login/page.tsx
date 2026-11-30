export const dynamic = 'force-dynamic';

import { AuthForm } from '@/components/auth-form';
import { AuthShell } from '@/components/auth-shell';
import { SetupNotice } from '@/components/setup-notice';
import { isSupabaseConfigured } from '@/lib/env';
import { demoLoginAction } from '@/app/(auth)/actions';

const DEMO_ERRORS: Record<string, string> = {
  'demo-unavailable': '演示入口暂未开放，请用邮箱登录。',
  'demo-failed': '演示账号登录失败，请用邮箱登录。',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; check?: string; error?: string }>;
}) {
  if (!isSupabaseConfigured) return <SetupNotice />;

  const { next, check, error } = await searchParams;
  const notice =
    check === 'email'
      ? '账号已创建。若开启了邮箱验证，请先点击邮件中的链接，再回来登录。'
      : DEMO_ERRORS[error ?? ''];

  const hasDemoAccount = Boolean(process.env.DEMO_EMAIL && process.env.DEMO_PASSWORD);

  return (
    <AuthShell
      title="回到你的课题"
      subtitle="登录后继续画布、Agent 会话和成员协作。"
      footer={
        <>
          还没有账号？<a href="/register">注册一个</a>
        </>
      }
    >
      <AuthForm mode="login" next={next} notice={notice} />

      {hasDemoAccount && (
        <form action={demoLoginAction} style={{ marginTop: 14 }}>
          <button className="btn btn--ghost" type="submit" style={{ width: '100%' }}>
            评委演示入口 →
          </button>
          <p className="muted" style={{ fontSize: 11, marginTop: 8, textAlign: 'center' }}>
            使用预置演示账号，数据可重置
          </p>
        </form>
      )}
    </AuthShell>
  );
}
