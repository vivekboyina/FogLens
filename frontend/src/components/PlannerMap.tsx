import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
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
  segments,
  selectedSegmentId,
  onSelectSegment,
  observations,
}: {
  origin: [number, number]
  destination: [number, number]
  pickTarget: PickTarget
  onPickCoordinate: (lat: number, lon: number) => void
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

  pickRef.current = pickTarget
  onPickRef.current = onPickCoordinate

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [28.565, 77.155],
      zoom: 11,
      zoomControl: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map)

    const group = L.layerGroup().addTo(map)
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickRef.current) {
        onPickRef.current(e.latlng.lat, e.latlng.lng)
      }
    })

    mapRef.current = map
    layerGroupRef.current = group

    return () => {
      map.remove()
      mapRef.current = null
      layerGroupRef.current = null
    }
  }, [])

  useEffect(() => {
    const group = layerGroupRef.current
    if (!group) return
    group.clearLayers()

    // Route segments
    segments.forEach((seg) => {
      const isSelected = seg.id === selectedSegmentId
      const line = L.polyline([seg.from, seg.to], {
        color: segmentColor(seg.forecastVisibilityM),
        weight: isSelected ? 7 : 5,
        opacity: isSelected ? 1 : 0.85,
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
  }, [origin, destination, segments, selectedSegmentId, observations, onSelectSegment])

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className={`h-full w-full ${pickTarget ? 'cursor-crosshair' : ''}`}
        aria-label="Interactive route visibility map"
      />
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

