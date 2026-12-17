import type { ReactNode } from 'react'

export type VisibilityTone = 'clear' | 'reduced' | 'low' | 'neutral'

const TONE_STYLES: Record<VisibilityTone, string> = {
  clear: 'border-[var(--vis-clear)]/35 bg-[var(--vis-clear)]/10 text-[var(--vis-clear)]',
  reduced: 'border-[var(--vis-reduced)]/35 bg-[var(--vis-reduced)]/10 text-[var(--vis-reduced)]',
  low: 'border-[var(--vis-low)]/35 bg-[var(--vis-low)]/10 text-[var(--vis-low)]',
  neutral: 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
}

export function VisibilityBadge({
  tone,
  label,
  icon,
}: {
  tone: VisibilityTone
  label: string
  icon?: ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium tabular-nums ${TONE_STYLES[tone]}`}
    >
      {icon}
      <span>{label}</span>
    </span>
  )
}

