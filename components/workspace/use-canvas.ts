'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { applyOp, buildNode, EMPTY_STATE } from '@/lib/canvas/reducer';
import type {
  CanvasEdge,
  CanvasNode,
  CanvasOpPayload,
  CanvasState,
  EdgeRelation,
  NodeType,
} from '@/lib/canvas/types';

export interface Viewport {
  x: number;
  y: number;
  scale: number;
  width: number;
  height: number;
}

export interface CanvasApi {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  ready: boolean;
  error: string;
  presence: number;
  addNode: (type: NodeType, patch?: Partial<CanvasNode>) => CanvasNode;
  updateNode: (id: string, patch: Partial<Omit<CanvasNode, 'id'>>) => void;
  removeNode: (id: string) => void;
  createEdge: (source: string, target: string, relation: EdgeRelation) => void;
  removeEdge: (id: string) => void;
  reportViewport: (viewport: Viewport) => void;
  resync: () => Promise<void>;
}

/**
 * 画布数据层：加载 op log → 回放 → 订阅 INSERT。
 * 所有写操作都先本地乐观应用，再落一条 canvas_ops；服务端 Realtime 会把同一条 op 广播给其他人。
 */
export function useCanvas(canvasId: string, userId: string, displayName: string): CanvasApi {
  const supabase = useMemo(() => createClient(), []);
  const [state, setState] = useState<CanvasState>(EMPTY_STATE);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [presence, setPresence] = useState(1);

  const viewportRef = useRef<Viewport>({ x: 0, y: 0, scale: 1, width: 1000, height: 700 });
  const lastSeqRef = useRef(0);

  const resync = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('canvas_ops')
      .select('seq, payload')
      .eq('canvas_id', canvasId)
      .order('seq', { ascending: true });

    if (loadError) {
      setError(`画布加载失败：${loadError.message}`);
      return;
    }

    let next = EMPTY_STATE;
    for (const row of data ?? []) {
      next = applyOp(next, row.payload as CanvasOpPayload);
    }
    lastSeqRef.current = data?.length ? Number(data[data.length - 1].seq) : 0;
    setState(next);
  }, [canvasId, supabase]);

  useEffect(() => {
    let disposed = false;
    let channel: RealtimeChannel | null = null;

    async function boot() {
      await resync();
      if (disposed) return;
      setReady(true);

      const nextChannel = supabase.channel(`canvas:${canvasId}`, {
        config: { presence: { key: userId } },
      });
      channel = nextChannel;

      nextChannel
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'canvas_ops',
            filter: `canvas_id=eq.${canvasId}`,
          },
          (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
            const row = payload.new as { seq: number; payload: CanvasOpPayload };
            const seq = Number(row.seq);
            if (!seq || seq <= lastSeqRef.current) return;
            lastSeqRef.current = seq;
            setState((prev) => applyOp(prev, row.payload));
          },
        )
        .on('presence', { event: 'sync' }, () => {
          setPresence(Math.max(1, Object.keys(nextChannel.presenceState()).length));
        })
        .subscribe((status: string) => {
          if (status === 'SUBSCRIBED') {
            void nextChannel.track({ name: displayName, at: Date.now() });
          }
        });
    }

    void boot();

    return () => {
      disposed = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [canvasId, displayName, resync, supabase, userId]);

  const commit = useCallback(
    async (payload: CanvasOpPayload) => {
      const opId = crypto.randomUUID();
      setState((prev) => applyOp(prev, payload));

      const { error: insertError } = await supabase.from('canvas_ops').insert({
        canvas_id: canvasId,
        actor_id: userId,
        op_id: opId,
        payload,
      });

      if (insertError) {
        setError(`保存失败：${insertError.message}`);
        await resync();
      }
    },
    [canvasId, resync, supabase, userId],
  );

  const addNode = useCallback(
    (type: NodeType, patch: Partial<CanvasNode> = {}) => {
      const vp = viewportRef.current;
      const x = Math.round((vp.width / 2 - vp.x) / vp.scale - 160);
      const y = Math.round((vp.height / 2 - vp.y) / vp.scale - 90);
      const node = buildNode(type, x, y, { author: displayName, ...patch });
      void commit({ op: 'node.create', node });
      return node;
    },
    [commit, displayName],
  );

  const updateNode = useCallback(
    (id: string, patch: Partial<Omit<CanvasNode, 'id'>>) => {
      void commit({ op: 'node.update', id, patch });
    },
    [commit],
  );

  const removeNode = useCallback(
    (id: string) => {
      void commit({ op: 'node.delete', id });
    },
    [commit],
  );

  const createEdge = useCallback(
    (source: string, target: string, relation: EdgeRelation) => {
      void commit({
        op: 'edge.create',
        edge: { id: crypto.randomUUID(), source, target, relation },
      });
    },
    [commit],
  );

  const removeEdge = useCallback(
    (id: string) => {
      void commit({ op: 'edge.delete', id });
    },
    [commit],
  );

  const reportViewport = useCallback((viewport: Viewport) => {
    viewportRef.current = viewport;
  }, []);

  return {
    nodes: Object.values(state.nodes).sort((a, b) => (a.z ?? 0) - (b.z ?? 0)),
    edges: Object.values(state.edges),
    ready,
    error,
    presence,
    addNode,
    updateNode,
    removeNode,
    createEdge,
    removeEdge,
    reportViewport,
    resync,
  };
}
