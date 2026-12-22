// Write public/data/station/<name>.json (one station over every month, year and holiday) and
// src/data/study-index.json (which months, years and holidays exist, and the newest month's top three per period), for the research page.
// PageRank, rank and daily arrivals are copied from public/data/. Arrival and departure totals of the
// years and holidays come from range_od_flow in a local database, opened read-only. Ranges that database does not hold
// keep the totals already in the station files, so a new month needs only its own database (see update_month.py).
// Usage: node scripts/export_station_history.mjs [--check] [--db <file>]   --check: compare only, write nothing
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { DB } from './local_app.mjs'

export const DIR = 'public/data/station/', INDEX = 'src/data/study-index.json'
export const PERIODS = ['morning_peak', 'morning', 'noon', 'afternoon', 'evening_peak', 'night']
const NAMES = { 'lunar-new-year': '春節', 'peace-memorial-day': '和平紀念日', 'qingming-childrens-day': '兒童節和清明節', 'dragon-boat': '端午節', 'mid-autumn': '中秋節', 'national-day': '國慶日' }
const json = f => JSON.parse(readFileSync(f, 'utf8'))

export function stationHistory(path = DB) {
  const months = readdirSync('public/data').filter(d => /^\d{6}$/.test(d)).sort()
  const data = months.map(m => json(`public/data/${m}/stations.json`))
  const ranges = readdirSync('public/data/ranges').map(f => json('public/data/ranges/' + f)).sort((a, b) => a.start.localeCompare(b.start) || a.days - b.days)
  const { stations, ids } = data[0], n = stations.length
  assert.equal(n, 119)
  for (const d of [...data, ...ranges]) { assert.deepEqual(d.stations, stations); assert.deepEqual(d.ids, ids) }

  const db = existsSync(path) ? new DatabaseSync(path, { readOnly: true }) : null, at = new Map(ids.map((id, i) => [id, i])), totals = {}
  db?.exec('PRAGMA query_only=ON')
  const saved = existsSync(DIR) ? stations.map(name => { const f = DIR + name.replaceAll('/', '_') + '.json'; return existsSync(f) ? json(f).ranges : {} }) : []
  for (const r of ranges) {
    const id = r.type === 'year' ? 'year:' + r.id.slice(5) : 'holiday:' + r.id.replace(/-(\d{4})$/, ':$1')
    const row = db?.prepare('SELECT start_date, end_date, day_count, is_complete FROM date_ranges WHERE range_id = ?').get(id)
    if (!row?.is_complete) {
      assert(saved.length && saved.every(s => s[r.id]), `${id} is neither in the database nor in the station files`)
      totals[r.id] = Object.fromEntries(['in', 'out'].map(side => [side, PERIODS.map((_, k) => saved.map(s => s[r.id][side][k]))]))
    } else {
      assert(row.start_date === r.start && row.end_date === r.end && row.day_count === r.days, id)
      const sum = side => {
        const out = PERIODS.map(() => new Array(n).fill(0))
        for (const x of db.prepare(`SELECT ${side}_station_id s, period p, SUM(flow_count) f FROM range_od_flow WHERE range_id = ? GROUP BY 1, 2`).all(id)) out[PERIODS.indexOf(x.p)][at.get(x.s)] = x.f
        return out
      }
      totals[r.id] = { in: sum('to'), out: sum('from') }
    }
    PERIODS.forEach((p, k) => r.arrivals[p].forEach((v, i) => assert(v === null || Math.abs(v - totals[r.id].in[k][i] / r.days) < .051, `${id} ${p} ${stations[i]}`)))
  }

  const files = new Map()
  stations.forEach((name, i) => {
    const series = field => Object.fromEntries(PERIODS.map(p => [p, data.map(d => d[field].all[p][i])]))
    files.set(name.replaceAll('/', '_') + '.json', JSON.stringify({
      name, pagerank: series('pagerank'), rank: series('rank'), arrivals: series('arrivals'),
      // One number per period. in and out are totals of the whole range, same-station trips included.
      ranges: Object.fromEntries(ranges.map(r => {
        const status = r.status[i], shut = status && status !== 'no_arrivals'
        return [r.id, { pagerank: PERIODS.map(p => r.pagerank[p][i]), rank: PERIODS.map(p => r.rank[p][i]),
          in: PERIODS.map((_, k) => status ? null : totals[r.id].in[k][i]), out: PERIODS.map((_, k) => shut ? null : totals[r.id].out[k][i]) }]
      })),
    }) + '\n')
  })
  const events = Object.entries(NAMES).map(([key, name]) => ({ key, name, ranges: ranges.filter(r => r.id.replace(/-\d{4}$/, '') === key).map(r => r.id) }))
  assert.equal(events.flatMap(e => e.ranges).length, ranges.filter(r => r.type === 'holiday').length)
  const last = data.at(-1), leaders = Object.fromEntries(PERIODS.map(p => [p, [1, 2, 3].map(r => stations[last.rank.all[p].indexOf(r)])]))
  const index = JSON.stringify({ months, leaders, ranges: ranges.map(({ id, type, label, start, end, days }) => ({ id, type, label, start, end, days })), events }, null, 1) + '\n'
  return { files, index }
}

if (import.meta.main) {
  const at = process.argv.indexOf('--db'), { files, index } = stationHistory(at > 0 ? process.argv[at + 1] : DB), check = process.argv.includes('--check')
  if (!check) { mkdirSync(DIR, { recursive: true }); for (const [f, text] of files) writeFileSync(DIR + f, text); writeFileSync(INDEX, index) }
  assert.deepEqual(readdirSync(DIR).filter(f => f !== '.DS_Store').sort(), [...files.keys()].sort())
  for (const [f, text] of files) assert.equal(readFileSync(DIR + f, 'utf8'), text, f)
  assert.equal(readFileSync(INDEX, 'utf8'), index)
  console.log(check ? 'Checked' : 'Wrote', files.size, 'stations,', JSON.parse(index).months.length, 'months,', JSON.parse(index).ranges.length, 'years and holidays')
}
