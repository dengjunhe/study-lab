import type { NextRequest } from 'next/server';
import { AGENT_BASE_URL, AGENT_MODEL, hasModelKey, isSupabaseConfigured } from '@/lib/env';
import {
  ANSWER_MAX,
  GUIDE_DIMENSIONS,
  INTEREST_MAX,
  INTEREST_MIN,
  buildGuidePrompt,
  fallbackProposal,
  normalizeGuideQuestions,
  parseGuideResult,
  parseProposal,
} from '@/lib/flow/guide';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TIMEOUT = { questions: 8_000, proposal: 20_000 } as const;

interface UpstreamResponse {
  choices?: { message?: { content?: string } }[];
}

async function callModel(
  phase: keyof typeof TIMEOUT,
  interest: string,
  answers: string[],
): Promise<unknown> {
  const { system, user } = buildGuidePrompt(phase, interest, answers);

  const upstream = await fetch(`${AGENT_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(TIMEOUT[phase]),
    body: JSON.stringify({
      model: AGENT_MODEL,
      stream: false,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });

  if (!upstream.ok) return null;
  const payload = (await upstream.json()) as UpstreamResponse;
  const content = payload.choices?.[0]?.message?.content;
  return content ? parseGuideResult(content) : null;
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured) {
    return Response.json({ error: 'Supabase 尚未配置' }, { status: 503 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return Response.json({ error: '请先登录' }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: '请求体不是合法 JSON' }, { status: 400 });

  const phase = body.phase;
  if (phase !== 'questions' && phase !== 'proposal') {
    return Response.json({ error: 'phase 必须是 questions 或 proposal' }, { status: 400 });
  }

  const interest = typeof body.interest === 'string' ? body.interest.trim() : '';
  if (interest.length < INTEREST_MIN || interest.length > INTEREST_MAX) {
    return Response.json(
      { error: `一句话兴趣需 ${INTEREST_MIN}-${INTEREST_MAX} 字` },
      { status: 400 },
    );
  }

  let answers: string[] = [];
  if (phase === 'proposal') {
    const raw = body.answers ?? [];
    if (!Array.isArray(raw) || raw.length > 5) {
      return Response.json({ error: 'answers 需为 0-5 条数组' }, { status: 400 });
    }
    if (raw.some((item) => typeof item !== 'string' || item.length > ANSWER_MAX)) {
      return Response.json({ error: `每条回答不超过 ${ANSWER_MAX} 字` }, { status: 400 });
    }
    answers = raw as string[];
  }

  const parsed = hasModelKey
    ? await callModel(phase, interest, answers).catch(() => null)
    : null;

  if (phase === 'questions') {
    const { questions, used } = normalizeGuideQuestions(
      (parsed as { questions?: unknown } | null)?.questions,
    );
    // 掺了固定问题就不是全 AI 定制，徽标要区分「补全」与「完全没调模型」。
    const mode = used === GUIDE_DIMENSIONS.length ? 'ai' : used > 0 ? 'mixed' : 'fixed';
    return Response.json({ mode, questions });
  }

  const candidate = (parsed as { proposal?: unknown } | null)?.proposal ?? parsed;
  const aiProposal = parseProposal(candidate);

  return Response.json({
    mode: aiProposal ? 'ai' : 'fixed',
    proposal: aiProposal ?? fallbackProposal(interest, answers),
  });
}