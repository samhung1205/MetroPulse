import snapshot from '../data/nearby-v9.json'
import type { PreferenceCategory, TimePeriod } from './types'

type Category = Exclude<PreferenceCategory, 'all'>
type PickRow = (string | number | null)[]
const lists: Record<string, Record<Category, PickRow[][]>> = snapshot.picks
const places: Record<string, { name: string; hours: string | null; parsed: boolean; position: number[]; cuisine: string[] }> = snapshot.places

const gates: Record<string, Record<string, number[]>> = snapshot.exits

export interface NearbyPlace {
  osm: string | null
  source: 'osm' | 'tourism'
  source_id: string
  exit_code: string | null
  exit_position: number[] | null
  position: number[] | null
  cuisine: string[]
  name: string
  category: Category
  kind: string
  nearest_exit_m: number
  opening_hours: string | null
  hours_status: 'overlap' | 'unparsed' | 'unknown'
}

// Only use records from the same snapshot as the preference score.
export function nearbyPlaces(id: string, period: TimePeriod, preference: PreferenceCategory, version: string): NearbyPlace[] {
  const site = lists[id]
  const index = snapshot.periods.indexOf(period)
  if (!Object.hasOwn(lists, id) || index < 0 || version !== snapshot.version) return []
  const groups = preference === 'all' ? Object.keys(site) as Category[] : [preference]
  const candidates: NearbyPlace[] = []
  for (const category of groups) {
    if (!Object.hasOwn(site, category)) return []
    for (const [key, kind, metres, code] of site[category][index]) {
      const ref = String(key)
      const place = places[ref]
      const tourism = ref.startsWith('Attraction_')
      const exit = typeof code === 'string' ? code : null
      candidates.push({
        osm: tourism ? null : ref, source: tourism ? 'tourism' : 'osm', source_id: ref,
        exit_code: exit, exit_position: gates?.[id]?.[exit ?? '-'] ?? null, position: place.position ?? null,
        cuisine: category === 'food' ? place.cuisine ?? [] : [],
        name: place.name, category, kind: String(kind), nearest_exit_m: Number(metres),
        opening_hours: place.hours, hours_status: place.parsed ? 'overlap' : place.hours ? 'unparsed' : 'unknown',
      })
    }
  }
  if (preference !== 'all') return candidates
  // Show one nearby example per category before filling any remaining slots.
  candidates.sort((a, b) => a.nearest_exit_m - b.nearest_exit_m)
  const selected: NearbyPlace[] = []
  const names = new Set<string>()
  for (const distinct of [true, false]) {
    for (const item of candidates) {
      const name = item.name.normalize('NFKC').toLowerCase().replace(/\s/g, '')
      if (names.has(name) || (distinct && selected.some(x => x.category === item.category))) continue
      selected.push(item)
      names.add(name)
      if (selected.length === 3) return selected
    }
  }
  return selected
}
