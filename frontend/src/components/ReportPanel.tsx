import { CheckCircle2, LocateFixed, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { VisibilityBadge } from './ui/Badge'
import { StateNotice } from './ui/StateNotice'

export type VisibilityBand =
  | 'lt100'
  | '100to199'
  | '200to499'
  | '500to999'
  | 'gte1000'
  | 'unknown'

const BAND_OPTIONS: { value: VisibilityBand; label: string }[] = [
  { value: 'lt100', label: '< 100 m (Dense fog)' },
  { value: '100to199', label: '100 - 199 m' },
  { value: '200to499', label: '200 - 499 m' },
  { value: '500to999', label: '500 - 999 m' },
  { value: 'gte1000', label: '>= 1000 m (Clear)' },
  { value: 'unknown', label: 'Unknown / Cannot estimate' },
]

interface CommunityReportItem {
  id: string
  lat: number
  lon: number
  band: VisibilityBand
  ageMinutes: number
  corroboration: 'single' | 'corroborated'
  confidence: 'low' | 'moderate'
  isOwn: boolean
}

const INITIAL_MOCK_REPORTS: CommunityReportItem[] = [
  {
    id: 'mock-rep-1',
    lat: 28.57,
    lon: 77.15,
    band: 'lt100',
    ageMinutes: 12,
    corroboration: 'corroborated',
    confidence: 'moderate',
    isOwn: false,
  },
  {
    id: 'mock-rep-2',
    lat: 28.53,
    lon: 77.11,
    band: '200to499',
    ageMinutes: 24,
    corroboration: 'single',
    confidence: 'low',
    isOwn: false,
  },
]

function quantize(val: number): number {
  return Math.round(val * 50) / 50
}

export function ReportPanel() {
  const [lat, setLat] = useState<number>(28.61)
  const [lon, setLon] = useState<number>(77.21)
  const [accuracyM, setAccuracyM] = useState<number | null>(25)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [band, setBand] = useState<VisibilityBand>('200to499')
  const [consent, setConsent] = useState(false)
  const [stationaryOrPassenger, setStationaryOrPassenger] = useState(false)
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null)
  const [reports, setReports] = useState<CommunityReportItem[]>(INITIAL_MOCK_REPORTS)

  const canSubmit = consent && stationaryOrPassenger

  const handleLocate = () => {
    setGeoError(null)
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable; using approximate preset.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude)
        setLon(pos.coords.longitude)
        setAccuracyM(Math.round(pos.coords.accuracy))
      },
      () => {
        setGeoError('Location permission denied or unavailable.')
      },
      { enableHighAccuracy: false, timeout: 5000 },
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    const newItem: CommunityReportItem = {
      id: `own-${Date.now()}`,
      lat: quantize(lat),
      lon: quantize(lon),
      band,
      ageMinutes: 0,
      corroboration: 'single',
      confidence: 'low',
      isOwn: true,
    }
    setReports([newItem, ...reports])
    setSubmittedMsg('Simulated report added to nearby observations.')
  }

  const handleDelete = (id: string) => {
    setReports(reports.filter((r) => r.id !== id))
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
      >
        <div className="rounded border border-[var(--vis-reduced)]/40 bg-[var(--vis-reduced)]/10 px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]">
          <span className="font-semibold">Simulated Demo Mode:</span>{' '}
          Reports are stored locally in memory only.
        </div>

        <div className="flex items-center justify-between">
          <h1 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Submit Visibility Report
          </h1>
          <button
            type="button"
            onClick={handleLocate}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--border-hairline)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[var(--accent-mint)]" aria-hidden="true" />
            <span>Use GPS</span>
          </button>
        </div>

        {geoError && <StateNotice kind="permission-denied" message={geoError} />}

        <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-xs tabular-nums">
          <p className="font-medium text-[var(--text-primary)]">
            Approximate Cell Preview: {quantize(lat).toFixed(2)}, {quantize(lon).toFixed(2)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            GPS accuracy: {accuracyM !== null ? `±${accuracyM} m` : 'Unknown'} (exact coordinates are never stored)
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="vis-band"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            Estimated Visibility
          </label>
          <select
            id="vis-band"
            value={band}
            onChange={(e) => setBand(e.target.value as VisibilityBand)}
            className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
          >
            {BAND_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2 text-xs">
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={stationaryOrPassenger}
              onChange={(e) => setStationaryOrPassenger(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-[var(--text-primary)]">
              I confirm I am stationary or a passenger (not operating a vehicle).
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-[var(--text-primary)]">
              I consent to sharing my approximate cell location for 24 hours.
            </span>
          </label>
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full rounded bg-[var(--accent-mint)] px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          Submit Observation
        </button>

        {submittedMsg && (
          <p className="flex items-center gap-1.5 text-xs text-[var(--vis-clear)]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{submittedMsg}</span>
          </p>
        )}
      </form>

      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
          Nearby Community Observations
        </h2>
        <div className="space-y-2">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <VisibilityBadge
                    tone={rep.band === 'lt100' ? 'low' : rep.band === 'gte1000' ? 'clear' : 'reduced'}
                    label={rep.band}
                  />
                  <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {rep.ageMinutes === 0 ? 'Just now' : `${rep.ageMinutes}m ago`}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Cell {rep.lat.toFixed(2)}, {rep.lon.toFixed(2)} &middot; {rep.corroboration} ({rep.confidence} confidence)
                </p>
              </div>
              {rep.isOwn && (
                <button
                  type="button"
                  onClick={() => handleDelete(rep.id)}
                  aria-label="Delete your report"
                  className="rounded p-1.5 text-[var(--text-secondary)] hover:text-[var(--vis-low)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

