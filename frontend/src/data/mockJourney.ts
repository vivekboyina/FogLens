export interface RouteSegment {
  id: string
  from: [number, number] // [lat, lon]
  to: [number, number]
  passageAt: string
  forecastVisibilityM: number | null
  forecastStatus: 'ok' | 'missing'
  forecastFogStatus?: 'fog' | 'no_fog_code' | 'unavailable'
  observationSummary: {
    status: 'none' | 'single' | 'corroborated' | 'conflicting'
    dominantBand: string | null
    ageMinutes: number | null
    distinctReporters: number
  }
  discrepancy: string | null
}

export interface DepartureWindow {
  offsetMinutes: 0 | 60 | 120
  label: string
  departureAt: string
  coverage: number
  minimumForecastVisibilityM: number | null
  lowVisibilityExposureMinutes: number
  isPreferred: boolean
  segments: RouteSegment[]
}

export interface ObservationMarker {
  id: string
  lat: number
  lon: number
  band: string
  ageMinutes: number
  corroborated: boolean
}

export const DEMO_PRESETS = {
  origin: { name: 'Connaught Place, New Delhi', lat: 28.6315, lon: 77.2167 },
  destination: { name: 'Cyber City, Gurugram', lat: 28.4950, lon: 77.0895 },
}

export const DEMO_ROUTE_DISTANCE_KM = 28.4
export const DEMO_ROUTE_DURATION_MIN = 46

export const DEMO_OBSERVATIONS: ObservationMarker[] = [
  {
    id: 'obs-1',
    lat: 28.5675,
    lon: 77.1520,
    band: 'lt100',
    ageMinutes: 12,
    corroborated: true,
  },
  {
    id: 'obs-2',
    lat: 28.5240,
    lon: 77.1100,
    band: '200to499',
    ageMinutes: 24,
    corroborated: false,
  },
]

const BASE_COORDS: [number, number][] = [
  [28.6315, 77.2167],
  [28.5980, 77.1850],
  [28.5675, 77.1520],
  [28.5240, 77.1100],
  [28.4950, 77.0895],
]

function buildSegments(visList: (number | null)[], includeObs: boolean): RouteSegment[] {
  return visList.map((vis, idx) => ({
    id: `seg-${idx}`,
    from: BASE_COORDS[idx],
    to: BASE_COORDS[idx + 1],
    passageAt: `07:${String(15 + idx * 10).padStart(2, '0')} UTC`,
    forecastVisibilityM: vis,
    forecastStatus: vis === null ? 'missing' : 'ok',
    observationSummary:
      includeObs && idx === 1
        ? {
            status: 'corroborated',
            dominantBand: 'lt100',
            ageMinutes: 12,
            distinctReporters: 2,
          }
        : {
            status: 'none',
            dominantBand: null,
            ageMinutes: null,
            distinctReporters: 0,
          },
    discrepancy:
      includeObs && idx === 1
        ? 'Corroborated reports (<100 m) are lower than modelled forecast (650 m).'
        : null,
  }))
}

export const DEMO_WINDOWS: DepartureWindow[] = [
  {
    offsetMinutes: 0,
    label: 'Depart now (+0m)',
    departureAt: '07:00 UTC',
    coverage: 1.0,
    minimumForecastVisibilityM: 180,
    lowVisibilityExposureMinutes: 23,
    isPreferred: false,
    segments: buildSegments([420, 650, 180, 310], true),
  },
  {
    offsetMinutes: 60,
    label: '+60 min',
    departureAt: '08:00 UTC',
    coverage: 0.75,
    minimumForecastVisibilityM: 340,
    lowVisibilityExposureMinutes: 12,
    isPreferred: false,
    segments: buildSegments([550, null, 340, 820], false),
  },
  {
    offsetMinutes: 120,
    label: '+120 min',
    departureAt: '09:00 UTC',
    coverage: 1.0,
    minimumForecastVisibilityM: 920,
    lowVisibilityExposureMinutes: 0,
    isPreferred: true,
    segments: buildSegments([920, 1100, 1350, 1600], false),
  },
]

