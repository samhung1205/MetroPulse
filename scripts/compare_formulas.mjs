// Compare recommendation formulas on the fixed 75 queries. Local files only: no D1 client, no network.
// Usage: node scripts/compare_formulas.mjs [output.json]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const MONTH = '202608', KIND = 'all', PERIOD = 'afternoon', TOP = 5, MIN_PREF = 0.6
const ORIGINS = '台北車站 西門 中山 淡水 北投 士林 龍山寺 市政府 松山 公館 動物園 板橋 新店 南勢角 南港展覽館'.split(' ')
const PREFS = { attraction: '景點', food: '美食', shopping: '購物', nightlife: '夜生活', family: '親子' }
const SHOW = ['台北車站', '淡水', '板橋', '南勢角']

// --- Data: the static month and the site's own tables (seed.sql + migrations), in memory.
const dir = 'public/data/' + MONTH
const S = JSON.parse(readFileSync(dir + '/stations.json', 'utf8'))
const od = name => JSON.parse(readFileSync(dir + '/od/' + name.replaceAll('/', '_') + '.json', 'utf8'))[KIND]?.[PERIOD]
const db = new DatabaseSync(':memory:')
const migrations = readdirSync('migrations').filter(f => f.endsWith('.sql')).sort()
db.exec(readFileSync('migrations/' + migrations[0], 'utf8'))
db.exec(readFileSync('seed.sql', 'utf8'))
for (const f of migrations.slice(1)) db.exec(readFileSync('migrations/' + f, 'utf8'))
const stationRows = db.prepare('SELECT * FROM stations ORDER BY line, station_number').all()
const nameOf = new Map(stationRows.map(r => [r.id, r.name_zh]))
const idOf = new Map(S.stations.map((n, i) => [n, S.ids[i]]))
for (const [n, id] of idOf) if (nameOf.has(id)) assert.equal(nameOf.get(id), n)
const siteOrder = stationRows.map(r => S.ids.indexOf(r.id)).filter(i => i >= 0)
const missingRows = S.ids.filter(id => !nameOf.has(id))

const tags = new Map()   // name -> {category: score}
for (const t of db.prepare('SELECT * FROM station_tags').all()) {
  const n = nameOf.get(t.station_id)
  assert(!tags.get(n)?.[t.tag_category], 'duplicate tag for ' + n)
  tags.set(n, { ...tags.get(n), [t.tag_category]: t.tag_score })
}
const pref = (n, c) => tags.get(n)?.[c] ?? 0.1   // 0.1: the site's own rule for a station without a tag

const PR = Object.fromEntries(S.stations.map((n, i) => [n, S.pagerank[KIND][PERIOD][i]]))
const heat = Object.fromEntries(S.stations.map((n, i) => {
  const all = Object.values(S.pagerank[KIND]).map(v => v[i])
  return [n, all.includes(null) ? null : PR[n] / (all.reduce((a, b) => a + b, 0) / all.length)]
}))
const share = {}
for (const n of ORIGINS) {
  const rows = od(n), total = rows.reduce((s, r) => s + r[1], 0)
  share[n] = new Map(rows.map(([to, v]) => [to, v / total]))
}

// --- Bundle the real code of main (online) and of this checkout.
const days = S.days[KIND]
const tmp = mkdtempSync(join(tmpdir(), 'compare-'))
async function load(entry, out) {
  await build({ entryPoints: [entry], outfile: out, bundle: true, format: 'esm', platform: 'node',
    logLevel: 'error', nodePaths: [resolve('node_modules')] })
  return import(pathToFileURL(out))
}
let online, local, network
try {
  mkdirSync(tmp + '/main')
  execFileSync('tar', ['-x', '-C', tmp + '/main'], { input: execFileSync('git', ['archive', '2c81274', 'src'], { maxBuffer: 1e9 }) })   // the last commit of the previous site
  online = (await load(tmp + '/main/src/routes/recommend.ts', tmp + '/online.mjs')).default
  local = await load('src/lib/recommender.ts', tmp + '/local.mjs')
  network = await load('src/lib/network.ts', tmp + '/network.mjs')
} finally { rmSync(tmp, { recursive: true, force: true }) }

// --- Fill the online route's tables from the static files. Null PageRank gets the month's minimum,
// as an importer without arrivals would store, so the route cannot fall back to demo values.
db.prepare("INSERT INTO data_months(year,month,label) VALUES(2026,8,'2026年8月')").run()
const minPr = Math.min(...Object.values(PR).filter(v => v !== null))
const putPr = db.prepare('INSERT INTO real_pagerank VALUES(?,?,2026,8,?,?,0)')
S.ids.forEach((id, i) => putPr.run(id, PERIOD, PR[S.stations[i]] ?? minPr, S.rank[KIND][PERIOD][i]))
const putOd = db.prepare('INSERT INTO real_od_flow VALUES(?,?,?,2026,8,?)')
for (const n of ORIGINS) for (const [to, v] of od(n)) putOd.run(idOf.get(n), idOf.get(to), PERIOD, Math.round(v * days))
const env = { mrt_rank_db: { prepare(sql) {
  assert.match(sql, /^\s*SELECT/i)
  const st = db.prepare(sql)
  const bind = (...a) => ({ first: async () => st.get(...a) ?? null, all: async () => ({ results: st.all(...a) }) })
  return { bind, ...bind() }
} } }

const trip = (a, b) => network.tripsFrom(idOf.get(a)).get(idOf.get(b))
const minutes = t => 2 * t.station_count + 3 * t.transfer_count   // the site's seed rule; an estimate
const norm = (v, all) => { const a = Math.min(...all), b = Math.max(...all); return b > a ? (v - a) / (b - a) : 0 }

async function onlineTop(from, c) {
  const r = await online.request(`/?from=${idOf.get(from)}&time_period=${PERIOD}&preference=${c}&top_n=20&year=2026&month=8&data_mode=real`, {}, env)
  const body = await r.json()
  assert.equal(r.status, 200, JSON.stringify(body)); assert.equal(body.metadata.data_source, 'real')
  return body.recommendations.map(x => [x.station.name_zh, x.total_score])
}
// Same scoring function as the site, one candidate per station, correct network.
function weighted(from, c, weights) {
  const fromId = idOf.get(from)
  // Site order (line, number): rounded totals can tie, and ties keep this order.
  const candidates = siteOrder.map(i => [S.stations[i], i]).map(([n, i]) => ({
    station: { id: S.ids[i], name_zh: n },
    prScore: PR[n] === null ? null : { pr_value: PR[n], normalized_score: 0, pr_rank: null },
    transitionProb: share[from].has(n) ? { transition_prob: share[from].get(n), raw_flow: 0 } : null,
    tags: tags.get(n)?.[c] === undefined ? [] : [{ station_id: S.ids[i], tag_category: c, tag_score: tags.get(n)[c], tag_reason: '' }],
    travelCost: trip(from, n),
  }))
  return local.computeRecommendations(fromId, PERIOD, c, candidates, weights, 20, [fromId])
    .map(x => [x.station.name_zh, x.total_score])
}
function trial(from, c, cost = t => t.cost_score) {
  const pool = S.stations.filter(n => n !== from)
  const h = n => heat[n] === null ? null : Math.min(1.8, heat[n])
  const u = n => PR[n] === null || !share[from].has(n) ? null : Math.log(1 + Math.min(6, share[from].get(n) / PR[n]))
  const H = pool.map(h).filter(v => v !== null), U = pool.map(u).filter(v => v !== null), C = pool.map(n => cost(trip(from, n)))
  // Missing evidence adds nothing. Normalized over every candidate, then filtered by preference.
  return pool.filter(n => pref(n, c) >= MIN_PREF).map(n => [n, .45 * pref(n, c)
    + (h(n) === null ? 0 : .20 * norm(h(n), H)) + (u(n) === null ? 0 : .15 * norm(u(n), U))
    - .20 * norm(cost(trip(from, n)), C)]).sort((a, b) => b[1] - a[1])
}
// 「不限」, two candidates. a was chosen on 2026-12-22; b is kept for the comparison only.
// a: mean of the five scores, no threshold; a station without scores gets nothing for this item.
// b: no preference item; the other weights keep their proportions and add up to the same total (÷ 0.55).
function noPreference(from, kind) {
  const pool = S.stations.filter(n => n !== from)
  const h = n => heat[n] === null ? null : Math.min(1.8, heat[n])
  const u = n => PR[n] === null || !share[from].has(n) ? null : Math.log(1 + Math.min(6, share[from].get(n) / PR[n]))
  const seen = f => pool.map(f).filter(v => v !== null)
  const H = seen(h), U = seen(u), C = pool.map(n => trip(from, n).cost_score)
  const average = n => { const v = Object.values(tags.get(n) ?? {}); return v.length === 5 ? v.reduce((a, b) => a + b, 0) / 5 : 0 }
  const k = kind === 'a' ? 1 : 1 / .55
  return pool.map(n => [n, (kind === 'a' ? .45 * average(n) : 0) + k * ((h(n) === null ? 0 : .20 * norm(h(n), H))
    + (u(n) === null ? 0 : .15 * norm(u(n), U)) - .20 * norm(trip(from, n).cost_score, C))]).sort((x, y) => y[1] - x[1])
}
const FORMULAS = {
  online: onlineTop,
  online_network: (f, c) => weighted(f, c, { w1: .30, w2: .25, w3: .30, w4: .15 }),
  trial: (f, c) => trial(f, c),
  trial_minutes: (f, c) => trial(f, c, minutes),
  diverse_tags: (f, c) => weighted(f, c, { w1: .05, w2: .10, w3: .55, w4: .30 }),
}

export async function compare() {
const result = { month: MONTH, kind: KIND, period: PERIOD, origins: ORIGINS, preferences: PREFS, summary: {}, queries: [] }
for (const from of ORIGINS) for (const c of Object.keys(PREFS)) {
  const row = { from, preference: PREFS[c], eligible: S.stations.filter(n => n !== from && pref(n, c) >= MIN_PREF).length }
  for (const [k, f] of Object.entries(FORMULAS)) {
    const list = (await f(from, c)).slice(0, TOP)
    assert(!list.some(([n]) => n === from), from)
    row[k] = list.map(([n, s]) => ({ name: n, score: +s.toFixed(4), pref: pref(n, c), tagged: tags.get(n)?.[c] !== undefined,
      stations: trip(from, n).station_count, transfers: trip(from, n).transfer_count, minutes: minutes(trip(from, n)) }))
  }
  result.queries.push(row)
}
const mean = a => a.reduce((x, y) => x + y, 0) / a.length
for (const k of Object.keys(FORMULAS)) {
  const lists = result.queries.map(q => q[k]), flat = lists.flat(), count = {}
  for (const l of lists) count[l[0].name] = (count[l[0].name] ?? 0) + 1
  result.summary[k] = {
    distinct_first: Object.keys(count).length, main_station_first: count['台北車站'] ?? 0,
    pref: +mean(flat.map(x => x.pref)).toFixed(3), minutes: +mean(flat.map(x => x.minutes)).toFixed(1),
    stations: +mean(flat.map(x => x.stations)).toFixed(1), transfers: +mean(flat.map(x => x.transfers)).toFixed(2),
    first_minutes: +mean(lists.map(l => l[0].minutes)).toFixed(1),
    below_three: lists.filter(l => l.filter(x => x.pref >= MIN_PREF).length < 3).length,
    untagged: flat.filter(x => !x.tagged).length, slots: flat.length,
    duplicate_station: lists.filter(l => new Set(l.map(x => x.name)).size < l.length).length,
    tied_first: lists.filter(l => l[0].score === l[1].score).length,
    first: Object.entries(count).sort((a, b) => b[1] - a[1]),
  }
}
for (const kind of ['a', 'b']) {
  const lists = ORIGINS.map(from => [from, noPreference(from, kind).slice(0, 5).map(([n, s]) => ({ name: n, score: +s.toFixed(4),
    scored: tags.has(n), stations: trip(from, n).station_count, transfers: trip(from, n).transfer_count }))])
  const flat = lists.flatMap(([, l]) => l)
  result['all_' + kind] = { top: Object.fromEntries(lists), distinct_first: new Set(lists.map(([, l]) => l[0].name)).size,
    stations: +mean(flat.map(x => x.stations)).toFixed(1), transfers: +mean(flat.map(x => x.transfers)).toFixed(2), unscored: flat.filter(x => !x.scored).length }
}
return result
}

if (import.meta.main) {
const result = await compare()
console.log('stations without a row in seed:', missingRows, 'fewest eligible:', Math.min(...result.queries.map(q => q.eligible)))
for (const [k, s] of Object.entries(result.summary)) console.log(k, JSON.stringify(s))
for (const from of SHOW) for (const q of result.queries.filter(q => q.from === from))
  console.log(from, q.preference, ['online', 'trial', 'diverse_tags'].map(k => q[k].slice(0, 3).map(x => x.name).join('、')).join(' | '))
for (const kind of ['a', 'b']) {
  const { top, ...rest } = result['all_' + kind]
  console.log('不限', kind, JSON.stringify(rest))
  for (const from of ORIGINS) console.log(' ', from, top[from].slice(0, 3).map(x => x.name + ' ' + x.score.toFixed(3)).join('、'))
}
const ximen = result.queries.filter(q => q.trial[0].name === '西門')
console.log('西門第一', ximen.length)
for (const q of ximen) console.log(' ', q.from, q.preference, q.trial[1].name, (q.trial[0].score - q.trial[1].score).toFixed(3))
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 1) + '\n')
}
