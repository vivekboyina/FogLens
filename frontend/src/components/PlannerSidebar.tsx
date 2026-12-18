import { AlertTriangle, CheckCircle2, Clock, Info, MapPin, Navigation, Route } from 'lucide-react'
import {
  type DepartureWindow,
  type RouteSegment,
} from '../data/mockJourney'
import type { PickTarget } from './PlannerMap'
import { PlaceSearch } from './PlaceSearch'
import { VisibilityBadge } from './ui/Badge'

function visibilityTone(visM: number | null) {
  if (visM === null) return 'neutral' as const
  if (visM < 200) return 'low' as const
  if (visM < 500) return 'reduced' as const
  return 'clear' as const
}

export interface RecommendationSummary {
  label: string
  isTied: boolean
  tiedOffsetsMinutes: number[]
  reason: string
  limitations: string
}

export function PlannerSidebar({
  isDemo,
  isPreviousResult,
  routeDistanceKm,
  routeDurationMin,
  origin,
  destination,
  pickTarget,
  onSetPickTarget,
  onSelectPlace,
  departureDateTime,
  onDepartureChange,
  windows,
  recommendation,
  selectedOffset,
  onSelectOffset,
  selectedSegment,
}: {
  isDemo: boolean
  isPreviousResult: boolean
  routeDistanceKm: number | null
  routeDurationMin: number | null
  origin: [number, number]
  destination: [number, number]
  pickTarget: PickTarget
  onSetPickTarget: (target: PickTarget) => void
  onSelectPlace: (target: 'origin' | 'destination', lat: number, lon: number) => void
  departureDateTime: string
  onDepartureChange: (val: string) => void
  windows: DepartureWindow[]
  recommendation: RecommendationSummary | null
  selectedOffset: 0 | 60 | 120
  onSelectOffset: (offset: 0 | 60 | 120) => void
  selectedSegment: RouteSegment | null
}) {
  const hasResults = windows.length > 0

  return (
    <div className="space-y-5">
      {isDemo && (
        <div className="rounded border border-[var(--vis-reduced)]/40 bg-[var(--vis-reduced)]/10 px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]">
          <span className="font-semibold">Simulated Demo Mode:</span>{' '}
          Sample route, forecast, and community reports shown.
        </div>
      )}

      {/* Origin & Destination — always visible */}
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
          <PlaceSearch label="origin" onSelect={(place) => onSelectPlace('origin', place.lat, place.lon)} />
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
          <PlaceSearch label="destination" onSelect={(place) => onSelectPlace('destination', place.lat, place.lon)} />
        </div>
      </section>

      {/* Departure Time — always visible */}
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
        {hasResults && routeDistanceKm !== null && routeDurationMin !== null && (
          <div className="flex items-center gap-4 pt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Route className="h-3.5 w-3.5" aria-hidden="true" />
              {routeDistanceKm.toFixed(1)} km
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              ~{Math.round(routeDurationMin)} min
            </span>
          </div>
        )}
      </section>

      {/* Results — shown only when a result exists */}
      {hasResults && (
        <>
          {isPreviousResult && (
            <div className="rounded border border-[var(--vis-reduced)]/40 bg-[var(--vis-reduced)]/10 px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]">
              <span className="font-semibold">Previous result:</span>{' '}
              Showing last successful plan; latest request failed.
            </div>
          )}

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
                        <VisibilityBadge
                          tone="clear"
                          label={recommendation?.isTied ? 'Earliest tied window' : 'Lower forecast exposure'}
                        />
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
                      <span>Exposure: {win.lowVisibilityExposureMinutes}m</span>
                      <span>
                        Min: {win.minimumForecastVisibilityM !== null ? `${Math.round(win.minimumForecastVisibilityM)}m` : 'N/A'}
                      </span>
                      <span>Coverage: {Math.round(win.coverage * 100)}%</span>
                      {!isDemo && win.segments.some((seg) => seg.forecastFogStatus === 'fog') && (
                        <span className="text-[var(--vis-reduced)]">Model predicts fog along route</span>
                      )}
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                      <div
                        className={`h-full rounded-full ${
                          win.coverage >= 0.8 ? 'bg-[var(--accent-mint)]' : 'bg-[var(--vis-reduced)]'
                        }`}
                        style={{ width: `${Math.round(win.coverage * 100)}%` }}
                      />
                    </div>
                    {win.coverage < 0.8 && (
                      <p className="mt-1 text-[10px] text-[var(--vis-reduced)]">
                        Coverage below 80% — excluded from ranking
                      </p>
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          {/* Comparative Exposure Chart */}
          <section className="space-y-2">
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Low-Visibility Exposure (&lt;500 m)
            </h2>
            <div className="space-y-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-[11px] tabular-nums">
              {windows.map((win) => {
                const maxExp = Math.max(1, ...windows.map((w) => w.lowVisibilityExposureMinutes))
                const pct = Math.round((win.lowVisibilityExposureMinutes / maxExp) * 100)
                return (
                  <div key={win.offsetMinutes} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-[var(--text-secondary)]">+{win.offsetMinutes}m</span>
                    <div className="h-2 flex-1 overflow-hidden rounded bg-[var(--bg-surface)]">
                      <div
                        className={`h-full ${
                          win.lowVisibilityExposureMinutes === 0
                            ? 'bg-[var(--vis-clear)]'
                            : 'bg-[var(--vis-reduced)]'
                        }`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-medium text-[var(--text-primary)]">
                      {win.lowVisibilityExposureMinutes}m
                    </span>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Explainable Recommendation */}
          {recommendation && (
            <section className="space-y-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-mint)]" aria-hidden="true" />
                <span>{recommendation.label}</span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {recommendation.reason}
              </p>
              {recommendation.isTied && recommendation.tiedOffsetsMinutes.length > 0 && (
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Tied on low-visibility exposure with +{recommendation.tiedOffsetsMinutes.join('m, +')}m.
                </p>
              )}
              <p className="flex items-start gap-1.5 text-[10px] text-[var(--text-secondary)]">
                <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{recommendation.limitations}</span>
              </p>
            </section>
          )}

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
                        ? `${Math.round(selectedSegment.forecastVisibilityM)} m`
                        : 'Missing data'
                    }
                  />
                </div>
                {!isDemo && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Open-Meteo fog code: {selectedSegment.forecastFogStatus === 'fog'
                      ? 'Fog predicted near this point and time'
                      : selectedSegment.forecastFogStatus === 'no_fog_code'
                        ? 'No fog code predicted (local fog is still possible)'
                        : 'Unavailable'}
                  </p>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Community Reports</span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {selectedSegment.observationSummary.status === 'none'
                      ? 'None nearby'
                      : `${selectedSegment.observationSummary.dominantBand} (${selectedSegment.observationSummary.status}, ${selectedSegment.observationSummary.distinctReporters} reporters)`}
                  </span>
                </div>
                {selectedSegment.forecastStatus === 'missing' && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Forecast data unavailable for this segment; no value fabricated.
                  </p>
                )}
                {selectedSegment.discrepancy && (
                  <p className="flex items-start gap-1.5 text-[11px] text-[var(--vis-reduced)]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{selectedSegment.discrepancy}</span>
                  </p>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
