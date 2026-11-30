export type GuideMode = 'ai' | 'mixed' | 'fixed';

export interface GuideQuestion {
  text: string;
  hint: string;
}

export interface ResearchQuestion {
  title: string;
  content: string;
}

export interface GuideProposal {
  title: string;
  description: string;
  questions: ResearchQuestion[];
  materials: string[];
  method: string;
  risks: string;
}

export const GUIDE_DIMENSIONS = [
  {
    label: '对象',
    text: '你想研究的具体人群或对象是谁？',
    hint: '越具体越好，例如「本校大二本科生」而不是「大学生」。',
  },
  {
    label: '现象',
    text: '你观察到的具体现象或困扰是什么？',
    hint: '写你真实看到的事，不需要先有结论。',
  },
  {
    label: '资料',
    text: '你手上已有或能拿到的资料有哪些？',
    hint: '问卷、访谈、公开数据、课程材料都算。',
  },
  {
    label: '产出',
    text: '最终要交什么？报告、问卷、作品还是答辩？',
    hint: '写清交付形式和篇幅，后面分工才不跑偏。',
  },
  {
    label: '约束',
    text: '时间与条件上的硬约束是什么？',
    hint: '截止日、人手、能否拿到数据，都写上来。',
  },
] as const;

export const FALLBACK_MATERIALS = [
  '近五年 CSSCI 期刊综述',
  '公开统计数据与年鉴',
  '校内问卷或访谈记录',
  '学院公开的报告与政策文件',
];

export const INTEREST_MIN = 8;
export const INTEREST_MAX = 120;
export const ANSWER_MAX = 300;
export const MATERIALS_MAX = 8;
export const QUESTIONS_MAX = 8;
export const LONG_TEXT_MAX = 1000;

/** 命中即视为具体文献线索，资料类型建议里不允许出现。 */
export const CITATION_LIKE = /https?:\/\/|doi\.org|10\.\d{4,}\/|\[[A-Z]+\]/i;

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

export function fallbackGuideQuestions(): GuideQuestion[] {
  return GUIDE_DIMENSIONS.map((item) => ({ text: item.text, hint: item.hint }));
}

/** 模型少给就补固定问题，多给就截断，始终返回 5 条。 */
export function normalizeGuideQuestions(raw: unknown): { questions: GuideQuestion[]; used: number } {
  const fallback = fallbackGuideQuestions();
  const list = Array.isArray(raw) ? raw : [];
  const picked: GuideQuestion[] = [];

  for (const item of list) {
    if (picked.length >= GUIDE_DIMENSIONS.length) break;
    const question = text((item as GuideQuestion)?.text, 200);
    if (!question) continue;
    picked.push({ text: question, hint: text((item as GuideQuestion)?.hint, 120) || fallback[picked.length].hint });
  }

  const used = picked.length;
  while (picked.length < GUIDE_DIMENSIONS.length) picked.push(fallback[picked.length]);
  return { questions: picked, used };
}

export function sanitizeMaterials(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : [];
  const kept: string[] = [];
  for (const item of list) {
    const value = text(item, 80);
    if (!value || CITATION_LIKE.test(value)) continue;
    if (kept.length >= MATERIALS_MAX) break;
    kept.push(value);
  }
  return kept.length > 0 ? kept : [...FALLBACK_MATERIALS];
}

/** 去掉代码围栏，按括号配平取首个 JSON 对象；失败返回 null 而不是抛错。 */
export function parseGuideResult(raw: string): unknown {
  const stripped = raw.replace(/```(?:json)?/gi, '').trim();
  const start = stripped.indexOf('{');
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < stripped.length; i += 1) {
    const char = stripped[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(stripped.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function fallbackProposal(interest: string, answers: string[]): GuideProposal {
  const core = interest.trim().slice(0, 40);
  const object = answers[0]?.trim().slice(0, 40) ?? '';
  const phenomenon = answers[1]?.trim().slice(0, 40) ?? '';
  const output = answers[3]?.trim().slice(0, 60) ?? '';

  // 跳过对象或现象时退回兴趣本身成句，不留「目标对象 / 该现象」这类占位词。
  const focus = phenomenon || core;
  const scope = object ? `${object}中，` : '';

  const questions: ResearchQuestion[] = [
    {
      title: `${scope}「${focus}」的现状与分布如何？`.slice(0, 200),
      content: '先把现象本身描述清楚，明确样本范围与统计口径，再谈原因。',
    },
    {
      title: `哪些可观测因素与「${focus}」相关？`.slice(0, 200),
      content: '列出候选因素并说明如何测量。相关不等于因果，需要主动找反例。',
    },
    {
      title: '现有资料能支持到什么强度的判断？',
      content: '区分描述性证据与因果证据，明确还缺哪一类资料才够下结论。',
    },
  ];

  return {
    title: `${core}：现状、机制与可行路径`.slice(0, 60),
    description: `围绕「${core}」展开，先收窄对象与现象，再确定可获取的资料与交付形式。${output ? `最终交付：${output}。` : ''}`.slice(0, 400),
    questions,
    materials: [...FALLBACK_MATERIALS],
    method: '先用小样本访谈或问卷把现状描述清楚，再挑 2-3 个可观测因素做对照比较；每一步把资料来源与样本范围记到画布上，方便队友复核。',
    risks: '便利抽样与自选择会放大偏差；时间与数据获取受限，可能只够支撑相关性结论。先声明结论强度，再主动找反例补齐。',
  };
}

export function parseProposal(raw: unknown): GuideProposal | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const title = text(source.title, 60);
  if (title.length < 2) return null;

  const rawQuestions = Array.isArray(source.questions) ? source.questions : [];
  const questions: ResearchQuestion[] = [];
  for (const item of rawQuestions) {
    if (questions.length >= QUESTIONS_MAX) break;
    const questionTitle = text((item as ResearchQuestion)?.title, 200);
    if (!questionTitle) continue;
    questions.push({
      title: questionTitle,
      content: text((item as ResearchQuestion)?.content, LONG_TEXT_MAX),
    });
  }
  if (questions.length === 0) return null;

  return {
    title,
    description: text(source.description, 400),
    questions,
    materials: sanitizeMaterials(source.materials),
    method: text(source.method, LONG_TEXT_MAX) || '待团队补充',
    risks: text(source.risks, LONG_TEXT_MAX) || '待团队补充',
  };
}

export interface SeedPlan {
  questions: ResearchQuestion[];
  materials: string[];
  method: string;
  risks: string;
}

export function parsePlan(raw: unknown): { ok: true; plan: SeedPlan } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: '提案数据不合法，请重新定题。' };
  const source = raw as Record<string, unknown>;

  const rawQuestions = Array.isArray(source.questions) ? source.questions : [];
  if (rawQuestions.length < 1 || rawQuestions.length > QUESTIONS_MAX) {
    return { ok: false, error: `研究问题需 1-${QUESTIONS_MAX} 条。` };
  }
  const questions: ResearchQuestion[] = [];
  for (const item of rawQuestions) {
    const title = text((item as ResearchQuestion)?.title, 200);
    const content = text((item as ResearchQuestion)?.content, LONG_TEXT_MAX);
    if (!title) return { ok: false, error: '研究问题标题不能为空。' };
    questions.push({ title, content });
  }

  const rawMaterials = Array.isArray(source.materials) ? source.materials : [];
  if (rawMaterials.length > MATERIALS_MAX) {
    return { ok: false, error: `资料类型建议不超过 ${MATERIALS_MAX} 条。` };
  }
  // 隐藏表单可以绕过 /api/flow/guide，这里必须再过滤一次文献线索。
  const materials = rawMaterials
    .map((item) => text(item, 80))
    .filter((item) => item && !CITATION_LIKE.test(item));

  const method = text(source.method, LONG_TEXT_MAX + 1);
  const risks = text(source.risks, LONG_TEXT_MAX + 1);
  if (method.length > LONG_TEXT_MAX || risks.length > LONG_TEXT_MAX) {
    return { ok: false, error: `方法与风险各不超过 ${LONG_TEXT_MAX} 字。` };
  }

  return { ok: true, plan: { questions, materials, method, risks } };
}

const MATERIAL_RULE = [
  'materials 只能写「资料类型」，例如「近五年 CSSCI 综述」「公开统计数据」「校内问卷记录」。',
  '严禁输出任何具体论文标题、作者、年份、DOI、URL 或 [J]/[D] 之类文献标识。',
].join('\n');

export function buildGuidePrompt(
  phase: 'questions' | 'proposal',
  interest: string,
  answers: string[] = [],
): { system: string; user: string } {
  const system = [
    '你是 StudyLab 的定题向导，帮高校学生把一句话兴趣收窄成可执行的课题。',
    '只输出一个 JSON 对象，不要代码围栏，不要任何解释文字。',
    '不得编造文献、数据、作者、DOI 或 URL。不确定的内容写「待团队补充」。',
    '全部使用中文。',
  ].join('\n');

  if (phase === 'questions') {
    return {
      system,
      user: [
        `学生的一句话兴趣：${interest}`,
        '请围绕 对象 / 现象 / 资料 / 产出 / 约束 这五个维度，各写一个追问。',
        '每个追问要贴合这句兴趣，不要泛泛而谈；hint 给一句不超过 40 字的示例提示。',
        '输出格式：{"questions":[{"text":"…","hint":"…"}]}，必须恰好 5 条，顺序对应上述五维。',
      ].join('\n\n'),
    };
  }

  const answered = GUIDE_DIMENSIONS.map(
    (dimension, index) => `${dimension.label}：${answers[index]?.trim() || '（跳过）'}`,
  ).join('\n');

  return {
    system: `${system}\n${MATERIAL_RULE}`,
    user: [
      `学生的一句话兴趣：${interest}`,
      `五维回答：\n${answered}`,
      '请给出一个课题提案。questions 是「研究问题」（不是上面那五个引导问题），1-8 条，每条含 title 与 content。',
      'method 与 risks 各不超过 1000 字；信息不足就写「待团队补充」，不要编造。',
      '输出格式：{"title":"2-60字","description":"≤400字","questions":[{"title":"…","content":"…"}],"materials":["资料类型"],"method":"…","risks":"…"}',
    ].join('\n\n'),
  };
}