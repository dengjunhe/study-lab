'use client';

import { useEffect, useRef, useState } from 'react';
import type { NodeType } from '@/lib/canvas/types';
import type { CanvasApi } from './use-canvas';

interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status?: string;
  streaming?: boolean;
  failed?: boolean;
}

const SUGGESTS = [
  '把我选中的资料整理成三条可验证的结论',
  '这些结论之间有没有互相矛盾的地方？',
  '基于当前画布，给我一份开题报告的提纲',
  '我还缺哪些证据？下一步该找什么资料？',
];

export function AgentPanel({
  canvas,
  selected,
  projectId,
  canvasId,
}: {
  canvas: CanvasApi;
  selected: string[];
  projectId: string;
  canvasId: string;
}) {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const refNodes = canvas.nodes.filter((node) => selected.includes(node.id));

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const patchLast = (patch: Partial<AgentMessage>) =>
    setMessages((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i >= 0; i -= 1) {
        if (next[i].role === 'assistant') {
          next[i] = { ...next[i], ...patch };
          break;
        }
      }
      return next;
    });

  const appendDelta = (text: string) =>
    setMessages((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i >= 0; i -= 1) {
        if (next[i].role === 'assistant') {
          next[i] = { ...next[i], content: next[i].content + text };
          break;
        }
      }
      return next;
    });

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || busy) return;

    setInput('');
    setError('');
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: 'user', content: text },
      {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: '',
        streaming: true,
        status: '正在读取画布上下文',
      },
    ]);

    try {
      const response = await fetch('/api/agent/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ canvasId, projectId, message: text, refs: selected }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `请求失败（${response.status}）`);
      }
      if (!response.body) throw new Error('当前浏览器不支持流式响应');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          let event = 'message';
          let dataLine = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) event = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
          }
          if (!dataLine) continue;

          let data: Record<string, unknown>;
          try {
            data = JSON.parse(dataLine) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (event === 'meta') {
            setMode(data.mode === 'mock' ? 'Mock 模式' : String(data.model ?? 'DeepSeek'));
            patchLast({ status: '正在生成' });
          } else if (event === 'status') {
            patchLast({ status: String(data.text ?? '') });
          } else if (event === 'delta' && typeof data.delta === 'string') {
            appendDelta(data.delta);
          } else if (event === 'node' && data.node) {
            const node = data.node as { type?: NodeType; title?: string; content?: string };
            canvas.addNode(node.type ?? 'finding', {
              title: node.title || '研究助理小结',
              content: node.content || '',
              author: 'AI',
            });
          } else if (event === 'error') {
            throw new Error(String(data.message ?? '模型返回错误'));
          }
        }
      }

      patchLast({ streaming: false, status: undefined });
    } catch (sendError) {
      const message = sendError instanceof Error ? sendError.message : '请求失败';
      setError(message);
      patchLast({ streaming: false, status: undefined, failed: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="agent">
      <div className="agent__head">
        <span className="agent__avatar">研</span>
        <div>
          <b>研究助理</b>
          <span>读取画布 · 结论写回共享空间</span>
        </div>
        <span className="agent__mode">{mode || 'AGENT'}</span>
      </div>

      <div className="agent__refs">
        {refNodes.length === 0 ? (
          <span className="muted">在画布上选中节点，Agent 会优先读取它们（可 Shift 多选）</span>
        ) : (
          refNodes.map((node) => (
            <span key={node.id} className="ref-chip">
              @{node.title}
            </span>
          ))
        )}
      </div>

      <div className="agent__msgs" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="agent__empty">
            <b>先给 AI 一个具体任务</b>
            <p>
              它不会替你决定研究问题，但可以帮你把资料变成可检验的结论，并把结果写回这张画布。
            </p>
            <div className="suggests">
              {SUGGESTS.map((text) => (
                <button key={text} type="button" className="suggest" onClick={() => void send(text)}>
                  {text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={`msg ${message.role === 'user' ? 'msg--user' : ''}`}>
              <div className="msg__body">
                <div className="msg__role">{message.role === 'user' ? '你' : 'AGENT'}</div>
                {message.status && (
                  <div className="msg__status">
                    <i />
                    {message.status}
                  </div>
                )}
                <div className="msg__text">
                  {message.content || (message.streaming ? '…' : '（没有返回内容）')}
                </div>
                {message.failed && (
                  <div className="agent__error">这次没有完成。检查 DEEPSEEK_API_KEY 或稍后重试。</div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="agent__composer">
        {error && <div className="agent__error">{error}</div>}
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
          placeholder="例如：把选中的两份资料整理成三条结论，并标出证据来源。"
        />
        <div className="agent__composer-foot">
          <span>Enter 发送 · Shift + Enter 换行</span>
          <button
            type="button"
            className="btn btn--solid"
            style={{ height: 30, padding: '0 14px', fontSize: 12 }}
            onClick={() => void send()}
            disabled={busy || !input.trim()}
          >
            {busy ? '生成中…' : '发送'}
          </button>
        </div>
      </div>
    </aside>
  );
}
