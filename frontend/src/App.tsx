import { useState } from 'react'
import { AppShell, type AppView } from './components/AppShell'
import { DesignSystemPreview } from './components/DesignSystemPreview'
import { StateNotice } from './components/ui/StateNotice'

export function App() {
  const [view, setView] = useState<AppView>('planner')

  const sidebar = (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-base font-semibold text-[var(--text-primary)]">
          Departure Visibility
        </h1>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Compare modelled low-visibility exposure across 0, +60, and +120 min windows.
        </p>
      </div>
      <StateNotice
        kind="empty"
        message="Map & API integration pending. Switch to Design System to inspect tokens and states."
      />
    </div>
  )

  const mapCanvas = (
    <div className="flex h-full w-full items-center justify-center bg-[var(--bg-canvas)] p-6 text-center">
      <div className="max-w-sm space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
          Map Canvas Placeholder
        </p>
        <p className="text-xs text-[var(--text-secondary)]">
          Leaflet / OpenStreetMap route and observation layers will render here.
        </p>
      </div>
    </div>
  )

  return (
    <AppShell
      view={view}
      onViewChange={setView}
      sidebar={sidebar}
      mapCanvas={mapCanvas}
      designSystemView={<DesignSystemPreview />}
    />
  )
}

export default App
