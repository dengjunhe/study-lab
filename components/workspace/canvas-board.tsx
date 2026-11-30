'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EDGE_META,
  EVIDENCE_RELATIONS,
  EVIDENCE_SOURCE_TYPES,
  NODE_META,
  type CanvasNode,
  type EdgeRelation,
  type NodeType,
} from '@/lib/canvas/types';
import type { CanvasApi } from './use-canvas';
import { useMaterialUpload } from './use-material-upload';
import { NodeInspector } from './node-inspector';
import { describeSource } from '@/lib/files/citation';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

interface Point {
  x: number;
  y: number;
}

function cubicAt(t: number, p0: Point, p1: Point, p2: Point, p3: Point): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lengthSq = vx * vx + vy * vy;
  const t = lengthSq === 0 ? 0 : clamp(((p.x - a.x) * vx + (p.y - a.y) * vy) / lengthSq, 0, 1);
  return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
}

const NODE_BUTTONS: NodeType[] = ['note', 'material', 'finding', 'question'];

export function CanvasBoard({
  canvas,
  selected,
  setSelected,
  projectId,
  userId,
}: {
  canvas: CanvasApi;
  selected: string[];
  setSelected: React.Dispatch<React.SetStateAction<string[]>>;
  projectId: string;
  userId: string;
}) {
  const { nodes, edges, ready, addNode, updateNode, removeNode, createEdge, removeEdge, reportViewport } = canvas;
  const upload = useMaterialUpload(canvas, projectId, userId);

  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 70, y: 60, scale: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;

  const [panning, setPanning] = useState(false);
  const panRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  const [connectMode, setConnectMode] = useState(false);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [relation, setRelation] = useState<EdgeRelation>('supports');

  const dragRef = useRef<{
    id: string;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
    moved: boolean;
  } | null>(null);
  const dragOffsetRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [dragOffset, setDragOffset] = useState<{ id: string; dx: number; dy: number } | null>(null);

  const selectedNode = selected.length === 1 ? nodes.find((n) => n.id === selected[0]) ?? null : null;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const report = () =>
      reportViewport({ ...viewRef.current, width: el.clientWidth, height: el.clientHeight });
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [reportViewport]);

  useEffect(() => {
    reportViewport({ ...view, width: wrapRef.current?.clientWidth ?? 0, height: wrapRef.current?.clientHeight ?? 0 });
  }, [view, reportViewport]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const current = viewRef.current;
      const scale = clamp(current.scale * Math.exp(-event.deltaY * 0.0012), 0.3, 2);
      const wx = (px - current.x) / current.scale;
      const wy = (py - current.y) / current.scale;
      setView({ scale, x: px - wx * scale, y: py - wy * scale });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = (event.clientX - drag.sx) / viewRef.current.scale;
      const dy = (event.clientY - drag.sy) / viewRef.current.scale;
      if (!drag.moved && Math.hypot(event.clientX - drag.sx, event.clientY - drag.sy) > 3) {
        drag.moved = true;
      }
      if (!drag.moved) return;
      const next = { id: drag.id, dx, dy };
      dragOffsetRef.current = next;
      setDragOffset(next);
    };

    const onUp = () => {
      const drag = dragRef.current;
      dragRef.current = null;
      const offset = dragOffsetRef.current;
      dragOffsetRef.current = null;
      setDragOffset(null);
      if (drag?.moved && offset) {
        updateNode(drag.id, { x: drag.ox + offset.dx, y: drag.oy + offset.dy });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [updateNode]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConnectMode(false);
        setConnectFrom(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const onBackgroundPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (connectMode) {
      setConnectFrom(null);
      return;
    }
    const el = event.currentTarget;
    el.setPointerCapture(event.pointerId);
    panRef.current = { sx: event.clientX, sy: event.clientY, ox: view.x, oy: view.y };
    setPanning(true);
    setSelected([]);
  };

  const onBackgroundPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    if (!pan) return;
    setView((current) => ({
      ...current,
      x: pan.ox + (event.clientX - pan.sx),
      y: pan.oy + (event.clientY - pan.sy),
    }));
  };

  const stopPan = () => {
    panRef.current = null;
    setPanning(false);
  };

  const onNodePointerDown = (event: React.PointerEvent<HTMLDivElement>, node: CanvasNode) => {
    event.stopPropagation();
    if (event.button !== 0) return;

    if (connectMode) {
      if (!connectFrom) {
        setConnectFrom(node.id);
        return;
      }
      if (connectFrom !== node.id) {
        // 证据关系统一归一化为「资料/笔记 → 结论」，徽标只认入边。
        const fromNode = nodes.find((item) => item.id === connectFrom);
        const reverse =
          EVIDENCE_RELATIONS.includes(relation) &&
          fromNode?.type === 'finding' &&
          EVIDENCE_SOURCE_TYPES.includes(node.type);
        createEdge(reverse ? node.id : connectFrom, reverse ? connectFrom : node.id, relation);
        setConnectFrom(null);
      }
      return;
    }

    dragRef.current = {
      id: node.id,
      sx: event.clientX,
      sy: event.clientY,
      ox: node.x,
      oy: node.y,
      moved: false,
    };

    setSelected((current) => {
      if (event.shiftKey) {
        return current.includes(node.id)
          ? current.filter((id) => id !== node.id)
          : [...current, node.id];
      }
      return [node.id];
    });
  };

  const fitView = () => {
    const el = wrapRef.current;
    if (!el || nodes.length === 0) {
      setView({ x: 70, y: 60, scale: 1 });
      return;
    }
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y));
    const maxX = Math.max(...nodes.map((n) => n.x + n.w));
    const maxY = Math.max(...nodes.map((n) => n.y + n.h));
    const bw = Math.max(200, maxX - minX);
    const bh = Math.max(160, maxY - minY);
    const scale = clamp(Math.min((el.clientWidth - 180) / bw, (el.clientHeight - 160) / bh, 1.05), 0.3, 1.05);
    setView({
      scale,
      x: (el.clientWidth - bw * scale) / 2 - minX * scale,
      y: (el.clientHeight - bh * scale) / 2 - minY * scale,
    });
  };

  const fittedRef = useRef(false);
  useEffect(() => {
    if (!ready || fittedRef.current) return;
    fittedRef.current = true;
    if (nodes.length > 0) fitView();
  }, [ready, nodes.length]);

  const evidenced = useMemo(() => {
    const types = new Map(nodes.map((node) => [node.id, node.type]));
    const ids = new Set<string>();
    for (const edge of edges) {
      if (!EVIDENCE_RELATIONS.includes(edge.relation)) continue;
      const sourceType = types.get(edge.source);
      if (sourceType && EVIDENCE_SOURCE_TYPES.includes(sourceType)) ids.add(edge.target);
    }
    return ids;
  }, [edges, nodes]);

  const edgePaths = useMemo(() => {
    return edges
      .map((edge) => {
        const source = nodes.find((n) => n.id === edge.source);
        const target = nodes.find((n) => n.id === edge.target);
        if (!source || !target) return null;
        const ax = source.x + source.w;
        const ay = source.y + source.h / 2;
        const bx = target.x;
        const by = target.y + target.h / 2;
        const midX = (ax + bx) / 2;
        const d = `M ${ax} ${ay} C ${midX} ${ay}, ${midX} ${by}, ${bx} ${by}`;
        const p0 = { x: ax, y: ay };
        const p1 = { x: midX, y: ay };
        const p2 = { x: midX, y: by };
        const p3 = { x: bx, y: by };
        const samples: Point[] = [];
        for (let i = 0; i <= 10; i += 1) samples.push(cubicAt(i / 10, p0, p1, p2, p3));
        return {
          id: edge.id,
          d,
          samples,
          color: EDGE_META[edge.relation].color,
          label: EDGE_META[edge.relation].label,
          lx: (ax + bx) / 2,
          ly: (ay + by) / 2,
        };
      })
      .filter(Boolean) as {
      id: string;
      d: string;
      samples: Point[];
      color: string;
      label: string;
      lx: number;
      ly: number;
    }[];
  }, [edges, nodes]);

  const onBackgroundDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.node, .canvas-toolbar, .inspector, .canvas-hint, .canvas-empty')) return;
    const el = wrapRef.current;
    if (!el || edgePaths.length === 0) return;

    const rect = el.getBoundingClientRect();
    const point = {
      x: (event.clientX - rect.left - view.x) / view.scale,
      y: (event.clientY - rect.top - view.y) / view.scale,
    };

    let nearest: { id: string; distance: number } | null = null;
    for (const path of edgePaths) {
      for (let i = 0; i < path.samples.length - 1; i += 1) {
        const distance = distanceToSegment(point, path.samples[i], path.samples[i + 1]);
        if (!nearest || distance < nearest.distance) nearest = { id: path.id, distance };
      }
    }

    // 阈值换算到世界坐标，等价于恒定的 12 屏幕像素，缩放后手感一致。
    if (nearest && nearest.distance < 12 / view.scale && window.confirm('删除这条连线？')) {
      removeEdge(nearest.id);
    }
  };

  return (
    <div
      ref={wrapRef}
      className={`canvas-wrap ${panning ? 'is-panning' : ''} ${connectMode ? 'is-connecting' : ''}`}
      onPointerDown={onBackgroundPointerDown}
      onPointerMove={onBackgroundPointerMove}
      onPointerUp={stopPan}
      onPointerCancel={stopPan}
      onDoubleClick={onBackgroundDoubleClick}
    >
      <div className="canvas-toolbar" onPointerDown={(e) => e.stopPropagation()}>
        {NODE_BUTTONS.map((type) => (
          <button
            key={type}
            type="button"
            className="tool"
            onClick={() => {
              const node = addNode(type);
              setSelected([node.id]);
            }}
          >
            <span className="tool__dot" style={{ color: NODE_META[type].color }} />
            {NODE_META[type].label}
          </button>
        ))}

        <span className="toolbar-sep" />

        <button
          type="button"
          className="tool"
          onClick={upload.pick}
          disabled={upload.busy}
          style={upload.busy ? { opacity: 0.45 } : undefined}
          title="上传 PDF / DOCX / TXT，单文件不超过 20MB"
        >
          <span className="tool__dot" style={{ color: NODE_META.material.color }} />
          {upload.busy ? '上传中…' : '上传资料'}
        </button>
        <input
          ref={upload.inputRef}
          type="file"
          accept=".pdf,.docx,.txt"
          hidden
          onChange={upload.onFileChange}
        />

        <span className="toolbar-sep" />

        <button
          type="button"
          className={`tool ${connectMode ? 'is-on' : ''}`}
          onClick={() => {
            setConnectMode((v) => !v);
            setConnectFrom(null);
          }}
        >
          连线
        </button>
        <select
          className="toolbar-select"
          value={relation}
          onChange={(e) => setRelation(e.target.value as EdgeRelation)}
          aria-label="连线关系"
        >
          {(Object.keys(EDGE_META) as EdgeRelation[]).map((key) => (
            <option key={key} value={key}>
              {EDGE_META[key].label}
            </option>
          ))}
        </select>

        <span className="toolbar-sep" />

        <button type="button" className="tool" onClick={fitView}>
          适应
        </button>
        <button type="button" className="tool" onClick={() => setView({ x: 70, y: 60, scale: 1 })}>
          {Math.round(view.scale * 100)}%
        </button>
      </div>

      {!ready && (
        <div className="canvas-skel" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}

      <div
        className="canvas-world"
        style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` }}
      >
        <svg className="canvas-edges" aria-hidden="true">
          {edgePaths.map((edge) => (
            <g key={edge.id}>
              <path d={edge.d} stroke={edge.color} strokeWidth={1.4} fill="none" strokeDasharray="5 4" />
              <text className="edge-label" x={edge.lx} y={edge.ly - 4} textAnchor="middle">
                {edge.label}
              </text>
            </g>
          ))}
        </svg>

        {nodes.map((node) => {
          const offset = dragOffset?.id === node.id ? dragOffset : null;
          const isSelected = selected.includes(node.id);
          const isSource = connectFrom === node.id;
          return (
            <div
              key={node.id}
              className={[
                'node',
                `node--${node.type}`,
                isSelected ? 'is-selected' : '',
                offset ? 'is-dragging' : '',
                isSource ? 'is-target' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                left: node.x + (offset?.dx ?? 0),
                top: node.y + (offset?.dy ?? 0),
                width: node.w,
                height: node.h,
                zIndex: node.z,
              }}
              onPointerDown={(event) => onNodePointerDown(event, node)}
            >
              <div className="node__head">
                <span className="node__type">{NODE_META[node.type].label}</span>
                {node.type === 'material' && node.source && (
                  <span className="node__author">{describeSource(node.source)}</span>
                )}
                {node.type === 'finding' && !evidenced.has(node.id) && (
                  <span
                    className="node__author"
                    style={{ color: 'var(--danger)', borderColor: 'rgba(163, 58, 47, 0.35)' }}
                  >
                    未连接证据
                  </span>
                )}
                {node.author && <span className="node__author">{node.author}</span>}
              </div>
              <h3>{node.title}</h3>
              {node.content && <p>{node.content}</p>}
            </div>
          );
        })}
      </div>

      {ready && nodes.length === 0 && (
        <div className="canvas-empty">
          <div>
            <b>这张画布还是空的</b>
            <p>
              先用左上角放下「资料」和「问题」，再用「连线」标出它们的关系。
              队友打开同一链接时，会实时看到这些节点。
            </p>
          </div>
        </div>
      )}

      {connectMode && (
        <div className="canvas-hint">
          {connectFrom ? '再点一个节点完成连线 · Esc 取消' : '连线模式：先点起点，再点终点'}
        </div>
      )}

      {!connectMode && (
        <div className="canvas-hint">
          {upload.error
            ? `资料上传：${upload.error}`
            : '拖动空白平移 · 滚轮缩放 · 拖动节点调整位置 · Shift 多选 · 双击连线附近删除'}
        </div>
      )}

      {selectedNode && (
        <NodeInspector
          node={selectedNode}
          updateNode={updateNode}
          removeNode={removeNode}
          onClose={() => setSelected([])}
        />
      )}
    </div>
  );
}
