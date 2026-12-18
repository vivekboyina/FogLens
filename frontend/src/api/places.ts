export interface PlaceMatch {
  name: string
  lat: number
  lon: number
}

// A single shared queue keeps consecutive searches in this browser at least 1s apart.
let nextSearchAt = 0
let searchQueue: Promise<void> = Promise.resolve()
const cache = new Map<string, PlaceMatch[]>()
const endpoint = (import.meta.env.VITE_GEOCODING_BASE_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '')

export async function searchPlaces(query: string): Promise<PlaceMatch[]> {
  const trimmed = query.trim()
  if (trimmed.length < 3) throw new Error('Enter at least 3 characters.')
  const key = trimmed.toLowerCase()
  const cached = cache.get(key)
  if (cached) return cached

  let release!: () => void
  const turn = new Promise<void>((resolve) => { release = resolve })
  const previous = searchQueue
  searchQueue = turn
  await previous

  try {
    const wait = Math.max(0, nextSearchAt - Date.now())
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
    nextSearchAt = Date.now() + 1100

    const params = new URLSearchParams({ q: trimmed, format: 'jsonv2', limit: '5' })
    const response = await fetch(`${endpoint}/search?${params}`, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error('Place search is unavailable. Try again or pick on the map.')
    const data: unknown = await response.json()
    if (!Array.isArray(data)) throw new Error('Place search returned an unexpected response.')
    const places = data.flatMap((item): PlaceMatch[] => {
      const lat = Number(item?.lat)
      const lon = Number(item?.lon)
      return typeof item?.display_name === 'string' && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
        ? [{ name: item.display_name, lat, lon }]
        : []
    })
    cache.set(key, places)
    return places
  } finally {
    release()
  }
}
