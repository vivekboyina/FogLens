import { useState } from 'react'
import { AppShell, type AppView } from './components/AppShell'
import { DesignSystemPreview } from './components/DesignSystemPreview'
import { PlannerMap, type PickTarget } from './components/PlannerMap'
import { PlannerSidebar } from './components/PlannerSidebar'
import { ReportPanel } from './components/ReportPanel'
import {
  DEMO_OBSERVATIONS,
  DEMO_PRESETS,
  DEMO_WINDOWS,
  type RouteSegment,
} from './data/mockJourney'

export function App() {
  const [view, setView] = useState<AppView>('planner')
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
  const activeWindow =
    DEMO_WINDOWS.find((w) => w.offsetMinutes === selectedOffset) ?? DEMO_WINDOWS[0]
  const [selectedSegment, setSelectedSegment] = useState<RouteSegment | null>(
    activeWindow.segments[1] ?? null,
  )

  const handlePickCoordinate = (lat: number, lon: number) => {
    if (pickTarget === 'origin') setOrigin([lat, lon])
    if (pickTarget === 'destination') setDestination([lat, lon])
    setPickTarget(null)
  }

  const handleSelectOffset = (offset: 0 | 60 | 120) => {
    setSelectedOffset(offset)
    const nextWin = DEMO_WINDOWS.find((w) => w.offsetMinutes === offset)
    setSelectedSegment(nextWin?.segments[0] ?? null)
  }

  return (
    <AppShell
      view={view}
      onViewChange={setView}
      sidebar={
        <PlannerSidebar
          origin={origin}
          destination={destination}
          pickTarget={pickTarget}
          onSetPickTarget={setPickTarget}
          departureDateTime={departureDateTime}
          onDepartureChange={setDepartureDateTime}
          windows={DEMO_WINDOWS}
          selectedOffset={selectedOffset}
          onSelectOffset={handleSelectOffset}
          selectedSegment={selectedSegment}
        />
      }
      mapCanvas={
        <PlannerMap
          origin={origin}
          destination={destination}
          pickTarget={pickTarget}
          onPickCoordinate={handlePickCoordinate}
          segments={activeWindow.segments}
          selectedSegmentId={selectedSegment?.id ?? null}
          onSelectSegment={setSelectedSegment}
          observations={selectedOffset === 0 ? DEMO_OBSERVATIONS : []}
        />
      }
      reportView={<ReportPanel />}
      designSystemView={<DesignSystemPreview />}
    />
  )
}

export default App
