// A recommendation from one single month, for the comparisons made with 2026-08. The website itself uses the total of all months.
import { readFileSync } from 'node:fs'
const json = f => JSON.parse(readFileSync(f, 'utf8'))
export const monthRanks = (m, d = json(`public/data/${m}/stations.json`)) => ({ ids: d.ids, stations: d.stations, start: `${m.slice(0, 4)}-${m.slice(4)}-01`, pagerank: d.pagerank.all })
/** Average passengers a day from one station, most first. */
export const monthFlows = (m, origin, period) => (json(`public/data/${m}/od/${origin.replaceAll('/', '_')}.json`).all[period] ?? []).map(([name, n]) => ({ name, count: n, perDay: n }))
