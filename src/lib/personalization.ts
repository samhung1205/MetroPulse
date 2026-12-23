import profile from '../data/preference-snapshot.json'
import { DEFAULT_WEIGHTS, PREFERENCE_LABELS } from './types'
import type { PreferenceCategory, RecommendationResult, StationTag, TimePeriod } from './types'

type Group = Exclude<PreferenceCategory, 'all'>
type Entry = { count: number; hours: number; values: number[] }
const groups: Group[] = ['attraction', 'food', 'shopping', 'nightlife', 'family']
const sites: Record<string, Record<Group, Entry>> = profile.stations
const shared: Record<Group, Record<string, number>> = profile.shared
const penalty = 0.12
export const profileVersion = profile.version

export function preferenceWeights(group: PreferenceCategory) {
  return group === 'all' ? DEFAULT_WEIGHTS : { w1: .05, w2: .10, w3: .55, w4: .30 }
}

// Missing/sparse samples shrink to a neutral prior, never to a fabricated place count.
export function placeTags(id: string, period: TimePeriod): StationTag[] {
  const index = profile.periods.indexOf(period)
  return groups.map(tag_category => {
    const row = sites[id]?.[tag_category]
    const count = row?.count ?? 0
    const score = row?.values[index] ?? .5
    const label = PREFERENCE_LABELS[tag_category]
    const reason = !count ? '周邊地點資料不足，暫採中間分數。'
      : '距捷運出口直線 800 公尺內收錄 ' + count + ' 筆' + label + '地點。'
        + (count < 3 ? '樣本少，分數已向中間值調整。'
          : row.hours >= 3 ? '其中 ' + row.hours + ' 筆提供可用的時段資料。' : '營業時間資料不足，僅依地點特色評分。')
    return { station_id: id, tag_category, tag_score: .5 + Math.min(1, count / 3) * (score - .5), tag_reason: reason }
  })
}

function overlap(a: string, b: string, group: Group): number | null {
  const x = sites[a]?.[group].count
  const y = sites[b]?.[group].count
  if (!x || !y) return null
  const common = shared[group][a < b ? a + '/' + b : b + '/' + a] ?? 0
  return common / (x + y - common)
}

/** Keep rank one. Reassess ranks 2–5 against already chosen places, with stable ties. */
export function selectAlternatives(ranked: RecommendationResult[], group: PreferenceCategory, limit: number) {
  if (group === 'all') return ranked.slice(0, limit)
  const pool = ranked.slice(0, 15)
  const chosen: RecommendationResult[] = []
  while (pool.length && chosen.length < Math.min(limit, 5)) {
    let best = 0
    let bestValue = -Infinity
    let maxOverlap: number | null = 0
    for (const [i, candidate] of pool.entries()) {
      const similarities = chosen.map(r => overlap(candidate.station.id, r.station.id, group))
      const similarity = similarities.includes(null) ? null : Math.max(0, ...similarities.map(x => x ?? 1))
      const value = candidate.total_score - penalty * (similarity ?? 1)
      if (value > bestValue) {
        best = i
        bestValue = value
        maxOverlap = similarity
      }
    }
    const [item] = pool.splice(best, 1)
    const site = sites[item.station.id]?.[group]
    chosen.push({
      ...item, rank: chosen.length + 1,
      place_evidence: {
        count: site?.count ?? 0, hours_known: site?.hours ?? 0,
        base_rank: item.rank, max_overlap: maxOverlap, selection_score: Number(bestValue.toFixed(6)),
      },
    })
  }
  // The experiment only reranks Top 5. Preserve base order for extended API requests.
  return [...chosen, ...pool, ...ranked.slice(15)].slice(0, limit)
    .map((item, i) => ({ ...item, rank: i + 1 }))
}
