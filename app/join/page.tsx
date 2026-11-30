export const dynamic = 'force-dynamic';

import { AppShell } from '@/components/app-shell';
import { JoinForm } from '@/components/join-form';
import { SetupNotice } from '@/components/setup-notice';
import { isSupabaseConfigured } from '@/lib/env';

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  if (!isSupabaseConfigured) return <SetupNotice />;

  const { code } = await searchParams;

  return (
    <AppShell active="join">
      <div className="page-head">
        <div>
          <p className="eyebrow">JOIN A PROJECT</p>
          <h1>加入一个课题</h1>
          <p>向队友要 8 位邀请码。加入后，你们看到的是同一张画布。</p>
        </div>
      </div>

      <section className="panel" style={{ maxWidth: 640 }}>
        <div className="panel__head">
          <h2>输入邀请码</h2>
          <span>INVITE</span>
        </div>
        <JoinForm code={code} />
      </section>
    </AppShell>
  );
}
