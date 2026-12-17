export function FogLensLogo({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="26"
          height="26"
          rx="6"
          stroke="var(--border-hairline)"
          strokeWidth="1.5"
          fill="var(--bg-surface)"
        />
        <path
          d="M6 12.5C8.5 9.5 11.5 8 14 8C16.5 8 19.5 9.5 22 12.5"
          stroke="var(--accent-mint)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <line x1="6" y1="16" x2="22" y2="16" stroke="var(--text-primary)" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="8.5" y1="19.5" x2="19.5" y2="19.5" stroke="var(--text-secondary)" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <div className="leading-none">
        <span className="font-display text-sm font-bold tracking-tight text-[var(--text-primary)]">
          FogLens
        </span>
        <span className="ml-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
          Visibility
        </span>
      </div>
    </div>
  )
}

