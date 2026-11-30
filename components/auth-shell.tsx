import { Logo } from '@/components/logo';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="auth">
      <aside className="auth__aside">
        <Logo />
        <div className="auth__quote">
          <blockquote>
            「一个人的想法可以成为起点，
            <br />
            但不必成为终点。」
          </blockquote>
          <p>
            StudyLab 把选题、资料、队友和 AI 的产出放进同一张共享画布。
            你不需要一开始就想清楚所有细节。
          </p>
        </div>
        <p className="auth__meta">STUDYHACK · LEARNING &amp; RESEARCH</p>
      </aside>

      <main className="auth__main">
        <div className="auth__card">
          <div className="auth__brand">
            <Logo compact />
          </div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
          {children}
          <p className="auth__switch">{footer}</p>
        </div>
      </main>
    </div>
  );
}
