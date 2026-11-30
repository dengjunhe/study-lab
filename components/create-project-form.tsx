'use client';

import { useActionState, useState } from 'react';
import {
  createProjectAction,
  createProjectFromPlanAction,
  type CreateProjectState,
} from '@/app/app/actions';
import {
  ANSWER_MAX,
  GUIDE_DIMENSIONS,
  INTEREST_MAX,
  INTEREST_MIN,
  type GuideMode,
  type GuideProposal,
  type GuideQuestion,
} from '@/lib/flow/guide';

const initial: CreateProjectState = {};

const TEMPLATES = [
  {
    label: '课程大作业',
    name: '《传播学概论》期末大作业',
    description: '围绕一个真实的校园议题，完成 8000 字研究报告与 8 分钟课堂汇报。',
    category: 'coursework',
  },
  {
    label: '学科竞赛',
    name: '挑战杯 · 乡村振兴调研',
    description: '从选题、调研设计到答辩材料的完整备赛空间，需要 3 名跨专业队友。',
    category: 'competition',
  },
  {
    label: '科研训练',
    name: '大创：大学生科研参与意愿研究',
    description: '梳理文献、提出假设、设计问卷，最终形成可提交的开题报告。',
    category: 'research',
  },
];

const CATEGORY_OPTIONS = [
  { value: 'general', label: '通用课题' },
  { value: 'coursework', label: '课程大作业' },
  { value: 'competition', label: '学科竞赛' },
  { value: 'research', label: '科研训练' },
];

const MODE_LABEL: Record<GuideMode, string> = {
  ai: 'AI 定制',
  mixed: 'AI + 模板补全',
  fixed: '固定模板',
};

function ModeBadge({ mode }: { mode: GuideMode }) {
  return (
    <span className={mode === 'fixed' ? 'badge' : 'badge badge--teal'}>{MODE_LABEL[mode]}</span>
  );
}

export function CreateProjectForm() {
  const [state, formAction, pending] = useActionState(createProjectAction, initial);
  const [planState, planFormAction, planPending] = useActionState(
    createProjectFromPlanAction,
    initial,
  );

  const [mode, setMode] = useState<'guide' | 'direct'>('guide');
  const [stage, setStage] = useState<'interest' | 'asking' | 'preview'>('interest');
  const [interest, setInterest] = useState('');
  const [questions, setQuestions] = useState<GuideQuestion[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState('');
  const [guideMode, setGuideMode] = useState<GuideMode>('fixed');
  const [proposalMode, setProposalMode] = useState<GuideMode>('fixed');
  const [proposal, setProposal] = useState<GuideProposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('general');

  const callGuide = async (body: Record<string, unknown>) => {
    const response = await fetch('/api/flow/guide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      throw new Error(result?.error ?? `请求失败（${response.status}）`);
    }
    return result;
  };

  const startGuide = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await callGuide({ phase: 'questions', interest: interest.trim() });
      setQuestions(result.questions as GuideQuestion[]);
      setGuideMode(result.mode as GuideMode);
      setAnswers([]);
      setStep(0);
      setDraft('');
      setStage('asking');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '定题请求失败');
    } finally {
      setBusy(false);
    }
  };

  const requestProposal = async (collected: string[]) => {
    setBusy(true);
    setError('');
    try {
      const result = await callGuide({
        phase: 'proposal',
        interest: interest.trim(),
        answers: collected,
      });
      const next = result.proposal as GuideProposal;
      setProposal(next);
      setProposalMode(result.mode as GuideMode);
      setName(next.title);
      setDescription(next.description);
      setStage('preview');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '生成提案失败');
    } finally {
      setBusy(false);
    }
  };

  const advance = async (answer: string) => {
    const collected = [...answers, answer];
    setAnswers(collected);
    setDraft('');
    if (collected.length >= GUIDE_DIMENSIONS.length) {
      await requestProposal(collected);
      return;
    }
    setStep(collected.length);
  };

  const skipRest = async () => {
    const collected = [...answers];
    while (collected.length < GUIDE_DIMENSIONS.length) collected.push('');
    setAnswers(collected);
    setDraft('');
    await requestProposal(collected);
  };

  const restart = () => {
    setStage('interest');
    setProposal(null);
    setAnswers([]);
    setStep(0);
    setDraft('');
    setError('');
  };

  const switchMode = (next: 'guide' | 'direct') => {
    setMode(next);
    setError('');
  };

  const interestTooShort = interest.trim().length < INTEREST_MIN;
  const answeredCount = answers.filter((item) => item.trim()).length;

  return (
    <div>
      <div className="template-row" style={{ marginTop: 0, marginBottom: 14 }}>
        <button
          type="button"
          className={`tool ${mode === 'guide' ? 'is-on' : ''}`}
          onClick={() => switchMode('guide')}
        >
          一句话定题（推荐）
        </button>
        <button
          type="button"
          className={`tool ${mode === 'direct' ? 'is-on' : ''}`}
          onClick={() => switchMode('direct')}
        >
          直接创建
        </button>
      </div>

      {mode === 'direct' && (
        <form action={formAction}>
          {state.error && <p className="form-error">{state.error}</p>}

          <div className="field">
            <label htmlFor="project-name">课题名称</label>
            <input
              id="project-name"
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：大创 —— 大学生科研参与意愿研究"
              maxLength={60}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="project-desc">一句话说明</label>
            <textarea
              id="project-desc"
              name="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="要解决什么问题、最终交付什么，写清楚这两点就够了。"
              maxLength={400}
            />
          </div>

          <div className="field">
            <label htmlFor="project-category">类型</label>
            <select
              id="project-category"
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="template-row">
            {TEMPLATES.map((t) => (
              <button
                key={t.label}
                type="button"
                className="template-chip"
                onClick={() => {
                  setName(t.name);
                  setDescription(t.description);
                  setCategory(t.category);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            className="btn btn--solid"
            type="submit"
            disabled={pending}
            style={{ width: '100%', marginTop: 16 }}
          >
            {pending ? '正在创建空间…' : '创建课题与画布'}
          </button>
          <p className="muted" style={{ fontSize: 11, marginTop: 8 }}>
            创建后自动生成「默认空间 + 一张无限画布」，可直接邀请队友。
          </p>
        </form>
      )}

      {mode === 'guide' && (
        <div>
          {error && <p className="form-error">{error}</p>}

          {stage === 'interest' && (
            <div>
              <div className="field">
                <label htmlFor="guide-interest">一句话兴趣</label>
                <textarea
                  id="guide-interest"
                  value={interest}
                  onChange={(e) => setInterest(e.target.value)}
                  placeholder="例如：导师支持度对本科生科研坚持的影响"
                  maxLength={INTEREST_MAX}
                />
              </div>
              <p className="muted" style={{ fontSize: 11 }}>
                {INTEREST_MIN}-{INTEREST_MAX} 字。先写兴趣，不用先想好题目。
              </p>
              <button
                className="btn btn--solid"
                type="button"
                disabled={busy || interestTooShort}
                style={{ width: '100%', marginTop: 12 }}
                onClick={() => void startGuide()}
              >
                {busy ? '正在准备追问…' : '开始定题'}
              </button>
            </div>
          )}

          {stage === 'asking' && questions.length > 0 && (
            <div>
              <div className="template-row" style={{ marginTop: 0 }}>
                <span className="badge">
                  第 {step + 1} / {GUIDE_DIMENSIONS.length} 问 · {GUIDE_DIMENSIONS[step].label}
                </span>
                <ModeBadge mode={guideMode} />
              </div>

              <div className="field" style={{ marginTop: 12 }}>
                <label htmlFor="guide-answer">{questions[step].text}</label>
                <textarea
                  id="guide-answer"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={questions[step].hint}
                  maxLength={ANSWER_MAX}
                />
              </div>
              <p className="muted" style={{ fontSize: 11 }}>
                {questions[step].hint}
              </p>

              <div className="template-row">
                <button
                  className="btn btn--solid"
                  type="button"
                  disabled={busy}
                  onClick={() => void advance(draft.trim())}
                >
                  {busy ? '处理中…' : step === GUIDE_DIMENSIONS.length - 1 ? '生成提案' : '下一问'}
                </button>
                <button
                  className="btn btn--ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => void advance('')}
                >
                  跳过这一问
                </button>
                <button
                  className="btn btn--ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => void skipRest()}
                >
                  跳过剩余
                </button>
              </div>

              {guideMode === 'mixed' && (
                <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
                  部分问题由固定模板补全。
                </p>
              )}
              {guideMode === 'fixed' && (
                <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
                  当前为固定模板，未调用模型。
                </p>
              )}
            </div>
          )}

          {stage === 'preview' && proposal && (
            <form action={planFormAction}>
              {planState.error && <p className="form-error">{planState.error}</p>}

              <div className="template-row" style={{ marginTop: 0 }}>
                <ModeBadge mode={proposalMode} />
                <button className="tool" type="button" onClick={restart}>
                  重新定题
                </button>
              </div>

              {answeredCount < 2 && (
                <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
                  你跳过了较多问题，提案会比较通用；可点「重新定题」补充对象与现象。
                </p>
              )}

              <input
                type="hidden"
                name="plan"
                value={JSON.stringify({
                  questions: proposal.questions,
                  materials: proposal.materials,
                  method: proposal.method,
                  risks: proposal.risks,
                })}
              />

              <div className="field" style={{ marginTop: 12 }}>
                <label htmlFor="plan-name">课题名称</label>
                <input
                  id="plan-name"
                  name="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="plan-desc">一句话说明</label>
                <textarea
                  id="plan-desc"
                  name="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={400}
                />
              </div>

              <div className="field">
                <label htmlFor="plan-category">类型</label>
                <select
                  id="plan-category"
                  name="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {CATEGORY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
                研究问题（{proposal.questions.length} 条，将生成问题节点）
              </p>
              {proposal.questions.map((question, index) => (
                <p key={index} className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                  {index + 1}. {question.title}
                  {question.content ? ` — ${question.content}` : ''}
                </p>
              ))}

              <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
                资料类型建议（仅为资料类型建议，非真实文献）
              </p>
              {proposal.materials.map((item, index) => (
                <p key={index} className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                  {index + 1}. {item}
                </p>
              ))}

              <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
                方法：{proposal.method}
              </p>
              <p className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                风险：{proposal.risks}
              </p>

              {proposalMode === 'fixed' && (
                <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
                  当前为固定模板，未调用模型。
                </p>
              )}

              <button
                className="btn btn--solid"
                type="submit"
                disabled={planPending}
                style={{ width: '100%', marginTop: 16 }}
              >
                {planPending ? '正在创建空间…' : '创建课题与画布'}
              </button>
              <p className="muted" style={{ fontSize: 11, marginTop: 8 }}>
                提案只是种子：研究问题变成问题节点，资料类型与方法风险各生成一张笔记。
              </p>
            </form>
          )}
        </div>
      )}
    </div>
  );
}