'use client';

import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';

let cached: ReturnType<typeof createBrowserClient> | null = null;

/** 浏览器端单例，避免每次渲染都新建 Realtime 连接。 */
export function createClient() {
  if (!cached) {
    cached = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return cached;
}
