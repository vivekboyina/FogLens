import { Layers, Map, MessageSquarePlus, Moon, Palette, Sun } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FogLensLogo } from './Logo'

export type AppView = 'planner' | 'report' | 'design-system'

export function AppShell({
  view,
  onViewChange,
  sidebar,
  mapCanvas,
  reportView,
  designSystemView,
}: {
  view: AppView
  onViewChange: (v: AppView) => void
  sidebar: ReactNode
  mapCanvas: ReactNode
  reportView: ReactNode
  designSystemView: ReactNode
}) {
  const [dark, setDark] = useState(false)
  const [mobileSheetOpen, setMobileSheetOpen] = useState(true)

  const toggleTheme = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4">
        <FogLensLogo />
        <nav aria-label="Primary" className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onViewChange('planner')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              view === 'planner'
                ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Map className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Planner</span>
          </button>
          <button
            type="button"
            onClick={() => onViewChange('report')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              view === 'report'
                ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Report</span>
          </button>
          <button
            type="button"
            onClick={() => onViewChange('design-system')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              view === 'design-system'
                ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Design System</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </nav>
      </header>

      {view === 'design-system' ? (
        <main className="flex-1 overflow-y-auto p-6">{designSystemView}</main>
      ) : view === 'report' ? (
        <main className="flex-1 overflow-y-auto p-6">{reportView}</main>
      ) : (
        <div className="relative flex flex-1 overflow-hidden">
          <aside className="hidden w-96 shrink-0 overflow-y-auto border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 md:block">
            {sidebar}
          </aside>

          <main className="relative flex-1 overflow-hidden">{mapCanvas}</main>

          {/* Mobile collapsible bottom sheet */}
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] md:hidden">
            <button
              type="button"
              onClick={() => setMobileSheetOpen(!mobileSheetOpen)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[var(--accent-mint)]" aria-hidden="true" />
                Trip &amp; Visibility Controls
              </span>
              <span className="text-[var(--text-secondary)]">
                {mobileSheetOpen ? 'Collapse' : 'Expand'}
              </span>
            </button>
            {mobileSheetOpen && (
              <div className="max-h-[55vh] overflow-y-auto border-t border-[var(--border-hairline)] p-4">
                {sidebar}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

