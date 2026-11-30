'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AgentPanel } from './agent-panel';
import { CanvasBoard } from './canvas-board';
import { InviteCode } from './invite-code';
import { useCanvas } from './use-canvas';

const CATEGORY_LABEL: Record<string, string> = {
  general: '通用课题',
  coursework: '课程大作业',
  competition: '学科竞赛',
  research: '科研训练',
};

export function Workspace({
  project,
  canvasId,
  userId,
  displayName,
  inviteCode,
  seedFailed,
}: {
  project: { id: string; name: string; category: string };
  canvasId: string;
  userId: string;
  displayName: string;
  inviteCode: string;
  seedFailed?: boolean;
}) {
  const canvas = useCanvas(canvasId, userId, displayName);
  const [selected, setSelected] = useState<string[]>([]);

  return (
    <div className="workspace">
      <header className="ws-head">
        <Link className="logo" href="/app" title="返回我的课题">
          <span className="logo__mark" aria-hidden="true" style={{ width: 30, height: 30 }}>
            <svg viewBox="0 0 32 32" width="20" height="20" fill="none">
              <path d="M6 24V9.5L16 4l10 5.5V24" stroke="currentColor" strokeWidth="1.8" />
              <path d="M11 24v-9h10v9" stroke="currentColor" strokeWidth="1.8" />
              <path d="M4 24h24" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </span>
        </Link>

        <div className="ws-head__crumb">
          <Link href="/app">我的课题</Link>
          <span>/</span>
          <b>{project.name}</b>
          <span className="badge">{CATEGORY_LABEL[project.category] ?? '课题'}</span>
        </div>

        <div className="ws-head__meta">
          {seedFailed && (
            <span className="badge badge--accent">项目已创建，但初始画布生成失败</span>
          )}
          {!canvas.ready && <span className="badge">画布加载中…</span>}
          {canvas.error && (
            <span className="badge badge--accent" title={canvas.error}>
              同步异常
            </span>
          )}
          <span className="badge badge--teal">● {canvas.presence} 人在线</span>
          <a
            className="mini-btn"
            href={`/api/export/docx?projectId=${encodeURIComponent(project.id)}&canvasId=${encodeURIComponent(canvasId)}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              textDecoration: 'none',
              color: 'inherit',
            }}
          >
            导出开题报告
          </a>
          <InviteCode code={inviteCode} />
          <span className="avatar" style={{ width: 26, height: 26, fontSize: 11 }} title={displayName}>
            {displayName.slice(0, 1)}
          </span>
        </div>
      </header>

      <div className="ws-body">
        <CanvasBoard
          canvas={canvas}
          selected={selected}
          setSelected={setSelected}
          projectId={project.id}
          userId={userId}
        />
        <AgentPanel canvas={canvas} selected={selected} projectId={project.id} canvasId={canvasId} />
      </div>
    </div>
  );
}
