'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { CanvasApi } from './use-canvas';

const MAX_SIZE = 20 * 1024 * 1024;
const BUCKET = 'materials';
const EXCERPT_IN_NODE = 800;

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
};

interface ExtractResponse {
  status?: string;
  excerpt?: string;
  pageCount?: number | null;
  error?: string;
}

/**
 * 资料入库：直传私有桶 → 登记 files → 服务端解析 → 通过 addNode 写回画布。
 * 节点写入仍然只有 canvas_ops 一个入口。
 */
export function useMaterialUpload(canvas: CanvasApi, projectId: string, userId: string) {
  const supabase = useMemo(() => createClient(), []);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = useCallback(() => {
    if (!busy) inputRef.current?.click();
  }, [busy]);

  const onFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file || busy) return;

      const ext = file.name.toLowerCase().split('.').pop() ?? '';
      const mime = MIME_BY_EXT[ext];

      if (!mime) {
        setError('只支持 PDF / DOCX / TXT');
        return;
      }
      if (file.size === 0) {
        setError('这个文件是空的');
        return;
      }
      if (file.size > MAX_SIZE) {
        setError('单文件不超过 20MB');
        return;
      }

      setBusy(true);
      setError('');

      try {
        const path = `${projectId}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, { contentType: mime, upsert: false });

        if (uploadError) throw new Error(`上传失败：${uploadError.message}`);

        const { data: row, error: insertError } = await supabase
          .from('files')
          .insert({
            project_id: projectId,
            uploader_id: userId,
            name: file.name,
            mime,
            size: file.size,
            storage_path: path,
          })
          .select('id')
          .single();

        if (insertError || !row) {
          throw new Error(`资料登记失败：${insertError?.message ?? '未知错误'}`);
        }

        const fileId = row.id as string;
        const response = await fetch(`/api/files/${fileId}/extract`, { method: 'POST' });
        const result = (await response.json().catch(() => null)) as ExtractResponse | null;

        if (!response.ok || !result) {
          throw new Error(result?.error ?? `解析失败（${response.status}）`);
        }

        const failed = result.status !== 'ready';
        const reason = result.error ?? '未知原因';

        canvas.addNode('material', {
          title: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || '未命名资料',
          content: failed ? `解析失败：${reason}` : (result.excerpt ?? '').slice(0, EXCERPT_IN_NODE),
          source: {
            fileId,
            name: file.name,
            mime,
            size: file.size,
            pageCount: result.pageCount ?? null,
          },
        });

        if (failed) setError(`解析失败：${reason}`);
      } catch (uploadFailure) {
        setError(uploadFailure instanceof Error ? uploadFailure.message : '上传失败');
      } finally {
        setBusy(false);
      }
    },
    [busy, canvas, projectId, supabase, userId],
  );

  return { inputRef, busy, error, pick, onFileChange };
}