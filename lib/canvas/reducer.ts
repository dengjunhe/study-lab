import type { CanvasOpPayload, CanvasState, CanvasNode, NodeType } from './types';
import { NODE_META } from './types';

/** 所有画布变更都经过同一个 reducer：乐观更新、实时回放、服务端组装上下文三处共用。 */
export function applyOp(state: CanvasState, payload: CanvasOpPayload): CanvasState {
  switch (payload.op) {
    case 'node.create': {
      const node = payload.node;
      return {
        nodes: { ...state.nodes, [node.id]: node },
        edges: state.edges,
      };
    }
    case 'node.update': {
      const current = state.nodes[payload.id];
      if (!current) return state;
      return {
        nodes: { ...state.nodes, [payload.id]: { ...current, ...payload.patch } },
        edges: state.edges,
      };
    }
    case 'node.delete': {
      if (!state.nodes[payload.id]) return state;
      const nodes = { ...state.nodes };
      delete nodes[payload.id];
      const edges = Object.fromEntries(
        Object.entries(state.edges).filter(
          ([, edge]) => edge.source !== payload.id && edge.target !== payload.id,
        ),
      );
      return { nodes, edges };
    }
    case 'edge.create': {
      return {
        nodes: state.nodes,
        edges: { ...state.edges, [payload.edge.id]: payload.edge },
      };
    }
    case 'edge.delete': {
      if (!state.edges[payload.id]) return state;
      const edges = { ...state.edges };
      delete edges[payload.id];
      return { nodes: state.nodes, edges };
    }
    default:
      return state;
  }
}

export const EMPTY_STATE: CanvasState = { nodes: {}, edges: {} };

export function buildNode(
  type: NodeType,
  x: number,
  y: number,
  patch: Partial<CanvasNode> = {},
): CanvasNode {
  const meta = NODE_META[type];
  return {
    id: crypto.randomUUID(),
    type,
    title: meta.label,
    content: '',
    x,
    y,
    w: meta.w,
    h: meta.h,
    // CSS z-index 上限约 2.1e9；用秒级时间戳，避免 Date.now() 溢出被浏览器截断
    z: Math.floor(Date.now() / 1000),
    ...patch,
  };
}
