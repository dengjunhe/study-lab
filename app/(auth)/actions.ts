'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';

export interface AuthState {
  error?: string;
}

const MESSAGES: Record<string, string> = {
  'Invalid login credentials': '邮箱或密码不正确。',
  'Email not confirmed': '邮箱尚未验证，请先在 Supabase 中关闭邮箱验证或完成验证。',
  'User already registered': '这个邮箱已经注册过了，直接登录即可。',
  'Password should be at least 6 characters': '密码至少需要 6 位。',
};

function translate(message: string) {
  return MESSAGES[message] ?? message;
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const next = String(formData.get('next') ?? '').trim();

  if (!email || !password) return { error: '请填写邮箱和密码。' };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return { error: translate(error.message) };

  redirect(next.startsWith('/') ? next : '/app');
}

export async function registerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get('name') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  if (name.length < 1) return { error: '请填写你的称呼。' };
  if (!email || !password) return { error: '请填写邮箱和密码。' };
  if (password.length < 6) return { error: '密码至少需要 6 位。' };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: name } },
  });

  if (error) return { error: translate(error.message) };

  if (!data.session) {
    redirect('/login?check=email');
  }

  redirect('/app');
}

/** 评委演示入口。凭据只留在服务端，表单不带任何字段。 */
export async function demoLoginAction() {
  const email = process.env.DEMO_EMAIL;
  const password = process.env.DEMO_PASSWORD;

  if (!isSupabaseConfigured || !email || !password) {
    redirect('/login?error=demo-unavailable');
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) redirect('/login?error=demo-failed');

  redirect('/app');
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/');
}
