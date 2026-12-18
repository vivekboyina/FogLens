export interface PlanSegmentDto {
  lat: number
  lon: number
  passageAt: string
  forecastVisibilityM: number | null
  forecastStatus: 'ok' | 'missing'
  forecastFogStatus?: 'fog' | 'no_fog_code' | 'unavailable'
  observationSummary: {
    status: string
    confidence: string
    dominantBand: string | null
    distinctReporters: number
    newestAgeMinutes: number | null
    reasons: string[]
  } | null
  discrepancy: {
    kind: string
    forecastBand: string
    observedBand: string
    bandDifference: number
  } | null
}

export interface PlanWindowDto {
  offsetMinutes: 0 | 60 | 120
  departureAt: string
  coverage: number
  eligible: boolean
  minimumForecastVisibilityM: number | null
  lowVisibilityExposureMinutes: number
  discrepancyCount: number | null
  rank?: number
  segments: PlanSegmentDto[]
}

export interface PlanResponseDto {
  route: {
    geometry: [number, number][] // [lon, lat]
    distanceMeters: number
    durationSeconds: number
  }
  windows: PlanWindowDto[]
  recommendation: {
    departureAt: string
    offsetMinutes: number
    isTied: boolean
    tiedOffsetsMinutes: number[]
    reasons: string[]
    limitations: string[]
  } | null
  source: { routing: string; weather: string }
  generatedAt: string
}

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')

export async function planJourney(
  origin: [number, number],
  destination: [number, number],
  departureAtIso: string,
  timeoutMs = 35000,
): Promise<PlanResponseDto> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const resp = await fetch(`${API_BASE}/api/v1/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: { lat: origin[0], lon: origin[1] },
        destination: { lat: destination[0], lon: destination[1] },
        departureAt: departureAtIso,
      }),
      signal: controller.signal,
    })

    const data = await resp.json().catch(() => null)
    if (!resp.ok) {
      const errObj = data?.error
      throw new ApiError(
        resp.status,
        errObj?.code || 'API_ERROR',
        errObj?.message || `Request failed with status ${resp.status}`,
      )
    }
    return data as PlanResponseDto
  } catch (err) {
    if (err instanceof ApiError) throw err
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        0,
        'CLIENT_ABORT',
        'Browser aborted the request after 35s waiting for /api/v1/plan.',
      )
    }
    throw new ApiError(503, 'NETWORK_ERROR', 'Unable to reach FogLens backend API')
  } finally {
    clearTimeout(timer)
  }
}

export interface ReportDto {
  id: string
  lat: number
  lon: number
  band: string
  createdAt: string
  expiresAt: number
  accuracyM?: number
}

export async function listNearbyReports(lat: number, lon: number): Promise<ReportDto[]> {
  const resp = await fetch(`${API_BASE}/api/v1/reports?lat=${lat}&lon=${lon}`)
  const data = await resp.json().catch(() => null)
  if (!resp.ok) {
    throw new ApiError(resp.status, data?.error?.code || 'API_ERROR', data?.error?.message || 'Failed to load reports')
  }
  return (data?.reports ?? []) as ReportDto[]
}

export async function createReport(
  idToken: string,
  payload: {
    lat: number
    lon: number
    band: string
    accuracyM?: number | null
    consent: boolean
    stationaryOrPassenger: boolean
  },
): Promise<ReportDto> {
  const resp = await fetch(`${API_BASE}/api/v1/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  })
  const data = await resp.json().catch(() => null)
  if (!resp.ok) {
    throw new ApiError(resp.status, data?.error?.code || 'API_ERROR', data?.error?.message || 'Failed to submit report')
  }
  return data.report as ReportDto
}

export async function deleteReport(idToken: string, reportId: string): Promise<void> {
  const resp = await fetch(`${API_BASE}/api/v1/reports/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  })
  if (!resp.ok) {
    const data = await resp.json().catch(() => null)
    throw new ApiError(resp.status, data?.error?.code || 'API_ERROR', data?.error?.message || 'Failed to delete report')
  }
}

