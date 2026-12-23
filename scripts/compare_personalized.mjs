// Offline only: four ways to compute 「特別常去」, everything else in the homepage formula unchanged.
//   a  share ÷ PageRank (in use)      b  share ÷ share of all arrivals
//   c  Personalized PageRank ÷ PageRank, damping 0.85 / 0.7 / 0.5      d  share only
// Personalized PageRank restarts at the origin: π = γ π P + (1 − γ) e_origin, same matrix P as the stored PageRank.
// Reads the local corrected database read-only. Usage: node scripts/compare_personalized.mjs [--json <file>]
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'
import { DB } from './local_app.mjs'
import { monthFlows, monthRanks } from './month_query.mjs'

const out = await build({ stdin: { contents: "export * from './src/home/engine.ts'; export { rankTrial } from './src/lib/trial.ts'; export * from './src/home/page.ts'", resolveDir: '.', loader: 'ts' }, bundle: true, write: false, format: 'esm' })
const { recommendFrom, tripsFrom, rankTrial, HOME_PERIODS, HOME_PREFERENCES } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'))
const MONTH = '202608', DAMPING = [.85, .7, .5]
const json = f => JSON.parse(readFileSync(f, 'utf8'))
const month = json(`public/data/${MONTH}/stations.json`), info = json('public/data/station-info.json')
const od = Object.fromEntries(month.stations.map(n => [n, json(`public/data/${MONTH}/od/${n.replaceAll('/', '_')}.json`)]))
const { ids, stations } = month, N = ids.length, at = new Map(ids.map((id, i) => [id, i])), byName = new Map(stations.map((n, i) => [n, i]))
const periods = HOME_PERIODS.map(p => p[0]), preferences = HOME_PREFERENCES.map(p => p[0])

// ---------- (1 − γ)(I − γP)⁻¹: row i is the Personalized PageRank of origin i.
function inverse(m) {
  const a = m.map((row, i) => Float64Array.from({ length: 2 * N }, (_, j) => j < N ? row[j] : +(j - N === i)))
  for (let c = 0; c < N; c++) {
    let p = c; for (let r = c + 1; r < N; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r
    ;[a[c], a[p]] = [a[p], a[c]]
    const d = a[c][c]; for (let j = c; j < 2 * N; j++) a[c][j] /= d
    for (let r = 0; r < N; r++) { const f = a[r][c]; if (r !== c && f) for (let j = c; j < 2 * N; j++) a[r][j] -= f * a[c][j] }
  }
  return a.map(row => row.slice(N))
}
const db = new DatabaseSync(DB, { readOnly: true })
const ppr = {}, pr = {}
for (const period of periods) {
  const flow = ids.map(() => new Float64Array(N))
  for (const r of db.prepare('SELECT from_station_id a, to_station_id b, flow_count n FROM range_od_flow WHERE range_id = ? AND period = ?').all('month:2026-08', period)) flow[at.get(r.a)][at.get(r.b)] += r.n
  const P = flow.map(row => { const s = row.reduce((x, y) => x + y, 0); assert(s > 0); return row.map(v => v / s) })
  const saved = new Map(db.prepare('SELECT station_id id, pr_value v FROM range_pagerank WHERE range_id = ? AND period = ?').all('month:2026-08', period).map(r => [r.id, r.v]))
  ppr[period] = {}; pr[period] = {}
  for (const g of DAMPING) {
    const M = inverse(P.map((row, i) => row.map((v, j) => +(i === j) - g * v))).map(row => row.map(v => (1 - g) * v))
    for (const row of M) assert(Math.abs(row.reduce((x, y) => x + y, 0) - 1) < 1e-9 && row.every(v => v > -1e-12))
    ppr[period][g] = M
    // Restarting uniformly is the average of restarting at each origin, so this mean IS ordinary PageRank.
    pr[period][g] = ids.map((_, j) => M.reduce((x, row) => x + row[j], 0) / N)
  }
  ids.forEach((id, j) => {
    assert(Math.abs(pr[period][.85][j] - saved.get(id)) < 1e-9, 'stored PageRank')
    const v = month.pagerank.all[period][j]; if (v !== null) assert(Math.abs(v - saved.get(id)) < 1e-6)
  })
  // Independent check of one row by plain iteration.
  const o = at.get('BL12'); let x = ids.map((_, i) => +(i === o))
  for (let k = 0; k < 300; k++) { const y = new Array(N).fill(0); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) y[j] += .85 * x[i] * P[i][j]; y[o] += .15; x = y }
  x.forEach((v, j) => assert(Math.abs(v - ppr[period][.85][o][j]) < 1e-9))
}

// ---------- The raw value of 「特別常去」 for every destination, or null when the site shows 資料不足.
const total = Object.fromEntries(periods.map(p => [p, month.arrivals.all[p].reduce((a, b) => a + (b ?? 0), 0)]))
const shares = {}
for (const o of stations) for (const p of periods) {
  const rows = od[o].all?.[p]; if (!rows) continue
  const sum = rows.reduce((a, r) => a + r[1], 0), v = new Array(N).fill(0)
  for (const [n, c] of rows) v[byName.get(n)] = c / sum
  shares[[o, p]] = v
}
const often = {
  a: (p, o, j, s) => s ? s / month.pagerank.all[p][j] : null,
  b: (p, o, j, s) => s ? s / (month.arrivals.all[p][j] / total[p]) : null,
  'c 0.85': (p, o, j) => ppr[p][.85][o][j] / month.pagerank.all[p][j],
  'c 0.7': (p, o, j) => ppr[p][.7][o][j] / month.pagerank.all[p][j],
  'c 0.5': (p, o, j) => ppr[p][.5][o][j] / month.pagerank.all[p][j],
  d: (p, o, j, s) => s || null,
  // Not one of the four: PageRank with the same damping below the line, to see whether that choice matters.
  'c 0.7*': (p, o, j) => ppr[p][.7][o][j] / pr[p][.7][j],
  'c 0.5*': (p, o, j) => ppr[p][.5][o][j] / pr[p][.5][j],
}
const pagerank = new Map(ids.map((id, i) => [id, Object.fromEntries(periods.map(p => [p, month.pagerank.all[p][i]]).filter(x => x[1] !== null))]))
const base = stations.map((name, i) => ({ station: { id: ids[i], name_zh: name },
  tags: Object.entries(info.stations[name].features ?? {}).map(([c, [score, reason]]) => ({ station_id: ids[i], tag_category: c, tag_score: score, tag_reason: reason })) }))
const known = (p, j) => month.pagerank.all[p][j] !== null

const results = Object.fromEntries(Object.keys(often).map(k => [k, new Map()]))
for (const origin of stations) {
  const o = byName.get(origin), trips = tripsFrom(ids[o]), candidates = base.map(c => ({ ...c, travelCost: trips.get(c.station.id) ?? null }))
  for (const period of periods) {
    const share = shares[[origin, period]]; if (!share) continue
    for (const [kind, f] of Object.entries(often)) {
      // rankTrial computes count ÷ total ÷ PageRank. These counts, with the filler making the total 1, give it exactly the wanted value.
      const flow = new Map(); let sum = 0
      ids.forEach((id, j) => { const v = j === o || !known(period, j) ? null : f(period, o, j, share[j]); if (v !== null) { const c = v * month.pagerank.all[period][j]; flow.set(id, { flow_count: c }); sum += c } })
      flow.set('filler', { flow_count: 1 - sum })
      for (const preference of preferences) {
        const r = rankTrial({ origin: ids[o], period, preference, candidates, pagerank, flow, startDate: '2026-08-01' }, 3)
        results[kind].set([origin, period, preference].join(), r.recommendations.map(x => ({ name: x.station.name_zh, stops: x.trip.station_count, transfers: x.trip.transfer_count })))
      }
    }
  }
}
const keys = [...results.a.keys()]
assert.equal(keys.length, 118 * 36)
for (const k of keys) {   // a must be exactly what the homepage shows
  const [origin, period, preference] = k.split(',')
  assert.deepEqual(results.a.get(k).map(x => x.name), recommendFrom({ ranks: monthRanks(MONTH, month), flows: monthFlows(MONTH, origin, period), info, origin, period, preference }).picks.map(x => x.name), k)
}

// ---------- Tables
const pct = n => (n / keys.length * 100).toFixed(1) + '%'
const names = (kind, k) => results[kind].get(k).map(x => x.name)
const differ = (x, y) => ({
  list: keys.filter(k => names(x, k).sort().join() !== names(y, k).sort().join()).length,
  first: keys.filter(k => names(x, k)[0] !== names(y, k)[0]).length })
const main = ['a', 'b', 'c 0.85', 'c 0.7', 'c 0.5', 'd']
const report = { queries: keys.length, pairs: [], first: {}, trips: {}, examples: {}, correlation: {}, same_damping: {} }
for (let i = 0; i < main.length; i++) for (let j = i + 1; j < main.length; j++) { const r = differ(main[i], main[j]); report.pairs.push([main[i], main[j], pct(r.list), pct(r.first)]) }
for (const g of ['0.7', '0.5']) { const r = differ(`c ${g}`, `c ${g}*`), s = differ('a', `c ${g}*`); report.same_damping[g] = { from_c: pct(r.list), first: pct(r.first), from_a: pct(s.list) } }
for (const kind of main) {
  const count = {}; let stops = 0, transfers = 0, picks = 0, firstStops = 0
  for (const k of keys) { const r = results[kind].get(k); count[r[0].name] = (count[r[0].name] ?? 0) + 1; firstStops += r[0].stops; for (const x of r) { stops += x.stops; transfers += x.transfers; picks++ } }
  const order = Object.entries(count).sort((x, y) => y[1] - x[1])
  report.first[kind] = { distinct: order.length, top: order.slice(0, 8).map(([n, c]) => [n, c, pct(c)]) }
  report.trips[kind] = { stops: (stops / picks).toFixed(2), transfers: (transfers / picks).toFixed(2), first_stops: (firstStops / keys.length).toFixed(2) }
}
for (const origin of ['台北車站', '淡水', '板橋', '南勢角']) for (const [preference, label] of HOME_PREFERENCES)
  (report.examples[origin] ??= {})[label] = Object.fromEntries(main.map(kind => [kind, names(kind, [origin, 'afternoon', preference].join())]))

// ---------- Correlations, one per origin and period, over the destinations the site scores.
const pearson = (x, y) => { const m = v => v.reduce((a, b) => a + b, 0) / v.length, mx = m(x), my = m(y); let a = 0, b = 0, c = 0; x.forEach((v, i) => { a += (v - mx) * (y[i] - my); b += (v - mx) ** 2; c += (y[i] - my) ** 2 }); return a / Math.sqrt(b * c) }
const ranks = v => { const o = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]), r = []; for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j][0] === o[i][0]) j++; for (let k = i; k < j; k++) r[o[k][1]] = (i + j - 1) / 2; i = j } return r }
const summary = v => { const s = [...v].sort((a, b) => a - b), q = f => +s[Math.round(f * (s.length - 1))].toFixed(4); return { median: q(.5), p5: q(.05), p95: q(.95), min: q(0) } }
let zero = 0, cells = 0
const term = v => Math.log(1 + Math.min(6, v))
for (const g of [...DAMPING]) {
  const c = { pearson: [], spearman: [], vs_pagerank: [], term_pearson: [], term_spearman: [], term_b: [] }
  for (const [key, share] of Object.entries(shares)) {
    const [origin, p] = key.split(','), o = byName.get(origin)
    const js = ids.map((_, j) => j).filter(j => j !== o && known(p, j)), x = js.map(j => ppr[p][g][o][j]), y = js.map(j => share[j]), z = js.map(j => month.pagerank.all[p][j])
    if (g === .85) { cells += js.length; zero += y.filter(v => !v).length }
    c.pearson.push(pearson(x, y)); c.spearman.push(pearson(ranks(x), ranks(y))); c.vs_pagerank.push(pearson(x, z))
    const tx = x.map((v, i) => term(v / z[i])), ty = y.map((v, i) => term(v / z[i]))   // the value that enters the score
    c.term_pearson.push(pearson(tx, ty)); c.term_spearman.push(pearson(ranks(tx), ranks(ty)))
  }
  report.correlation[g] = Object.fromEntries(Object.entries(c).filter(e => e[1].length).map(([k, v]) => [k, summary(v)]))
}
report.no_direct_trips = `${zero} / ${cells}`
{ // Is dividing by PageRank much different from dividing by arrivals?
  const v = [], w = []
  for (const [key, share] of Object.entries(shares)) { const [origin, p] = key.split(','), o = byName.get(origin), js = ids.map((_, j) => j).filter(j => j !== o && known(p, j) && share[j]); const x = js.map(j => term(often.a(p, o, j, share[j]))), y = js.map(j => term(often.b(p, o, j, share[j]))); v.push(pearson(x, y)); w.push(pearson(ranks(x), ranks(y))) }
  report.a_vs_b = { pearson: summary(v), spearman: summary(w) }
}
const file = process.argv[process.argv.indexOf('--json') + 1]
if (process.argv.includes('--json')) writeFileSync(file, JSON.stringify(report, null, 1))
console.log(JSON.stringify(report, (k, v) => k === 'examples' ? undefined : v, 0).replace(/("(first|trips|correlation|same_damping|a_vs_b|no_direct_trips)":\{?)/g, '\n$1').replace(/\],\[/g, ']\n['))
for (const [o, v] of Object.entries(report.examples)) for (const l of ['不限', '景點', '美食']) console.log(o, l, main.map(k => k + '=' + v[l][k].join('、')).join(' | '))
