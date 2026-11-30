export type NodeType = 'note' | 'material' | 'finding' | 'question' | 'artifact' | 'agent';

export type EdgeRelation = 'supports' | 'challenges' | 'derived_from' | 'depends_on' | 'related';

export const EVIDENCE_RELATIONS: EdgeRelation[] = ['supports', 'challenges', 'derived_from'];

/** AI 产出不计为证据，画布徽标与导出报告共用这一份口径。 */
export const EVIDENCE_SOURCE_TYPES: NodeType[] = ['material', 'note'];

export interface NodeSource {
  fileId: string;
  name: string;
  mime: string;
  size: number;
  pageCount?: number | null;
  authors?: string | null;
  year?: string | null;
  doi?: string | null;
  url?: string | null;
}

export interface CanvasNode {
  id: string;
  type: NodeType;
  title: string;
  content: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  source?: NodeSource | null;
  author?: string | null;
  createdAt?: string;
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  relation: EdgeRelation;
}

export type CanvasOpPayload =
  | { op: 'node.create'; node: CanvasNode }
  | { op: 'node.update'; id: string; patch: Partial<Omit<CanvasNode, 'id'>> }
  | { op: 'node.delete'; id: string }
  | { op: 'edge.create'; edge: CanvasEdge }
  | { op: 'edge.delete'; id: string };

export interface CanvasOpRow {
  seq: number;
  canvas_id: string;
  actor_id: string;
  op_id: string;
  payload: CanvasOpPayload;
  created_at: string;
}

export interface CanvasState {
  nodes: Record<string, CanvasNode>;
  edges: Record<string, CanvasEdge>;
}

export interface ProjectRow {
  id: string;
  name: string;
  description: string;
  category: string;
  created_at: string;
  updated_at: string;
}

export interface ProfileRow {
  id: string;
  display_name: string;
  school: string | null;
  major: string | null;
  skills: string[] | null;
}

export const NODE_META: Record<
  NodeType,
  { label: string; hint: string; color: string; w: number; h: number }
> = {
  note: { label: '笔记', hint: '随手记录，不必完整', color: '#8a7a5c', w: 320, h: 180 },
  material: { label: '资料', hint: '文献、数据、链接、文件', color: '#2b4a8b', w: 330, h: 200 },
  finding: { label: '结论', hint: '可被证据支持的判断', color: '#1f5f5b', w: 330, h: 190 },
  question: { label: '问题', hint: '还没想清楚的地方', color: '#b23a2f', w: 320, h: 170 },
  artifact: { label: '成果', hint: '开题、综述、汇报材料', color: '#7a3f8f', w: 340, h: 210 },
  agent: { label: 'AI 产出', hint: 'Agent 写回的中间结果', color: '#0e7490', w: 330, h: 200 },
};

export const EDGE_META: Record<EdgeRelation, { label: string; color: string }> = {
  supports: { label: '支持', color: '#1f5f5b' },
  challenges: { label: '反驳', color: '#b23a2f' },
  derived_from: { label: '来源', color: '#2b4a8b' },
  depends_on: { label: '依赖', color: '#8a6d1f' },
  related: { label: '相关', color: '#8a8378' },
};
