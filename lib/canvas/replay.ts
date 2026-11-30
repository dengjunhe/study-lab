import type { SupabaseClient } from '@supabase/supabase-js';
import { applyOp, EMPTY_STATE } from './reducer';
import type { CanvasOpPayload, CanvasState } from './types';

export class CanvasReplayError extends Error {
  readonly code = 'CANVAS_CONTEXT_READ_FAILED';

  constructor(message: string) {
    super(message);
    this.name = 'CanvasReplayError';
  }
}

/** 从操作日志回放出当前画布状态（服务端 Agent 上下文也走这里，避免两套真相）。 */
export async function loadCanvasState(
  supabase: SupabaseClient,
  canvasId: string,
): Promise<CanvasState> {
  const { data, error } = await supabase
    .from('canvas_ops')
    .select('seq, payload')
    .eq('canvas_id', canvasId)
    .order('seq', { ascending: true });

  // 读失败不能当成空画布，否则模型会基于「没有节点」编造上下文。
  if (error) throw new CanvasReplayError(error.message);
  if (!data) return EMPTY_STATE;

  return data.reduce<CanvasState>(
    (state, row) => applyOp(state, row.payload as CanvasOpPayload),
    EMPTY_STATE,
  );
}
