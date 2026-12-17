import { AlertTriangle, CloudOff, Loader2, MapPinOff, ShieldAlert } from 'lucide-react'

export type StateKind = 'loading' | 'empty' | 'unavailable' | 'partial' | 'permission-denied'

const STATE_CONFIG: Record<
  StateKind,
  { icon: typeof Loader2; title: string; toneClass: string }
> = {
  loading: {
    icon: Loader2,
    title: 'Loading visibility data',
    toneClass: 'text-[var(--text-secondary)]',
  },
  empty: {
    icon: CloudOff,
    title: 'No route or observations selected',
    toneClass: 'text-[var(--text-secondary)]',
  },
  unavailable: {
    icon: AlertTriangle,
    title: 'Provider unavailable',
    toneClass: 'text-[var(--vis-low)]',
  },
  partial: {
    icon: MapPinOff,
    title: 'Partial forecast coverage',
    toneClass: 'text-[var(--vis-reduced)]',
  },
  'permission-denied': {
    icon: ShieldAlert,
    title: 'Sign-in or consent required',
    toneClass: 'text-[var(--vis-reduced)]',
  },
}

export function StateNotice({
  kind,
  message,
}: {
  kind: StateKind
  message: string
}) {
  const cfg = STATE_CONFIG[kind]
  const Icon = cfg.icon
  return (
    <div
      role={kind === 'unavailable' ? 'alert' : 'status'}
      className="flex items-start gap-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs"
    >
      <Icon
        className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.toneClass} ${kind === 'loading' ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      <div>
        <p className="font-medium text-[var(--text-primary)]">{cfg.title}</p>
        <p className="mt-0.5 text-[var(--text-secondary)]">{message}</p>
      </div>
    </div>
  )
}

