'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

const QUICK_IDEAS = ['短视频与大学生注意力', '课程作业选题方法', '竞赛团队分工协作'];

const DRAFT_KEY = 'studylab:interest-draft';

export function HeroComposer() {
  const router = useRouter();
  const [value, setValue] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const draft = value.trim();
    if (draft) sessionStorage.setItem(DRAFT_KEY, draft);
    router.push('/register?next=/app');
  };

  return (
    <form className="hero-composer" onSubmit={submit}>
      <div className="hero-composer__head">
        <span className="hero-composer__label">一句话定题</span>
        <span className="hero-composer__badge">5 轮追问</span>
      </div>
      <input
        className="hero-composer__input"
        placeholder="说出你想研究的课题，例如：短视频对大学生注意力的影响"
        aria-label="一句话课题草稿"
        maxLength={120}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <div className="hero-composer__foot">
        <span className="hero-composer__hint">兴趣 → 问题 → 证据 → 开题</span>
        <button className="btn btn--solid" type="submit">
          开始定题<span aria-hidden="true">→</span>
        </button>
      </div>
      <div className="hero-composer__quick">
        <span>试试：</span>
        {QUICK_IDEAS.map((idea) => (
          <button key={idea} type="button" className="quick-chip" onClick={() => setValue(idea)}>
            {idea}
          </button>
        ))}
      </div>
    </form>
  );
}
