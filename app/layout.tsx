import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'StudyLab · 共研 — 让课题长出队伍和成果',
  description:
    '面向高校学习与科研场景的共创工作台：从一个模糊兴趣出发，组织资料、证据与队友，让 AI 的产出进入团队共享画布。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
