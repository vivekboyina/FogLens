import { useState } from 'react'
import { planJourney, type PlanResponseDto } from './api/client'
import { AppShell, type AppView } from './components/AppShell'
import { DesignSystemPreview } from './components/DesignSystemPreview'
import { PlannerMap, type PickTarget } from './components/PlannerMap'
import { PlannerSidebar } from './components/PlannerSidebar'
import { ReportPanel } from './components/ReportPanel'
import { StateNotice } from './components/ui/StateNotice'
import {
  DEMO_OBSERVATIONS,
  DEMO_PRESETS,
  DEMO_WINDOWS,
  type DepartureWindow,
  type RouteSegment,
} from './data/mockJourney'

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
  const [departureDateTime, setDepartureDateTime] = useState('2026-12-17T07:00')
  const [selectedOffset, setSelectedOffset] = useState<0 | 60 | 120>(0)
  const [liveWindows, setLiveWindows] = useState<DepartureWindow[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  const windows = mode === 'demo' ? DEMO_WINDOWS : (liveWindows ?? [])
  const activeWindow =
    windows.find((w) => w.offsetMinutes === selectedOffset) ?? windows[0] ?? null
  const [selectedSegment, setSelectedSegment] = useState<RouteSegment | null>(
    DEMO_WINDOWS[0].segments[1] ?? null,
  )

  const handlePlanLive = async () => {
    setLoading(true)
    setApiError(null)
    try {
      const iso = new Date(departureDateTime).toISOString()
      const resp = await planJourney(origin, destination, iso)
      const mapped = mapPlanToWindows(resp)
      setLiveWindows(mapped)
      setSelectedSegment(mapped[0]?.segments[0] ?? null)
    } catch (err) {
      setLiveWindows(null)
      setApiError(err instanceof Error ? err.message : 'Failed to plan route')
    } finally {
      setLoading(false)
    }
  }

  const handlePickCoordinate = (lat: number, lon: number) => {
    if (pickTarget === 'origin') setOrigin([lat, lon])
    if (pickTarget === 'destination') setDestination([lat, lon])
    setPickTarget(null)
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
          {!loading && !apiError && !liveWindows && (
            <StateNotice kind="empty" message="Click 'Plan Route via API' to fetch live forecast." />
          )}
        </div>
      )}

      {(mode === 'demo' || liveWindows) && (
        <PlannerSidebar
          origin={origin}
          destination={destination}
          pickTarget={pickTarget}
          onSetPickTarget={setPickTarget}
          departureDateTime={departureDateTime}
          onDepartureChange={setDepartureDateTime}
          windows={windows}
          selectedOffset={selectedOffset}
          onSelectOffset={handleSelectOffset}
          selectedSegment={selectedSegment}
        />
      )}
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
      designSystemView={<DesignSystemPreview />}
    />
  )
}

export default App
