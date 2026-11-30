import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';

/**
 * 服务端 Supabase 客户端。cookies 是唯一会话来源，
 * 与 proxy.ts 的 refresh 逻辑配合，保证 Server Component / Route Handler 拿到最新会话。
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Component 中调用 set 会抛错，交由 proxy.ts 刷新即可
        }
      },
    },
  });
}
