export const dynamic = 'force-dynamic';

import { AuthForm } from '@/components/auth-form';
import { AuthShell } from '@/components/auth-shell';
import { SetupNotice } from '@/components/setup-notice';
import { isSupabaseConfigured } from '@/lib/env';

export default function RegisterPage() {
  if (!isSupabaseConfigured) return <SetupNotice />;

  return (
    <AuthShell
      title="创建你的第一个课题"
      subtitle="一个账号可以参与多个项目；创建后会自动生成默认空间与画布。"
      footer={
        <>
          已有账号？<a href="/login">直接登录</a>
        </>
      }
    >
      <AuthForm mode="register" />
    </AuthShell>
  );
}
