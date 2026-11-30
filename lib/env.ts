export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** 未配置 Supabase 时，页面降级为「配置引导」，而不是直接报错白屏。 */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const AGENT_MODEL = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat';
export const AGENT_BASE_URL = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com').replace(/\/$/, '');
export const hasModelKey = Boolean(process.env.DEEPSEEK_API_KEY);
