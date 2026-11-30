'use client';

import { useActionState } from 'react';
import { loginAction, registerAction, type AuthState } from '@/app/(auth)/actions';

const initial: AuthState = {};

export function AuthForm({
  mode,
  next,
  notice,
}: {
  mode: 'login' | 'register';
  next?: string;
  notice?: string;
}) {
  const action = mode === 'login' ? loginAction : registerAction;
  const [state, formAction, pending] = useActionState(action, initial);

  return (
    <form action={formAction}>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      {state.error && <p className="form-error" aria-live="polite">{state.error}</p>}

      {mode === 'register' && (
        <div className="field">
          <label htmlFor="name">你的称呼</label>
          <input
            id="name"
            name="name"
            autoComplete="name"
            placeholder="例如：肖同学"
            required
            maxLength={20}
          />
        </div>
      )}

      <div className="field">
        <label htmlFor="email">邮箱</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@university.edu.cn"
          required
        />
      </div>

      <div className="field">
        <label htmlFor="password">密码</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          placeholder={mode === 'register' ? '至少 6 位' : '输入密码'}
          required
          minLength={6}
        />
      </div>

      {mode === 'login' && next && <input type="hidden" name="next" value={next} />}

      <button className="btn btn--solid auth__submit" type="submit" disabled={pending}>
        {pending ? '处理中…' : mode === 'login' ? '登录' : '创建账号'}
      </button>
    </form>
  );
}
