export interface PlanSegmentDto {
  lat: number
  lon: number
  passageAt: string
  forecastVisibilityM: number | null
  forecastStatus: 'ok' | 'missing'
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
  timeoutMs = 15000,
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
      throw new ApiError(504, 'TIMEOUT', 'Planning request timed out')
    }
    throw new ApiError(503, 'NETWORK_ERROR', 'Unable to reach FogLens backend API')
  } finally {
    clearTimeout(timer)
  }
}

