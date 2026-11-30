import type { NextRequest } from 'next/server';
import { loadCanvasState } from '@/lib/canvas/replay';
import { NODE_META, type CanvasNode } from '@/lib/canvas/types';
import { createClient } from '@/lib/supabase/server';
import { AGENT_BASE_URL, AGENT_MODEL, hasModelKey, isSupabaseConfigured } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface AgentBody {
  canvasId?: string;
  projectId?: string;
  message?: string;
  refs?: string[];
}

interface UpstreamChunk {
  choices?: { delta?: { content?: string } }[];
}

const encoder = new TextEncoder();

function sse(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSystemPrompt(nodes: CanvasNode[], refs: CanvasNode[]) {
  const list = nodes
    .slice(0, 24)
    .map((node) => `- [${NODE_META[node.type].label}] ${node.title}：${node.content.replace(/\s+/g, ' ').slice(0, 180)}`)
    .join('\n');

  const refText = refs
    .map(
      (node) =>
        `【引用节点：${node.title}｜${NODE_META[node.type].label}】\n${node.content.slice(0, 1200) || '（无正文）'}`,
    )
    .join('\n\n');

  return [
    '你是 StudyLab 的研究助理，正在一个高校课题的共享画布中与团队协作。',
    '规则：',
    '1. 只使用下面提供的画布节点和用户消息，不要编造文献、数据、作者或引用。',
    '2. 用中文纯文本回答，不要使用 Markdown 标题、加粗、表格或代码围栏；分点用「1. 2. 3.」。',
    '3. 先给判断，再给依据，最后给下一步；证据不足时明确说缺什么。',
    '4. 回答控制在 400 字以内，便于直接变成画布节点。',
    list ? `当前画布节点（最多 24 个）：\n${list}` : '当前画布还没有节点。',
    refText ? `用户明确引用的内容：\n${refText}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function mockAnswer(message: string, refs: CanvasNode[], total: number) {
  const titles = refs.map((node) => `《${node.title}》`);

  if (refs.length > 0) {
    return [
      '结论',
      `你选中的 ${refs.length} 个节点（${titles.join('、')}）指向同一个方向：这个问题值得继续，但目前的材料只能支持相关性判断，还不足以支持因果结论。`,
      '',
      '依据',
      `1. ${titles[0]} 提供了可引用的背景或数据，但它回答的是「是什么」。`,
      refs[1] ? `2. ${titles[1]} 与前者存在互补关系，可以共同支撑一个更具体的判断。` : '2. 目前只有一个来源，证据强度偏弱。',
      '3. 画布中还没有出现反例或替代解释，这是当前最大的缺口。',
      '',
      '下一步',
      '1. 补一类反例资料，专门寻找与当前判断不一致的证据。',
      '2. 把结论改写成可检验的假设，明确样本、变量与判断标准。',
      '3. 需要的话，我可以把这段整理成「结论」节点写回画布。',
    ].join('\n');
  }

  return [
    '结论',
    `当前画布有 ${total} 个节点。就「${message.slice(0, 36)}」而言，建议先把问题收窄成一个可验证的判断，而不是直接开始写。`,
    '',
    '依据',
    '1. 画布上还没有被明确引用的资料节点，Agent 无法判断你的证据基础。',
    '2. 研究对象、场景和交付形式还没有被写成节点，后续分工容易跑偏。',
    '3. 先定义「什么算完成」，比先写内容更能减少返工。',
    '',
    '下一步',
    '1. 放下一个「问题」节点：用一句话写清你要回答什么。',
    '2. 放下两个「资料」节点：一个支持你的直觉，一个挑战它。',
    '3. 选中它们再问我，我会基于具体材料给出判断。',
  ].join('\n');
}

async function streamMock(
  controller: ReadableStreamDefaultController<Uint8Array>,
  message: string,
  refs: CanvasNode[],
  total: number,
  note?: string,
) {
  controller.enqueue(
    encoder.encode(sse('meta', { mode: 'mock', model: 'study-lab-mock', note: note ?? '' })),
  );
  controller.enqueue(encoder.encode(sse('status', { text: '正在整理画布上下文' })));
  await sleep(220);
  controller.enqueue(encoder.encode(sse('status', { text: '正在生成可检验的结论' })));

  const answer = mockAnswer(message, refs, total);
  for (let i = 0; i < answer.length; i += 6) {
    controller.enqueue(encoder.encode(sse('delta', { delta: answer.slice(i, i + 6) })));
    await sleep(24);
  }

  controller.enqueue(
    encoder.encode(
      sse('node', {
        node: {
          type: 'agent',
          title: `研究助理：${message.replace(/\s+/g, ' ').slice(0, 20)}`,
          content: answer.slice(0, 600),
        },
      }),
    ),
  );
  controller.enqueue(encoder.encode(sse('done', { mode: 'mock' })));
}

async function streamModel(
  controller: ReadableStreamDefaultController<Uint8Array>,
  system: string,
  user: string,
) {
  controller.enqueue(
    encoder.encode(sse('meta', { mode: 'deepseek', model: AGENT_MODEL })),
  );
  controller.enqueue(encoder.encode(sse('status', { text: '正在调用模型' })));

  const upstream = await fetch(`${AGENT_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: AGENT_MODEL,
      stream: true,
      temperature: 0.4,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    throw new Error(`模型请求失败（${upstream.status}）`);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const line = block
        .split('\n')
        .map((item) => item.trim())
        .find((item) => item.startsWith('data:'));
      if (!line) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;

      let chunk: UpstreamChunk;
      try {
        chunk = JSON.parse(payload) as UpstreamChunk;
      } catch {
        continue;
      }

      const delta = chunk.choices?.[0]?.delta?.content;
      if (delta) {
        full += delta;
        controller.enqueue(encoder.encode(sse('delta', { delta })));
      }
    }
  }

  if (full.trim()) {
    controller.enqueue(
      encoder.encode(
        sse('node', {
          node: {
            type: 'agent',
            title: `研究助理：${user.replace(/\s+/g, ' ').slice(0, 20)}`,
            content: full.slice(0, 600),
          },
        }),
      ),
    );
  }

  controller.enqueue(encoder.encode(sse('done', { mode: 'deepseek' })));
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

  const body = (await request.json()) as AgentBody;
  const canvasId = body.canvasId;
  const message = String(body.message ?? '').trim();
  const refIds = Array.isArray(body.refs) ? body.refs.slice(0, 8) : [];

  if (!canvasId || !message) {
    return Response.json({ error: '缺少 canvasId 或 message' }, { status: 400 });
  }

  const { data: canvas } = await supabase
    .from('canvases')
    .select('id, space_id')
    .eq('id', canvasId)
    .maybeSingle();

  if (!canvas) return Response.json({ error: '画布不存在' }, { status: 404 });

  const { data: space } = await supabase
    .from('spaces')
    .select('project_id')
    .eq('id', canvas.space_id)
    .maybeSingle();

  if (!space) return Response.json({ error: '空间不存在' }, { status: 404 });

  if (body.projectId && body.projectId !== space.project_id) {
    return Response.json({ error: '项目与画布不匹配' }, { status: 403 });
  }

  const { data: member } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', space.project_id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!member) return Response.json({ error: '你不是该项目成员' }, { status: 403 });

  const state = await loadCanvasState(supabase, canvasId).catch(() => null);
  if (!state) {
    return Response.json({ error: '画布上下文读取失败' }, { status: 502 });
  }

  const nodes = Object.values(state.nodes).sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  const refs = nodes.filter((node) => refIds.includes(node.id));

  const system = buildSystemPrompt(nodes, refs);
  const userPrompt = [
    `用户问题：${message}`,
    refs.length ? `请优先依据被引用的 ${refs.length} 个节点回答。` : '',
    '输出纯文本，先判断，再依据，最后下一步。',
  ]
    .filter(Boolean)
    .join('\n\n');

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      void (async () => {
        try {
          if (hasModelKey) {
            try {
              await streamModel(controller, system, userPrompt);
            } catch {
              await streamMock(controller, message, refs, nodes.length, '真实模型不可用，已切换本地示例');
            }
          } else {
            await streamMock(controller, message, refs, nodes.length);
          }
        } catch {
          try {
            controller.enqueue(
              encoder.encode(sse('error', { message: '生成中断，请重试。' })),
            );
          } catch {
            // 连接已断开，忽略
          }
        } finally {
          try {
            controller.close();
          } catch {
            // 已关闭
          }
        }
      })();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
