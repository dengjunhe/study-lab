import Link from 'next/link';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link className="logo" href="/" aria-label="StudyLab 首页">
      <span className="logo__mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="26" height="26" fill="none">
          <path d="M6 24V9.5L16 4l10 5.5V24" stroke="currentColor" strokeWidth="1.6" />
          <path d="M11 24v-9h10v9" stroke="currentColor" strokeWidth="1.6" />
          <path d="M4 24h24" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="16" cy="11" r="1.6" fill="currentColor" />
        </svg>
      </span>
      {!compact && (
        <span className="logo__text">
          <b>StudyLab</b>
          <i>共研</i>
        </span>
      )}
    </Link>
  );
}
