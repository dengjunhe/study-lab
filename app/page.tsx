import Link from 'next/link';
import { Logo } from '@/components/logo';
import { HeroComposer } from '@/components/hero-composer';
import { isSupabaseConfigured } from '@/lib/env';

const steps = [
  {
    n: '01',
    title: '把兴趣说清楚',
    body: '一句话描述你想研究什么。五轮追问帮你把「感兴趣」变成可执行的问题、对象与交付形式。',
  },
  {
    n: '02',
    title: '让资料变成证据',
    body: '文献、数据、访谈、截图都落到同一张画布。每条结论必须连回它的来源。',
  },
  {
    n: '03',
    title: '队友看得见进度',
    body: '项目、成员、任务与画布在同一空间。两个人打开同一链接，看到同一张实时画布。',
  },
  {
    n: '04',
    title: 'AI 的产出留在团队里',
    body: 'Agent 读取被 @ 的资料，把结论写回共享画布，而不是停在某个人的聊天窗口。',
  },
];

const capabilities = [
  {
    tag: 'EVIDENCE',
    title: '证据链画布',
    body: '笔记、资料、结论、问题、成果五种节点；支持 / 反驳 / 来源 / 依赖四种关系。结论不再是拍脑袋。',
  },
  {
    tag: 'AGENT',
    title: '可交接的 Agent',
    body: '流式输出、引用画布节点、把回答一键变成节点。换个人打开，成果还在原地。',
  },
  {
    tag: 'HANDOFF',
    title: '从过程到交付',
    body: '开题报告、文献综述、答辩提纲都从同一张画布生长出来，减少「重新整理一遍」的损耗。',
  },
];

// 能力卡的线性小图：28 × 28，1.5px 描边，只用 currentColor。
const CAP_ICONS: Record<string, React.ReactNode> = {
  EVIDENCE: (
    <>
      <rect x="2.75" y="4" width="9.5" height="12" />
      <path d="M5 8h5M5 11h3.5" />
      <rect x="15.75" y="12" width="9.5" height="12" />
      <path d="M18 16h5M18 19h3.5" />
      <path d="M12.25 10.5c2.5 0 1 8 3.5 8" strokeDasharray="2 2" />
    </>
  ),
  AGENT: (
    <>
      <path d="M3 4.5h15v11h-8l-4 3.5v-3.5H3z" />
      <path d="M6 8h9M6 11h6" />
      <path d="M18.5 13c1 3 2.5 4.5 5.5 6" />
      <path d="M24.3 16.6l-.3 2.4-2.3-.5" />
      <rect x="17" y="20" width="8" height="6" rx="1" />
    </>
  ),
  HANDOFF: (
    <>
      <rect x="3" y="6.5" width="6" height="6" />
      <rect x="3" y="15.5" width="6" height="6" />
      <path d="M11 14h4M13 12l2 2-2 2" />
      <path d="M17 4.5h5.5l3 3V23.5H17z" />
      <path d="M22.5 4.5v3h3" />
      <path d="M19.5 12h4M19.5 15h4M19.5 18h2.5" />
    </>
  ),
};

export default function LandingPage() {
  return (
    <div className="landing">
      <header className="landing__nav">
        <Logo />
        <nav className="landing__links">
          <a href="#flow">怎么用</a>
          <a href="#capability">核心能力</a>
          <Link href="/join">加入课题</Link>
        </nav>
        <div className="landing__actions">
          {isSupabaseConfigured ? (
            <>
              <Link className="btn btn--ghost" href="/login">
                登录
              </Link>
              <Link className="btn btn--solid" href="/register">
                开始使用
              </Link>
            </>
          ) : (
            <Link className="btn btn--solid" href="/app">
              配置并启动
            </Link>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero__copy">
            <p className="eyebrow">
              <span className="eyebrow__dot" />
              STUDYHACK · 学习科研
            </p>
            <h1>
              让一个模糊的课题，
              <br />
              长成一支能交付的
              <em>队伍</em>。
            </h1>
            <p className="hero__lead">
              课程大作业、学科竞赛、科研训练，最难的不是写，而是<strong>选题、找资料、分工、把过程留下来</strong>。
              StudyLab 把这三件事放进同一张共享画布，让 AI 的产出成为团队的公共资产。
            </p>
            <div className="hero__cta">
              <Link className="btn btn--ghost btn--lg" href={isSupabaseConfigured ? '/register' : '/app'}>
                创建第一个课题
              </Link>
              <Link className="hero__link" href="/join">
                用邀请码加入队友
              </Link>
            </div>
            <p className="hero__note">桌面端 Chrome / Edge 体验最佳 · 支持双账号实时协作</p>
          </div>

          <div className="hero__side">
            <HeroComposer />
          </div>
        </section>

        <section className="canvas-preview" aria-hidden="true">
          <div className="stage__world">
            <svg className="stage-lines" viewBox="0 0 1200 430" fill="none">
              <path d="M312 100C366 100 430 128 492 150" stroke="#1f5f5b" strokeWidth="1.4" strokeDasharray="5 4" />
              <text className="stage-line-label" x="400" y="112" textAnchor="middle">
                支持
              </text>
              <path d="M312 300C372 300 432 190 492 168" stroke="#b23a2f" strokeWidth="1.4" strokeDasharray="5 4" />
              <text className="stage-line-label" x="400" y="258" textAnchor="middle">
                反驳
              </text>
              <path d="M792 168C824 176 840 236 876 278" stroke="#2b4a8b" strokeWidth="1.4" strokeDasharray="5 4" />
              <text className="stage-line-label" x="833" y="212" textAnchor="middle">
                来源
              </text>
            </svg>
            <div className="stage-card stage-card--material">
              <span className="stage-card__tag">资料 · 文献</span>
              <b>大学生科研训练参与意愿的影响因素</b>
              <i>CNKI · 2024 · 12 篇</i>
            </div>
            <div className="stage-card stage-card--finding">
              <span className="stage-card__tag">结论</span>
              <b>导师支持度比资源投入更显著</b>
              <i>支持来源：3 篇实证研究</i>
            </div>
            <div className="stage-card stage-card--question">
              <span className="stage-card__tag">问题</span>
              <b>样本只覆盖双一流院校，是否可外推？</b>
            </div>
            <div className="stage-card stage-card--agent">
              <span className="stage-card__tag">AI 产出</span>
              <b>研究助理 · 已写回画布</b>
              <i>《开题报告提纲 v1》</i>
            </div>
          </div>
          <span className="stage-presence">2 人在线</span>
        </section>

        <section className="flow" id="flow">
          <div className="section-head">
            <p className="eyebrow">HOW IT WORKS</p>
            <h2>从一句话，到一份能交的成果</h2>
          </div>
          <ol className="flow__list">
            {steps.map((s) => (
              <li key={s.n}>
                <span className="flow__n">{s.n}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="capability" id="capability">
          <div className="section-head">
            <p className="eyebrow">WHY IT HOLDS</p>
            <h2>不是又一个 AI 对话框</h2>
          </div>
          <div className="capability__grid">
            {capabilities.map((c) => (
              <article key={c.tag} className="cap-card">
                <svg
                  className="cap-card__icon"
                  viewBox="0 0 28 28"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {CAP_ICONS[c.tag]}
                </svg>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
                <span className="cap-card__tag">{c.tag}</span>
              </article>
            ))}
          </div>
        </section>

        <section className="proof">
          <div>
            <p className="eyebrow">UNDER THE HOOD</p>
            <h2>真实的多账号协作，不是录屏</h2>
            <p>
              项目 / 空间 / 画布三层隔离，操作日志 + 顺序号保证断线后可补偿；Agent 走后端 SSE 流，
              密钥不进入浏览器。评委可以现场开两个窗口验证。
            </p>
          </div>
          <dl className="proof__stats">
            <div>
              <dt>3 层</dt>
              <dd>项目 → 空间 → 画布隔离</dd>
            </div>
            <div>
              <dt>5 种</dt>
              <dd>证据关系可追溯</dd>
            </div>
            <div>
              <dt>SSE</dt>
              <dd>流式输出与断线补偿</dd>
            </div>
          </dl>
        </section>
      </main>

      <footer className="landing__footer">
        <Logo />
        <p>StudyLab · 共研 — 学习科研赛道的课题共创工作台</p>
        <p className="muted">Next.js · Supabase · SSE</p>
      </footer>
    </div>
  );
}
