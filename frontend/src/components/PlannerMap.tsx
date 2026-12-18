import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'
import type { ObservationMarker, RouteSegment } from '../data/mockJourney'

export type PickTarget = 'origin' | 'destination' | null

function segmentColor(visM: number | null): string {
  if (visM === null) return '#64748B' // missing
  if (visM < 200) return '#B53D3D' // low
  if (visM < 500) return '#C27A18' // reduced
  return '#1D8F6E' // clear
}

export function PlannerMap({
  origin,
  destination,
  pickTarget,
  onPickCoordinate,
  routeGeometry,
  segments,
  selectedSegmentId,
  onSelectSegment,
  observations,
}: {
  origin: [number, number]
  destination: [number, number]
  pickTarget: PickTarget
  onPickCoordinate: (lat: number, lon: number) => void
  routeGeometry: [number, number][]
  segments: RouteSegment[]
  selectedSegmentId: string | null
  onSelectSegment: (seg: RouteSegment) => void
  observations: ObservationMarker[]
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const pickRef = useRef<PickTarget>(pickTarget)
  const onPickRef = useRef(onPickCoordinate)
  const lastFitKeyRef = useRef<string>('')
  const [tileError, setTileError] = useState(false)

  pickRef.current = pickTarget
  onPickRef.current = onPickCoordinate

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [28.565, 77.155],
      zoom: 11,
      zoomControl: true,
    })

    const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    })
    tileLayer.on('tileerror', () => setTileError(true))
    tileLayer.on('tileload', () => setTileError(false))
    tileLayer.addTo(map)

    const resizeObserver = new ResizeObserver(() => map.invalidateSize())
    resizeObserver.observe(containerRef.current)
    requestAnimationFrame(() => map.invalidateSize())

    const group = L.layerGroup().addTo(map)
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickRef.current) {
        onPickRef.current(e.latlng.lat, e.latlng.lng)
      }
    })

    mapRef.current = map
    layerGroupRef.current = group

    return () => {
      resizeObserver.disconnect()
      map.remove()
      mapRef.current = null
      layerGroupRef.current = null
    }
  }, [])

  // Fit bounds only when route geometry changes or (when no route) endpoints change
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const hasRoute = routeGeometry.length >= 2
    const fitKey = hasRoute
      ? `route:${routeGeometry.length}:${routeGeometry[0][0].toFixed(4)},${routeGeometry[0][1].toFixed(4)}->${routeGeometry[routeGeometry.length - 1][0].toFixed(4)},${routeGeometry[routeGeometry.length - 1][1].toFixed(4)}`
      : `endpoints:${origin[0].toFixed(4)},${origin[1].toFixed(4)}->${destination[0].toFixed(4)},${destination[1].toFixed(4)}`

    if (fitKey === lastFitKeyRef.current) return
    lastFitKeyRef.current = fitKey

    const points = hasRoute ? routeGeometry : [origin, destination]
    const bounds = L.latLngBounds(points)
    if (bounds.isValid()) {
      map.invalidateSize({ animate: false })
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14, animate: false })
    }
  }, [origin, destination, routeGeometry])

  useEffect(() => {
    const group = layerGroupRef.current
    if (!group) return
    group.clearLayers()

    // Base road geometry from backend route.geometry (or demo geometry)
    if (routeGeometry.length >= 2) {
      L.polyline(routeGeometry, {
        color: '#476D83',
        weight: 4,
        opacity: 0.65,
      }).addTo(group)
    }

    // Forecast-colored sampled corridor overlays
    segments.forEach((seg) => {
      const isSelected = seg.id === selectedSegmentId
      const line = L.polyline([seg.from, seg.to], {
        color: segmentColor(seg.forecastVisibilityM),
        weight: isSelected ? 7 : 5,
        opacity: isSelected ? 0.95 : 0.7,
        dashArray: seg.forecastStatus === 'missing' ? '6 6' : undefined,
      })
      line.on('click', () => onSelectSegment(seg))
      line.addTo(group)
    })

    // Origin & destination markers
    L.circleMarker(origin, {
      radius: 7,
      color: '#172B3A',
      weight: 2,
      fillColor: '#1D8F6E',
      fillOpacity: 1,
    })
      .bindTooltip('Origin', { direction: 'top' })
      .addTo(group)

    L.circleMarker(destination, {
      radius: 7,
      color: '#172B3A',
      weight: 2,
      fillColor: '#E5A035',
      fillOpacity: 1,
    })
      .bindTooltip('Destination', { direction: 'top' })
      .addTo(group)

    // Community observation markers
    observations.forEach((obs) => {
      L.circleMarker([obs.lat, obs.lon], {
        radius: 6,
        color: '#FFFFFF',
        weight: 1.5,
        fillColor: obs.corroborated ? '#B53D3D' : '#C27A18',
        fillOpacity: 0.9,
      })
        .bindTooltip(
          `Community report: ${obs.band} (${obs.ageMinutes}m ago${obs.corroborated ? ', corroborated' : ''})`,
          { direction: 'top' },
        )
        .addTo(group)
    })
  }, [origin, destination, routeGeometry, segments, selectedSegmentId, observations, onSelectSegment])

  return (
    <div className={`relative h-full w-full bg-[var(--bg-canvas)] ${pickTarget ? 'foglens-picking' : ''}`}>
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive route visibility map"
      />
      {tileError && (
        <div
          role="status"
          className="pointer-events-none absolute top-3 right-3 z-[400] max-w-xs rounded border border-[var(--vis-reduced)]/40 bg-[var(--bg-surface)]/95 px-2.5 py-1.5 text-[11px] text-[var(--text-primary)] shadow-sm"
        >
          OpenStreetMap tiles unavailable; route geometry and visibility segments remain active.
        </div>
      )}
      <div className="pointer-events-none absolute bottom-4 left-4 z-[400] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3 py-2 text-[11px] shadow-sm">
        <p className="font-medium text-[var(--text-primary)]">Visibility Legend</p>
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-[#1D8F6E]" /> Clear (&ge;500 m)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-[#C27A18]" /> Reduced (200-499 m)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-[#B53D3D]" /> Low (&lt;200 m)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm border border-dashed border-[#64748B]" /> Missing
          </span>
        </div>
      </div>
    </div>
  )
}
