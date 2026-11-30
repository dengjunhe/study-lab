'use client';

import { useState } from 'react';

export function InviteCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      className="badge badge--accent"
      title="复制邀请码"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        } catch {
          window.prompt('复制邀请码给队友', code);
        }
      }}
    >
      邀请码 {code} {copied ? '✓ 已复制' : '⧉'}
    </button>
  );
}
