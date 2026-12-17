import { AlertTriangle, Clock, MapPin, Navigation, Route } from 'lucide-react'
import {
  DEMO_ROUTE_DISTANCE_KM,
  DEMO_ROUTE_DURATION_MIN,
  type DepartureWindow,
  type RouteSegment,
} from '../data/mockJourney'
import type { PickTarget } from './PlannerMap'
import { VisibilityBadge } from './ui/Badge'

function visibilityTone(visM: number | null) {
  if (visM === null) return 'neutral' as const
  if (visM < 200) return 'low' as const
  if (visM < 500) return 'reduced' as const
  return 'clear' as const
}

export function PlannerSidebar({
  origin,
  destination,
  pickTarget,
  onSetPickTarget,
  departureDateTime,
  onDepartureChange,
  windows,
  selectedOffset,
  onSelectOffset,
  selectedSegment,
}: {
  origin: [number, number]
  destination: [number, number]
  pickTarget: PickTarget
  onSetPickTarget: (target: PickTarget) => void
  departureDateTime: string
  onDepartureChange: (val: string) => void
  windows: DepartureWindow[]
  selectedOffset: 0 | 60 | 120
  onSelectOffset: (offset: 0 | 60 | 120) => void
  selectedSegment: RouteSegment | null
}) {
  return (
    <div className="space-y-5">
      <div className="rounded border border-[var(--vis-reduced)]/40 bg-[var(--vis-reduced)]/10 px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]">
        <span className="font-semibold">Simulated Demo Mode:</span>{' '}
        Sample route, forecast, and community reports shown.
      </div>

      {/* Origin & Destination */}
      <section className="space-y-2">
        <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Route Endpoints
        </h2>
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <MapPin className="h-3.5 w-3.5 text-[var(--vis-clear)]" aria-hidden="true" />
              Origin: {origin[0].toFixed(4)}, {origin[1].toFixed(4)}
            </span>
            <button
              type="button"
              onClick={() => onSetPickTarget(pickTarget === 'origin' ? null : 'origin')}
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                pickTarget === 'origin'
                  ? 'bg-[var(--accent-mint)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {pickTarget === 'origin' ? 'Click map...' : 'Pick'}
            </button>
          </div>
          <div className="flex items-center justify-between rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Navigation className="h-3.5 w-3.5 text-[var(--vis-reduced)]" aria-hidden="true" />
              Dest: {destination[0].toFixed(4)}, {destination[1].toFixed(4)}
            </span>
            <button
              type="button"
              onClick={() => onSetPickTarget(pickTarget === 'destination' ? null : 'destination')}
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                pickTarget === 'destination'
                  ? 'bg-[var(--accent-mint)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {pickTarget === 'destination' ? 'Click map...' : 'Pick'}
            </button>
          </div>
        </div>
      </section>

      {/* Departure Time & Route Summary */}
      <section className="space-y-2">
        <label
          htmlFor="departure-input"
          className="block font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
        >
          Earliest Departure
        </label>
        <input
          id="departure-input"
          type="datetime-local"
          value={departureDateTime}
          onChange={(e) => onDepartureChange(e.target.value)}
          className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text-primary)]"
        />
        <div className="flex items-center gap-4 pt-1 text-xs text-[var(--text-secondary)] tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Route className="h-3.5 w-3.5" aria-hidden="true" />
            {DEMO_ROUTE_DISTANCE_KM} km
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            ~{DEMO_ROUTE_DURATION_MIN} min
          </span>
        </div>
      </section>

      {/* 3-Window Comparison */}
      <section className="space-y-2">
        <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Departure Windows
        </h2>
        <div className="space-y-1.5">
          {windows.map((win) => {
            const active = win.offsetMinutes === selectedOffset
            return (
              <button
                key={win.offsetMinutes}
                type="button"
                onClick={() => onSelectOffset(win.offsetMinutes)}
                className={`w-full rounded border p-2.5 text-left text-xs transition-colors ${
                  active
                    ? 'border-[var(--accent-mint)] bg-[var(--bg-subtle)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--text-primary)]">{win.label}</span>
                  {win.isPreferred && (
                    <VisibilityBadge tone="clear" label="Lower forecast exposure" />
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
                  <span>Exposure: {win.lowVisibilityExposureMinutes}m</span>
                  <span>
                    Min: {win.minimumForecastVisibilityM !== null ? `${win.minimumForecastVisibilityM}m` : 'N/A'}
                  </span>
                  <span>Coverage: {Math.round(win.coverage * 100)}%</span>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Segment Details */}
      {selectedSegment && (
        <section className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
          <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Segment Details ({selectedSegment.passageAt})
          </h2>
          <div className="space-y-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Modelled Forecast</span>
              <VisibilityBadge
                tone={visibilityTone(selectedSegment.forecastVisibilityM)}
                label={
                  selectedSegment.forecastVisibilityM !== null
                    ? `${selectedSegment.forecastVisibilityM} m`
                    : 'Missing data'
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Community Reports</span>
              <span className="font-medium text-[var(--text-primary)]">
                {selectedSegment.observationSummary.status === 'none'
                  ? 'None nearby'
                  : `${selectedSegment.observationSummary.dominantBand} (${selectedSegment.observationSummary.status})`}
              </span>
            </div>
            {selectedSegment.discrepancy && (
              <p className="flex items-start gap-1.5 text-[11px] text-[var(--vis-reduced)]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{selectedSegment.discrepancy}</span>
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  )
}

