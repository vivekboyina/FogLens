import { AlertCircle, CheckCircle2, Eye } from 'lucide-react'
import { VisibilityBadge } from './ui/Badge'
import { StateNotice } from './ui/StateNotice'

export function DesignSystemPreview() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <section className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
          FogLens Design System
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Restrained, map-first editorial interface for winter visibility planning.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Semantic Visibility Scale
        </h2>
        <div className="flex flex-wrap gap-2">
          <VisibilityBadge
            tone="clear"
            label="Clear (>=1000 m)"
            icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
          />
          <VisibilityBadge
            tone="reduced"
            label="Reduced (200-499 m)"
            icon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
          />
          <VisibilityBadge
            tone="low"
            label="Low (<200 m)"
            icon={<AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}
          />
          <VisibilityBadge tone="neutral" label="Missing / Unverified" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Palette Tokens
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { name: 'Canvas', varName: '--bg-canvas' },
            { name: 'Surface', varName: '--bg-surface' },
            { name: 'Primary Ink', varName: '--text-primary' },
            { name: 'Accent Mint', varName: '--accent-mint' },
          ].map((token) => (
            <div
              key={token.name}
              className="flex items-center gap-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5"
            >
              <span
                className="h-6 w-6 shrink-0 rounded border border-[var(--border-hairline)]"
                style={{ backgroundColor: `var(${token.varName})` }}
              />
              <div className="text-xs">
                <p className="font-medium text-[var(--text-primary)]">{token.name}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">{token.varName}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          System States
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <StateNotice kind="loading" message="Fetching route geometry and hourly visibility..." />
          <StateNotice kind="empty" message="Select origin and destination to compare windows." />
          <StateNotice kind="partial" message="Forecast coverage is 67% (<80% threshold); ranking withheld." />
          <StateNotice kind="unavailable" message="Routing provider timed out. Retry shortly." />
          <StateNotice kind="permission-denied" message="Sign in and confirm stationary/passenger status to report." />
        </div>
      </section>
    </div>
  )
}

