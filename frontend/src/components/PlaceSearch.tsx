import { useRef, useState, type FormEvent } from 'react'
import { searchPlaces, type PlaceMatch } from '../api/places'

export function PlaceSearch({
  label,
  onSelect,
}: {
  label: string
  onSelect: (place: PlaceMatch) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceMatch[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef(0)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const id = ++requestId.current
    setLoading(true)
    setError('')
    setResults([])
    try {
      const matches = await searchPlaces(query)
      if (id !== requestId.current) return
      setResults(matches)
      if (!matches.length) setError('No places found. Try a more specific name.')
    } catch (err) {
      if (id === requestId.current) setError(err instanceof Error ? err.message : 'Place search failed.')
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }

  return (
    <div className="space-y-1.5">
      <form onSubmit={submit} role="search" aria-label={`Search ${label}`} className="flex gap-1.5">
        <input
          type="search"
          value={query}
          onChange={(event) => {
            requestId.current++
            setQuery(event.target.value)
            setResults([])
            setError('')
            setLoading(false)
          }}
          placeholder={`Search ${label} place`}
          aria-label={`${label} place name`}
          className="min-w-0 flex-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
        />
        <button type="submit" disabled={loading || query.trim().length < 3} className="rounded bg-[var(--accent-mint)] px-2.5 text-xs font-medium text-white disabled:opacity-50">
          {loading ? 'Searching…' : 'Search'}
        </button>
      </form>
      {error && <p role="status" className="text-[11px] text-[var(--vis-low)]">{error}</p>}
      {results.length > 0 && (
        <ul aria-label={`${label} place results`} className="max-h-40 overflow-y-auto rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {results.map((place, index) => (
            <li key={`${place.lat}-${place.lon}-${index}`}>
              <button
                type="button"
                onClick={() => {
                  requestId.current++
                  onSelect(place)
                  setQuery(place.name)
                  setResults([])
                }}
                className="w-full border-b border-[var(--border-hairline)] px-2.5 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] last:border-0"
              >
                {place.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[10px] text-[var(--text-secondary)]">
        Search data © <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
      </p>
    </div>
  )
}
