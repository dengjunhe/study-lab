'use client';

import { useEffect, useState } from 'react';
import { NODE_META, type CanvasNode, type NodeSource } from '@/lib/canvas/types';
import { buildCitation, describeSource } from '@/lib/files/citation';

const EXCERPT_IN_NODE = 800;

interface ExtractResponse {
  status?: string;
  excerpt?: string;
  pageCount?: number | null;
  error?: string;
}

interface EditState {
  title: string;
  content: string;
  authors: string;
  year: string;
  doi: string;
  url: string;
}

export function NodeInspector({
  node,
  updateNode,
  removeNode,
  onClose,
}: {
  node: CanvasNode;
  updateNode: (id: string, patch: Partial<Omit<CanvasNode, 'id'>>) => void;
  removeNode: (id: string) => void;
  onClose: () => void;
}) {
  const source = node.source ?? null;
  const [edit, setEdit] = useState<EditState>({
    title: '',
    content: '',
    authors: '',
    year: '',
    doi: '',
    url: '',
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setEdit({
      title: node.title,
      content: node.content,
      authors: node.source?.authors ?? '',
      year: node.source?.year ?? '',
      doi: node.source?.doi ?? '',
      url: node.source?.url ?? '',
    });
    setNotice('');
    setCopied(false);
  }, [node.id]);

  const setField =
    (key: keyof EditState) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { value } = event.target;
      setEdit((current) => ({ ...current, [key]: value }));
      setCopied(false);
    };

  // 合并而不是替换，避免丢掉 fileId / name / mime / size / pageCount。
  const draftSource: NodeSource | null = source
    ? {
        ...source,
        authors: edit.authors.trim() || null,
        year: edit.year.trim() || null,
        doi: edit.doi.trim() || null,
        url: edit.url.trim() || null,
      }
    : null;

  const save = () => {
    const patch: Partial<Omit<CanvasNode, 'id'>> = {
      title: edit.title.trim() || '未命名节点',
      content: edit.content,
    };
    if (draftSource) patch.source = draftSource;
    updateNode(node.id, patch);
  };

  const copyCitation = async () => {
    if (!draftSource) return;
    try {
      await navigator.clipboard.writeText(buildCitation(draftSource, edit.title));
      setCopied(true);
      setNotice('');
    } catch {
      setNotice('复制失败，请手动选择文本复制');
    }
  };

  const reextract = async () => {
    if (!draftSource || busy) return;
    if (node.content.trim() && !window.confirm('重新解析会覆盖当前正文，确定？')) return;

    setBusy(true);
    setNotice('');
    try {
      const response = await fetch(`/api/files/${draftSource.fileId}/extract?force=1`, {
        method: 'POST',
      });
      const result = (await response.json().catch(() => null)) as ExtractResponse | null;

      if (!response.ok || !result) {
        throw new Error(result?.error ?? `解析失败（${response.status}）`);
      }

      const failed = result.status !== 'ready';
      const reason = result.error ?? '未知原因';
      const content = failed
        ? `解析失败：${reason}`
        : (result.excerpt ?? '').slice(0, EXCERPT_IN_NODE);

      updateNode(node.id, {
        content,
        source: { ...draftSource, pageCount: result.pageCount ?? null },
      });
      setEdit((current) => ({ ...current, content }));
      setNotice(failed ? `解析失败：${reason}` : '已重新解析');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '重新解析失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="inspector" onPointerDown={(event) => event.stopPropagation()}>
      <div className="inspector__head">
        <span>节点 · {NODE_META[node.type].label}</span>
        <span>{node.author ?? ''}</span>
      </div>

      <input value={edit.title} onChange={setField('title')} placeholder="标题" />
      <textarea
        value={edit.content}
        onChange={setField('content')}
        placeholder="内容、来源、判断…"
      />

      {draftSource && (
        <>
          <span className="muted" style={{ fontSize: 10.5 }}>
            {describeSource(draftSource)} · {draftSource.name}
          </span>
          <input value={edit.authors} onChange={setField('authors')} placeholder="作者（张三, 李四）" />
          <input value={edit.year} onChange={setField('year')} placeholder="出版年（2023）" />
          <input value={edit.doi} onChange={setField('doi')} placeholder="DOI（10.1000/xyz）" />
          <input value={edit.url} onChange={setField('url')} placeholder="URL（https://…）" />

          <div className="inspector__acts">
            <button type="button" className="mini-btn" onClick={() => void copyCitation()}>
              {copied ? '已复制' : '复制引用'}
            </button>
            <button
              type="button"
              className="mini-btn"
              onClick={() => void reextract()}
              disabled={busy}
              style={busy ? { opacity: 0.45 } : undefined}
            >
              {busy ? '解析中…' : '重新解析'}
            </button>
            <a
              className="mini-btn"
              href={`/api/files/${draftSource.fileId}/url?redirect=1`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                textDecoration: 'none',
                color: 'inherit',
              }}
            >
              打开原文件
            </a>
          </div>
        </>
      )}

      {notice && (
        <span className="muted" style={{ fontSize: 10.5 }}>
          {notice}
        </span>
      )}

      <div className="inspector__acts">
        <button type="button" className="mini-btn mini-btn--solid" onClick={save}>
          保存
        </button>
        <button
          type="button"
          className="mini-btn mini-btn--danger"
          onClick={() => {
            removeNode(node.id);
            onClose();
          }}
        >
          删除
        </button>
      </div>
    </div>
  );
}