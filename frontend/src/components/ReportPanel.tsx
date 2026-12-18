import { CheckCircle2, LocateFixed, LogOut, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import {
  clearSession,
  confirmSignUpWithCognito,
  isCognitoConfigured,
  loadSession,
  resendConfirmationCode,
  signInLocalDev,
  signInWithCognito,
  signUpWithCognito,
  type AuthSession,
} from '../api/auth'
import { createReport, deleteReport, listNearbyReports, type ReportDto } from '../api/client'
import { PlaceSearch } from './PlaceSearch'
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

function quantize(val: number): number {
  return Math.round(val * 50) / 50
}

export function ReportPanel({
  onReportsChanged,
}: {
  onReportsChanged?: () => void
}) {
  const [session, setSession] = useState<AuthSession | null>(() => loadSession())
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'confirm'>('signin')
  const [confirmationCode, setConfirmationCode] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [authInfo, setAuthInfo] = useState<string | null>(null)

  const [lat, setLat] = useState<number>(28.61)
  const [lon, setLon] = useState<number>(77.21)
  const [accuracyM, setAccuracyM] = useState<number | null>(25)
  const [locationSelected, setLocationSelected] = useState(false)
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [band, setBand] = useState<VisibilityBand>('200to499')
  const [consent, setConsent] = useState(false)
  const [stationaryOrPassenger, setStationaryOrPassenger] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null)

  const [reports, setReports] = useState<ReportDto[]>([])
  const [ownIds, setOwnIds] = useState<Set<string>>(new Set())
  const [loadingReports, setLoadingReports] = useState(false)
  const [reportsError, setReportsError] = useState<string | null>(null)

  const canSubmit = Boolean(session) && locationSelected && consent && stationaryOrPassenger && !submitting

  const refreshReports = async (targetLat = lat, targetLon = lon) => {
    setLoadingReports(true)
    setReportsError(null)
    try {
      const items = await listNearbyReports(targetLat, targetLon)
      setReports(items)
    } catch (err) {
      setReports([])
      setReportsError(err instanceof Error ? err.message : 'Failed to load nearby reports')
    } finally {
      setLoadingReports(false)
    }
  }

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthError(null)
    setAuthInfo(null)
    setAuthBusy(true)
    try {
      if (authMode === 'signup') {
        await signUpWithCognito(email, password)
        setAuthInfo('Enter the verification code sent to your email.')
        setAuthMode('confirm')
      } else if (authMode === 'confirm') {
        await confirmSignUpWithCognito(email, confirmationCode)
        setConfirmationCode('')
        setAuthMode('signin')
        setAuthInfo('Email confirmed. Sign in with your password.')
      } else {
        const next = await signInWithCognito(email, password)
        setSession(next)
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleResendCode = async () => {
    setAuthError(null)
    setAuthInfo(null)
    setAuthBusy(true)
    try {
      await resendConfirmationCode(email)
      setAuthInfo('A new verification code was sent to your email.')
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not resend code')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleLocalDevSignIn = () => {
    try {
      const next = signInLocalDev(email || 'dev@foglens.local')
      setSession(next)
      setAuthError(null)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Local dev sign-in unavailable')
    }
  }

  const handleSignOut = () => {
    clearSession()
    setSession(null)
  }

  const handleLocate = () => {
    setGeoError(null)
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable. Search for your current place instead.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude)
        setLon(pos.coords.longitude)
        setAccuracyM(Math.round(pos.coords.accuracy))
        setLocationSelected(true)
        setLocationLabel('GPS location')
        setGeoError(null)
        void refreshReports(pos.coords.latitude, pos.coords.longitude)
      },
      () => {
        setGeoError('Location permission denied or unavailable. Search for your current place instead.')
      },
      { enableHighAccuracy: false, timeout: 5000 },
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || !session) return
    setSubmitting(true)
    setSubmitError(null)
    setSubmittedMsg(null)
    try {
      const created = await createReport(session.accessToken, {
        lat,
        lon,
        band,
        accuracyM,
        consent,
        stationaryOrPassenger,
      })
      setOwnIds((prev) => new Set(prev).add(created.id))
      setSubmittedMsg('Report submitted to FogLens API.')
      await refreshReports()
      onReportsChanged?.()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit report')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!session) return
    try {
      await deleteReport(session.accessToken, id)
      setReports((prev) => prev.filter((r) => r.id !== id))
      onReportsChanged?.()
    } catch (err) {
      setReportsError(err instanceof Error ? err.message : 'Failed to delete report')
    }
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
      <div className="space-y-4">
        {/* Auth Card */}
        <section className="space-y-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          {session ? (
            <div className="flex items-center justify-between text-xs">
              <div>
                <p className="font-medium text-[var(--text-primary)]">
                  Signed in as {session.email}
                </p>
                {session.isLocalDev && (
                  <p className="text-[11px] text-[var(--vis-reduced)]">
                    Local development session only
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  {authMode === 'signin' ? 'Sign in to Report' : authMode === 'signup' ? 'Create Reporter Account' : 'Confirm Your Email'}
                </h2>
                <button
                  type="button"
                  onClick={() => { setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); setAuthError(null); setAuthInfo(null) }}
                  className="text-[11px] text-[var(--accent-mint)] hover:underline"
                >
                  {authMode === 'signin' ? 'Need an account?' : 'Back to sign in'}
                </button>
              </div>
              <input
                type="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
              />
              {authMode === 'confirm' ? (
                <input
                  type="text"
                  required
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  placeholder="Email verification code"
                  aria-label="Email verification code"
                  value={confirmationCode}
                  onChange={(e) => setConfirmationCode(e.target.value)}
                  className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
              ) : (
                <input
                  type="password"
                  required
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
              )}
              {authError && <StateNotice kind="permission-denied" message={authError} />}
              {authInfo && <p className="text-[11px] text-[var(--vis-clear)]">{authInfo}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={!isCognitoConfigured() || authBusy}
                  className="flex-1 rounded bg-[var(--accent-mint)] px-3 py-1.5 font-semibold text-white disabled:opacity-40"
                >
                  {authBusy ? 'Please wait…' : authMode === 'signin' ? 'Sign In' : authMode === 'signup' ? 'Sign Up' : 'Confirm Email'}
                </button>
                {import.meta.env.DEV && !isCognitoConfigured() && (
                  <button
                    type="button"
                    onClick={handleLocalDevSignIn}
                    className="rounded border border-[var(--border-hairline)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Local Dev Sign-In
                  </button>
                )}
              </div>
              {authMode === 'confirm' ? (
                <button type="button" disabled={authBusy || !email.trim()} onClick={() => void handleResendCode()} className="text-[11px] text-[var(--accent-mint)] hover:underline disabled:opacity-40">
                  Resend code
                </button>
              ) : authMode === 'signin' ? (
                <button type="button" onClick={() => { setAuthMode('confirm'); setAuthError(null); setAuthInfo(null) }} className="text-[11px] text-[var(--accent-mint)] hover:underline">
                  Have a verification code?
                </button>
              ) : null}
            </form>
          )}
        </section>

        {/* Report Form */}
        <section className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">Choose report location</h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            If GPS is unavailable, search for a place near where you actually are. Place search uses an approximate map location, not your exact position.
          </p>
          <PlaceSearch label="report location" onSelect={(place) => {
            setLat(place.lat)
            setLon(place.lon)
            setAccuracyM(null)
            setLocationSelected(true)
            setLocationLabel(place.name)
            setGeoError(null)
            void refreshReports(place.lat, place.lon)
          }} />
        </section>
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
        >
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
              {locationSelected
                ? `Approximate Cell Preview: ${quantize(lat).toFixed(2)}, ${quantize(lon).toFixed(2)}`
                : 'Select your current location with GPS or place search before submitting.'}
            </p>
            {locationSelected && (
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {locationLabel} · {accuracyM !== null ? `GPS accuracy: ±${accuracyM} m` : 'Manual place: accuracy unknown'} · Report stored at approximate cell location
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="vis-band" className="block text-xs font-medium text-[var(--text-primary)]">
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
            {submitting ? 'Submitting...' : 'Submit Observation'}
          </button>

          {submitError && <StateNotice kind="unavailable" message={submitError} />}
          {submittedMsg && (
            <p className="flex items-center gap-1.5 text-xs text-[var(--vis-clear)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{submittedMsg}</span>
            </p>
          )}
        </form>
      </div>

      {/* Nearby Observations */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Nearby Community Observations
          </h2>
          <button
            type="button"
            onClick={() => void refreshReports()}
            disabled={!locationSelected}
            className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingReports ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {loadingReports && <StateNotice kind="loading" message="Loading nearby reports..." />}
        {reportsError && <StateNotice kind="unavailable" message={reportsError} />}
        {!locationSelected && <StateNotice kind="empty" message="Choose your current location to see nearby reports." />}
        {locationSelected && !loadingReports && !reportsError && reports.length === 0 && (
          <StateNotice kind="empty" message="No recent community reports in nearby cells." />
        )}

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
                    {new Date(rep.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Cell {rep.lat.toFixed(2)}, {rep.lon.toFixed(2)}
                </p>
              </div>
              {ownIds.has(rep.id) && session && (
                <button
                  type="button"
                  onClick={() => void handleDelete(rep.id)}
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
