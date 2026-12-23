// The adopted homepage formula, end to end: current source, corrected local database (read-only).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bundle, localApp } from './local_app.mjs'
import { compare } from './compare_formulas.mjs'

const { app, env, db, log } = await localApp()
const PREFS = ['attraction', 'food', 'shopping', 'nightlife', 'family']
async function ask(params, status = 200) {
  const r = await app.request('/api/recommend?' + new URLSearchParams({ model: 'trial', year: 2026, month: 8, time_period: 'afternoon', ...params }), {}, env)
  const body = await r.json()
  assert.equal(r.status, status, JSON.stringify(body))
  return body
}

// 1. The route gives the same 75 answers as the comparison the formula was chosen from.
const chosen = await compare()
const code = Object.fromEntries(db.prepare('SELECT id, name_zh FROM stations ORDER BY id DESC').all().map(r => [r.name_zh, r.id]))
const label = Object.fromEntries(Object.entries(chosen.preferences).map(([k, v]) => [v, k]))
let checked = 0
for (const q of chosen.queries) {
  const { recommendations: rows, metadata } = await ask({ from: code[q.from], preference: label[q.preference] })
  assert.equal(metadata.model, 'trial')
  assert.equal(metadata.eligible_stations, q.eligible, q.from + q.preference)
  assert.deepEqual(rows.map(r => r.station.name_zh), q.trial.map(r => r.name), q.from + ' ' + q.preference)
  for (const [i, r] of rows.entries()) {
    assert(Math.abs(r.total_score - q.trial[i].score) < 0.002, `${q.from} ${q.preference} ${r.total_score} ${q.trial[i].score}`)
    const b = r.score_breakdown
    assert(b.preference_match.raw >= 0.6)
    assert(Math.abs(b.popularity.weighted + b.connectivity.weighted + b.preference_match.weighted - b.travel_cost.weighted - r.total_score) < 0.0003)
  }
  checked++
}
assert.equal(checked, 75)

// 2. No place data: not in the formula's own code, not in the queries, not in the answers.
const { inputs } = await bundle('src/lib/trial.ts')
assert.deepEqual(inputs.sort(), ['src/lib/network.ts', 'src/lib/normalizer.ts', 'src/lib/trial.ts', 'src/lib/types.ts'])
const mixed = /openstreetmap|osm|preference-snapshot|nearby|place_evidence|出口直線|tourism/i
log.length = 0
for (const preference of [...PREFS, 'all']) {
  const body = await ask({ from: 'BL11', preference, places: '1' })   // even when a caller asks for places
  assert.doesNotMatch(JSON.stringify(body), mixed, preference)
  assert.equal(body.metadata.profile_version, null)
  assert.equal(body.metadata.eligible_stations, preference === 'all' ? 118 : body.metadata.eligible_stations)
  assert.equal(body.metadata.model, 'trial')
}
assert(log.every(sql => !/pagerank_scores|transition_matrix|travel_costs/.test(sql)), 'demo tables')
// Replace both place files with bombs: any read of them throws.
{
  const { build } = await import('esbuild')
  const out = await build({ entryPoints: ['src/index.ts'], bundle: true, write: false, format: 'esm', plugins: [{ name: 'bombs', setup(b) {
    b.onLoad({ filter: /src\/data\/(preference-snapshot|nearby-v9)\.json$/ }, () => ({ loader: 'js', contents: `
      const bomb = () => new Proxy({}, { get(_, k) { if (typeof k === 'symbol') return undefined; throw Error('place data read: ' + k) }, has() { throw Error('place data read') } })
      export default { version: 'bomb', stations: bomb(), shared: bomb(), periods: bomb(), picks: bomb(), places: bomb(), exits: bomb() }` }))
  } }] })
  const sealed = (await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'))).default
  const { error } = console
  console.error = () => {}   // the diverse call is meant to fail
  for (const [model, preference, status] of [...PREFS.map(p => ['trial', p, 200]), ['trial', 'all', 200], ['diverse', 'food', 500]]) {
    const r = await sealed.request(`/api/recommend?from=BL11&time_period=night&preference=${preference}&model=${model}&places=1&year=2026&month=8`, {}, env).catch(() => ({ status: 500 }))
    if (status === 200) assert.equal(r.status, 200, model + preference)
    else assert.notEqual(r.status, 200, 'the bomb must catch diverse')
  }
  console.error = error
}

// 3. Every origin, period and range kind: eligible stations only, never the origin, nothing invented.
const origins = db.prepare("SELECT DISTINCT station_id AS id FROM real_pagerank WHERE year=2026 AND month=8").all().map(r => r.id)
assert.equal(origins.length, 119)
let fewest = Infinity
for (const from of origins) for (const time_period of ['morning_peak', 'night']) {
  const { recommendations: rows, metadata, query } = await ask({ from, time_period, preference: 'nightlife' })
  fewest = Math.min(fewest, metadata.eligible_stations)
  assert.equal(rows.length, 5)
  assert(rows.every(r => r.station.name_zh !== query.from_station.name && r.score_breakdown.preference_match.raw >= 0.6))
}
for (const scope of [{ range_type: 'year', year: 2025 }, { range_type: 'holiday', event_key: 'lunar-new-year', year: 2026 }]) {
  const r = await app.request('/api/recommend?' + new URLSearchParams({ model: 'trial', from: 'BL11', time_period: 'afternoon', preference: 'food', ...scope }), {}, env)
  const body = await r.json()
  assert.equal(r.status, 200); assert.equal(body.metadata.model, 'trial'); assert.equal(body.recommendations.length, 5)
}
assert.deepEqual((await ask({ from: 'R10', preference: 'food' })).recommendations, (await ask({ from: 'BL12', preference: 'food' })).recommendations)
// 廣慈/奉天宮 opened on 2026-08-30: no heat, no "often", in either direction.
const near = (await ask({ from: 'R02', preference: 'family', top_n: 20 })).recommendations.find(r => r.station.id === 'R01')
assert.equal(near.score_breakdown.popularity.raw, null)
assert.equal(near.score_breakdown.connectivity.raw, null)
const fromNew = await ask({ from: 'R01', preference: 'family' })
assert.equal(fromNew.metadata.origin_flow_available, false)
assert(fromNew.recommendations.every(r => r.flow_status === 'no_origin' && r.score_breakdown.connectivity.weighted === 0))

// 4. Fewer than three matches: only the real ones come back, and the page says why.
const { module: { rankTrial } } = await bundle('src/lib/trial.ts')
const { module: { tripsFrom } } = await bundle('src/lib/network.ts')
const ids = ['BL11', 'BL12', 'R11', 'R15']
const periods = ['morning_peak', 'morning', 'noon', 'afternoon', 'evening_peak', 'night']
const small = scores => rankTrial({
  origin: 'BL11', period: 'night', preference: 'food', startDate: '2026-08-01',
  candidates: ids.map((id, i) => ({ station: { id, name_zh: id }, travelCost: tripsFrom('BL11').get(id),
    tags: scores[i] === null ? [] : [{ station_id: id, tag_category: 'food', tag_score: scores[i], tag_reason: '' }] })),
  pagerank: new Map(ids.map((id, i) => [id, Object.fromEntries(periods.map((p, j) => [p, 0.1 + 0.02 * i + 0.01 * j * (i % 2)]))])),
  flow: new Map(ids.map((id, i) => [id, { flow_count: 10 + i }])),
}, 5)
for (const [scores, expected] of [[[0.9, 0.6, 0.59, 0.8], 2], [[0.9, 0.59, 0.3, null], 0]]) {
  const r = small(scores)
  assert.equal(r.eligible, expected); assert.equal(r.recommendations.length, expected)
}
// 「不限」: mean of five scores, no threshold; a station without all five gets nothing for this item.
{
  const pool = [['BL11', [1, .5, .5, .5, .5]], ['BL12', [.2, .2, .2, .2, .2]], ['R11', []], ['R15', [1]]]
  const cats = ['attraction', 'food', 'shopping', 'nightlife', 'family']
  const r = rankTrial({ origin: 'BL12', period: 'night', preference: 'all', startDate: '2026-08-01',
    candidates: pool.map(([id, v]) => ({ station: { id, name_zh: id }, travelCost: tripsFrom('BL12').get(id),
      tags: v.map((tag_score, i) => ({ station_id: id, tag_category: cats[i], tag_score, tag_reason: cats[i] })) })),
    pagerank: new Map(pool.map(([id], i) => [id, Object.fromEntries(periods.map((p, j) => [p, .2 + .01 * i * j]))])),
    flow: new Map(pool.map(([id], i) => [id, { flow_count: 10 + i }])) }, 5)
  assert.equal(r.eligible, 3)
  const raw = Object.fromEntries(r.recommendations.map(x => [x.station.id, x.score_breakdown.preference_match]))
  assert.deepEqual([raw.BL11.raw, raw.R11.raw, raw.R15.raw], [.6, null, null])
  assert.equal(raw.R11.weighted, 0)
  assert.match(r.recommendations.find(x => x.station.id === 'BL11').reasons[0], /景點：attraction/)
}
for (const [from, expected] of Object.entries(chosen.all_a.top)) {
  const { recommendations: rows } = await ask({ from: code[from], preference: 'all' })
  assert.deepEqual(rows.map(r => r.station.name_zh), expected.map(r => r.name), from)
  rows.forEach((r, i) => assert(Math.abs(r.total_score - expected[i].score) < 0.002))
}

// 5. /method: numbers and sentences come from the data file, without any threshold.
const method = await (await app.request('/method', {}, env)).text()
const { module: arrivals } = await bundle('src/lib/arrivals.ts')
const page = JSON.parse(readFileSync('src/data/pagerank-arrivals.json', 'utf8'))
const sentence = arrivals.describeArrivals(page.rows)
assert(method.includes(sentence)); assert.match(sentence, /^相關係數最高的是.+最低的是.+單站差距最大的是.+%。$/)
assert.match(method, /不代表 PageRank 比較準/)
assert.doesNotMatch(method, /幾乎一樣|門檻的理由|<script/)
for (const r of page.rows) assert(method.includes(`<td>${r.pearson.toFixed(4)}</td>`))
for (const w of ['0.45 × 偏好', '0.20 × norm(min(1.8, 時段熱度))', '0.15 × norm(ln(1 + min(6, 特別常去)))', '0.20 × norm(旅行成本)']) assert(method.includes(w), w)
assert.doesNotMatch(method, /0\.55|800 公尺/)
db.close()
console.log('Trial formula OK: 75 queries match, place data unused,', origins.length * 2, 'origin/period checks, fewest eligible', fewest)
