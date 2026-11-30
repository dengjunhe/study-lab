'use client';

import { useActionState } from 'react';
import { joinByCodeAction, type CreateProjectState } from '@/app/app/actions';

const initial: CreateProjectState = {};

export function JoinForm({ code }: { code?: string }) {
  const [state, formAction, pending] = useActionState(joinByCodeAction, initial);

  return (
    <form action={formAction} style={{ maxWidth: 420 }}>
      {state.error && <p className="form-error">{state.error}</p>}
      <div className="field">
        <label htmlFor="code">邀请码</label>
        <input
          id="code"
          name="code"
          defaultValue={code}
          placeholder="例如：a1b2c3d4"
          required
          style={{ fontFamily: 'var(--mono)', letterSpacing: '0.12em' }}
        />
      </div>
      <button className="btn btn--solid" type="submit" disabled={pending}>
        {pending ? '正在加入…' : '加入课题'}
      </button>
      <p className="muted" style={{ fontSize: 11.5, marginTop: 12 }}>
        加入后你会成为课题成员，可以在同一张画布上与队友实时协作。
      </p>
    </form>
  );
}
