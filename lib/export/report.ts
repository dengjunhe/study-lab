import { Document, HeadingLevel, LineRuleType, Paragraph, TextRun, convertInchesToTwip } from 'docx';
import {
  EVIDENCE_RELATIONS,
  EVIDENCE_SOURCE_TYPES,
  type CanvasEdge,
  type CanvasNode,
  type NodeSource,
} from '@/lib/canvas/types';
import { buildCitation } from '@/lib/files/citation';

export interface ReportInput {
  projectName: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  exportedAt: Date;
}

const byLayoutOrder = (a: CanvasNode, b: CanvasNode) => (a.z ?? 0) - (b.z ?? 0);

const BODY_FONT = { ascii: 'Times New Roman', hAnsi: 'Times New Roman', eastAsia: '宋体' };
const HEAD_FONT = { ascii: 'Arial', hAnsi: 'Arial', eastAsia: '黑体' };

const DOCUMENT_STYLES = {
  default: {
    document: {
      run: { font: BODY_FONT, size: 24 },
      paragraph: { spacing: { line: 360, lineRule: LineRuleType.AUTO } },
    },
    title: { run: { font: HEAD_FONT, size: 36, bold: true } },
    heading1: { run: { font: HEAD_FONT, size: 28, bold: true } },
  },
};

const PAGE_MARGIN = {
  top: convertInchesToTwip(1),
  right: convertInchesToTwip(1),
  bottom: convertInchesToTwip(1),
  left: convertInchesToTwip(1),
};

const section = (children: Paragraph[]) => ({
  properties: { page: { margin: PAGE_MARGIN } },
  children,
});

const body = (text: string) => new Paragraph({ text });

const bold = (text: string) => new Paragraph({ children: [new TextRun({ text, bold: true })] });

const heading = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_1 });

function yearKey(year?: string | null): number | null {
  const matched = /^\d{4}/.exec((year ?? '').trim());
  return matched ? Number(matched[0]) : null;
}

/** 证据只认资料与笔记的入边，与画布徽标同一口径。 */
function evidenceSources(
  findingId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): CanvasNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const seen = new Set<string>();
  const sources: CanvasNode[] = [];
  for (const edge of edges) {
    if (edge.target !== findingId) continue;
    if (!EVIDENCE_RELATIONS.includes(edge.relation)) continue;
    const source = byId.get(edge.source);
    if (!source || !EVIDENCE_SOURCE_TYPES.includes(source.type)) continue;
    if (seen.has(source.id)) continue;
    seen.add(source.id);
    sources.push(source);
  }
  return sources;
}

function hasCounterExample(findingId: string, nodes: CanvasNode[], edges: CanvasEdge[]): boolean {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return edges.some((edge) => {
    if (edge.target !== findingId || edge.relation !== 'challenges') return false;
    const source = byId.get(edge.source);
    return !!source && EVIDENCE_SOURCE_TYPES.includes(source.type);
  });
}

export function buildReport({ projectName, nodes, edges, exportedAt }: ReportInput): Document {
  const ordered = [...nodes].sort(byLayoutOrder);
  const title = new Paragraph({
    text: `${projectName} · 开题报告（提纲）`,
    heading: HeadingLevel.TITLE,
  });

  if (ordered.length === 0) {
    return new Document({
      styles: DOCUMENT_STYLES,
      sections: [section([title, body('当前画布暂无内容')])],
    });
  }

  const children: Paragraph[] = [title];

  const questions = ordered.filter((node) => node.type === 'question');
  children.push(heading('一、研究问题'));
  if (questions.length === 0) {
    children.push(body('尚未提炼研究问题'));
  } else {
    for (const node of questions) {
      children.push(bold(node.title));
      if (node.content.trim()) children.push(body(node.content));
    }
  }

  const findings = ordered.filter((node) => node.type === 'finding');
  children.push(heading('二、证据综述'));
  children.push(body('证据仅统计资料与笔记节点，AI 产出不计为证据。'));
  if (findings.length === 0) {
    children.push(body('尚未形成结论'));
  } else {
    for (const node of findings) {
      const suffix = hasCounterExample(node.id, ordered, edges) ? '（存在反例）' : '';
      children.push(bold(`${node.title}${suffix}`));
      if (node.content.trim()) children.push(body(node.content));
      const sources = evidenceSources(node.id, ordered, edges);
      children.push(
        body(
          sources.length
            ? `证据来源：${sources.map((item) => item.title).join('；')}`
            : '尚未连接证据',
        ),
      );
    }
  }

  children.push(heading('三、方法与分工'), body('待团队补充'));
  children.push(heading('四、进度安排'), body('待团队补充'));

  const byFileId = new Map<string, { node: CanvasNode; source: NodeSource }>();
  for (const node of ordered) {
    if (node.type !== 'material' || !node.source) continue;
    if (!byFileId.has(node.source.fileId)) byFileId.set(node.source.fileId, { node, source: node.source });
  }
  const references = [...byFileId.values()].sort((a, b) => {
    const ya = yearKey(a.source.year);
    const yb = yearKey(b.source.year);
    if (ya === null && yb !== null) return 1;
    if (yb === null && ya !== null) return -1;
    if (ya !== null && yb !== null && ya !== yb) return yb - ya;
    return a.node.title.localeCompare(b.node.title, 'zh-Hans-CN');
  });

  if (references.length > 0) {
    children.push(heading('参考文献'));
    references.forEach((item, index) => {
      children.push(
        body(`[${index + 1}] ${buildCitation(item.source, item.node.title, exportedAt)}`),
      );
    });
  }

  return new Document({ styles: DOCUMENT_STYLES, sections: [section(children)] });
}