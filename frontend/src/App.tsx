import { useState } from 'react'
import { planJourney, type PlanResponseDto } from './api/client'
import { AppShell, type AppView } from './components/AppShell'
import { PlannerMap, type PickTarget } from './components/PlannerMap'
import { PlannerSidebar, type RecommendationSummary } from './components/PlannerSidebar'
import { ReportPanel } from './components/ReportPanel'
import { StateNotice } from './components/ui/StateNotice'
import {
  DEMO_OBSERVATIONS,
  DEMO_PRESETS,
  DEMO_ROUTE_DISTANCE_KM,
  DEMO_ROUTE_DURATION_MIN,
  DEMO_WINDOWS,
  type DepartureWindow,
  type RouteSegment,
} from './data/mockJourney'

function defaultFutureLocalDateTime(): string {
  const dt = new Date(Date.now() + 30 * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`
}

function mapPlanToWindows(plan: PlanResponseDto): DepartureWindow[] {
  const preferredOffset = plan.recommendation?.offsetMinutes
  return plan.windows.map((w) => ({
    offsetMinutes: w.offsetMinutes,
    label: w.offsetMinutes === 0 ? 'Depart now (+0m)' : `+${w.offsetMinutes} min`,
    departureAt: w.departureAt,
    coverage: w.coverage,
    minimumForecastVisibilityM: w.minimumForecastVisibilityM,
    lowVisibilityExposureMinutes: w.lowVisibilityExposureMinutes,
    isPreferred: preferredOffset === w.offsetMinutes,
    segments: w.segments.slice(0, -1).map((seg, idx) => {
      const next = w.segments[idx + 1]
      return {
        id: `live-${w.offsetMinutes}-${idx}`,
        from: [seg.lat, seg.lon],
        to: [next.lat, next.lon],
        passageAt: seg.passageAt,
        forecastVisibilityM: seg.forecastVisibilityM,
        forecastStatus: seg.forecastStatus,
        forecastFogStatus: seg.forecastFogStatus ?? 'unavailable',
        observationSummary: {
          status: (seg.observationSummary?.status as 'none' | 'single' | 'corroborated' | 'conflicting') ?? 'none',
          dominantBand: seg.observationSummary?.dominantBand ?? null,
          ageMinutes: seg.observationSummary?.newestAgeMinutes ?? null,
          distinctReporters: seg.observationSummary?.distinctReporters ?? 0,
        },
        discrepancy: seg.discrepancy
          ? `${seg.discrepancy.kind}: observed ${seg.discrepancy.observedBand} vs forecast ${seg.discrepancy.forecastBand}`
          : null,
      }
    }),
  }))
}

const DEMO_RECOMMENDATION: RecommendationSummary = {
  label: 'Preferred: +120 min (09:00 UTC)',
  isTied: false,
  tiedOffsetsMinutes: [],
  reason: 'Lowest modelled low-visibility exposure (0 min) among windows with >=80% forecast coverage.',
  limitations: 'Regional model estimate only; does not guarantee safe driving conditions.',
}

export function App() {
  const [view, setView] = useState<AppView>('planner')
  const [mode, setMode] = useState<'demo' | 'live'>('demo')
  const [origin, setOrigin] = useState<[number, number]>([
    DEMO_PRESETS.origin.lat,
    DEMO_PRESETS.origin.lon,
  ])
  const [destination, setDestination] = useState<[number, number]>([
    DEMO_PRESETS.destination.lat,
    DEMO_PRESETS.destination.lon,
  ])
  const [pickTarget, setPickTarget] = useState<PickTarget>(null)
  const [departureDateTime, setDepartureDateTime] = useState(defaultFutureLocalDateTime)
  const [selectedOffset, setSelectedOffset] = useState<0 | 60 | 120>(0)

  const [liveWindows, setLiveWindows] = useState<DepartureWindow[] | null>(null)
  const [liveRouteGeometry, setLiveRouteGeometry] = useState<[number, number][]>([])
  const [liveRouteSummary, setLiveRouteSummary] = useState<{ distanceKm: number; durationMin: number } | null>(null)
  const [liveRecommendation, setLiveRecommendation] = useState<RecommendationSummary | null>(null)
  const [needsReplan, setNeedsReplan] = useState(false)
  const [isPreviousResult, setIsPreviousResult] = useState(false)
  const [loading, setLoading] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  const visibleLiveWindows = needsReplan ? [] : (liveWindows ?? [])
  const windows = mode === 'demo' ? DEMO_WINDOWS : visibleLiveWindows
  const activeWindow =
    windows.find((w) => w.offsetMinutes === selectedOffset) ?? windows[0] ?? null
  const [selectedSegment, setSelectedSegment] = useState<RouteSegment | null>(
    DEMO_WINDOWS[0].segments[1] ?? null,
  )

  const demoGeometry: [number, number][] = DEMO_WINDOWS[0].segments.flatMap((s, i) =>
    i === 0 ? [s.from, s.to] : [s.to],
  )
  const mapRouteGeometry =
    mode === 'demo' ? demoGeometry : needsReplan ? [] : liveRouteGeometry

  const handlePlanLive = async () => {
    const parsedDate = new Date(departureDateTime)
    if (!departureDateTime || Number.isNaN(parsedDate.getTime())) {
      setApiError('Please enter a valid departure date and time.')
      return
    }

    setLoading(true)
    setApiError(null)
    try {
      const resp = await planJourney(origin, destination, parsedDate.toISOString())
      const mapped = mapPlanToWindows(resp)
      setLiveWindows(mapped)
      setLiveRouteGeometry(resp.route.geometry.map(([lon, lat]) => [lat, lon]))
      setLiveRouteSummary({
        distanceKm: resp.route.distanceMeters / 1000,
        durationMin: resp.route.durationSeconds / 60,
      })
      setLiveRecommendation(
        resp.recommendation
          ? {
              label: resp.recommendation.isTied
                ? `Earliest tied window: +${resp.recommendation.offsetMinutes} min`
                : `Preferred: +${resp.recommendation.offsetMinutes} min`,
              isTied: resp.recommendation.isTied,
              tiedOffsetsMinutes: resp.recommendation.tiedOffsetsMinutes,
              reason: resp.recommendation.reasons.join(' '),
              limitations: resp.recommendation.limitations.join(' '),
            }
          : null,
      )
      setNeedsReplan(false)
      setIsPreviousResult(false)
      setSelectedSegment(mapped[0]?.segments[0] ?? null)
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to plan route')
      if (liveWindows && liveWindows.length > 0) {
        setIsPreviousResult(true)
        setNeedsReplan(false)
      }
    } finally {
      setLoading(false)
    }
  }

  const handlePickCoordinate = (lat: number, lon: number) => {
    if (pickTarget === 'origin') setOrigin([lat, lon])
    if (pickTarget === 'destination') setDestination([lat, lon])
    setPickTarget(null)
    if (mode === 'live' && liveWindows) {
      setNeedsReplan(true)
      setSelectedSegment(null)
    }
  }

  const handleSelectPlace = (target: 'origin' | 'destination', lat: number, lon: number) => {
    if (target === 'origin') setOrigin([lat, lon])
    else setDestination([lat, lon])
    setPickTarget(null)
    setApiError(null)
    if (mode === 'live' && liveWindows) {
      setNeedsReplan(true)
      setSelectedSegment(null)
    }
  }

  const handleDepartureChange = (val: string) => {
    setDepartureDateTime(val)
    if (mode === 'live' && liveWindows) {
      setNeedsReplan(true)
    }
  }

  const handleSelectOffset = (offset: 0 | 60 | 120) => {
    setSelectedOffset(offset)
    const nextWin = windows.find((w) => w.offsetMinutes === offset)
    setSelectedSegment(nextWin?.segments[0] ?? null)
  }

  const sidebar = (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1 text-xs">
        <button
          type="button"
          onClick={() => setMode('demo')}
          className={`flex-1 rounded py-1 font-medium ${
            mode === 'demo' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'
          }`}
        >
          Demo Mode
        </button>
        <button
          type="button"
          onClick={() => setMode('live')}
          className={`flex-1 rounded py-1 font-medium ${
            mode === 'live' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'
          }`}
        >
          Live API
        </button>
      </div>

      {mode === 'live' && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={handlePlanLive}
            disabled={loading}
            className="w-full rounded bg-[var(--accent-mint)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {loading ? 'Planning...' : 'Plan Route via API'}
          </button>
          {loading && <StateNotice kind="loading" message="Fetching OSRM route and Open-Meteo visibility..." />}
          {apiError && <StateNotice kind="unavailable" message={apiError} />}
          {needsReplan && !loading && (
            <StateNotice
              kind="partial"
              message="Endpoints or departure changed — click 'Plan Route via API' to replan."
            />
          )}
          {!loading && !apiError && !needsReplan && !liveWindows && (
            <StateNotice kind="empty" message="Click 'Plan Route via API' to fetch live forecast." />
          )}
        </div>
      )}

      <PlannerSidebar
        isDemo={mode === 'demo'}
        isPreviousResult={mode === 'live' && isPreviousResult}
        routeDistanceKm={mode === 'demo' ? DEMO_ROUTE_DISTANCE_KM : (liveRouteSummary?.distanceKm ?? null)}
        routeDurationMin={mode === 'demo' ? DEMO_ROUTE_DURATION_MIN : (liveRouteSummary?.durationMin ?? null)}
        origin={origin}
        destination={destination}
        pickTarget={pickTarget}
        onSetPickTarget={setPickTarget}
        onSelectPlace={handleSelectPlace}
        departureDateTime={departureDateTime}
        onDepartureChange={handleDepartureChange}
        windows={windows}
        recommendation={mode === 'demo' ? DEMO_RECOMMENDATION : liveRecommendation}
        selectedOffset={selectedOffset}
        onSelectOffset={handleSelectOffset}
        selectedSegment={selectedSegment}
      />
    </div>
  )

  return (
    <AppShell
      view={view}
      onViewChange={setView}
      sidebar={sidebar}
      mapCanvas={
        <PlannerMap
          origin={origin}
          destination={destination}
          pickTarget={pickTarget}
          onPickCoordinate={handlePickCoordinate}
          routeGeometry={mapRouteGeometry}
          segments={activeWindow?.segments ?? []}
          selectedSegmentId={selectedSegment?.id ?? null}
          onSelectSegment={setSelectedSegment}
          observations={mode === 'demo' && selectedOffset === 0 ? DEMO_OBSERVATIONS : []}
        />
      }
      reportView={
        <ReportPanel
          onReportsChanged={() => {
            if (mode === 'live') void handlePlanLive()
          }}
        />
      }
    />
  )
}

export default App
