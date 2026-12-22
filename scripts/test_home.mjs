// The homepage's own calculation: static files in, the same answers as stage 2 out. No database involved.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { FILE as JS, pageJs } from './build_home_js.mjs'
import { compare } from './compare_formulas.mjs'
import { FILE as INFO, stationInfo } from './export_station_info.mjs'
import { FILE as LAYOUT, mapLayout } from './export_map_layout.mjs'
import { bundle } from './local_app.mjs'

const read = f => readFileSync(f, 'utf8'), json = f => JSON.parse(read(f))
const { module: { chain, noDepartures, odFile, recommendFrom, routeBetween, tripsFrom } } = await bundle('src/home/engine.ts')
const { module: { HOME_MONTH, HOME_PERIODS, HOME_PREFERENCES, renderHome } } = await bundle('src/home/page.ts')

// 1. Generated files are current, and the page uses the newest month.
assert.equal(HOME_MONTH, readdirSync('public/data').filter(d => /^\d{6}$/.test(d)).sort().at(-1))
assert.equal(read(INFO), stationInfo()); assert.equal(read(LAYOUT), mapLayout())
const js = await pageJs(JS)
assert.equal(read(JS), js.text)

// 2. The browser code can only read static files, and no place data is bundled.
const urls = [...new Set(js.text.match(/["'`]\/[a-z][^"'`\s]*/g).map(u => u.slice(1).replace(/\$\{.*/, '')))].sort()
assert.deepEqual(urls, ['/city', '/data/', '/data/station-info.json', '/station/', '/study'])   // all but /data/ are links, not requests
assert(js.inputs.every(f => /^src\/(home|lib)\/|^src\/data\/(map-layout|month)\.json$/.test(f)))
assert(!js.inputs.some(f => /preference-snapshot|nearby|personalization/.test(f)))
assert.doesNotMatch(js.text + read(INFO) + renderHome(), /openstreetmap|osm|800 公尺/i)
assert.doesNotMatch(js.text + renderHome(), /分鐘/)
assert.doesNotMatch(js.text + renderHome(), /<table|id="formula"/)   // the calculation is on the research page

const month = json(`public/data/${HOME_MONTH}/stations.json`), info = json(INFO)
const od = (name, m = HOME_MONTH) => json('public' + decodeURIComponent(odFile(m, name)))

// 3. The 75 queries, and 「不限」 for the 15 origins, on the month that report used.
const BASE = '202608', base = json(`public/data/${BASE}/stations.json`)
const ask = (origin, preference, period = 'afternoon', n = 5) => recommendFrom({ month: base, od: od(origin, BASE), info, origin, period, preference }, n)
const chosen = await compare(), key = Object.fromEntries(Object.entries(chosen.preferences).map(([k, v]) => [v, k]))
assert.equal(chosen.queries.length, 75)
const same = (got, want, label) => {
  assert.deepEqual(got.map(p => p.name), want.map(p => p.name), label)
  got.forEach((p, i) => assert(Math.abs(p.total_score - want[i].score) < 0.00011, label))
}
for (const q of chosen.queries) {
  const r = ask(q.from, key[q.preference])
  same(r.picks, q.trial, q.from + q.preference); assert.equal(r.eligible, q.eligible)
}
for (const [from, list] of Object.entries(chosen.all_a.top)) same(ask(from, 'all').picks, list, from + '不限')

// 4. Every origin, period and preference. Evidence shown on the page reproduces the scores.
const ring = month.stations.filter((_, i) => month.status[i] === 'no_arrivals')
assert.equal(ring.length, 10); assert.equal(month.stations.length, 119)
let queries = 0
for (const origin of month.stations) {
  const file = od(origin)
  for (const [period] of HOME_PERIODS) for (const [preference] of HOME_PREFERENCES) {
    const r = recommendFrom({ month, od: file, info, origin, period, preference })
    queries++
    if (noDepartures(month, origin)) { assert.deepEqual(r, { available: false, eligible: 0, picks: [], popular: [] }); continue }
    assert.equal(r.available, true); assert.equal(r.picks.length, 3); assert.equal(r.popular.length, 5)
    for (const p of [...r.picks, ...r.popular]) assert.notEqual(p.name, origin)
    for (const p of r.popular) assert(p.perDay > 0 && p.trip)
    for (const p of r.picks) {
      const { popularity: heat, connectivity: often } = p.score_breakdown, e = p.evidence
      assert.equal(heat.raw === null, e.pagerank === null)
      if (heat.raw !== null) assert(Math.abs(heat.raw - e.pagerank / e.average) < 1e-4)
      if (often.raw !== null) assert(Math.abs(often.raw - e.share / e.pagerank) < 1e-4)
      if (ring.includes(p.name)) assert(heat.raw === null && often.raw === null && !p.why)
      if (preference !== 'all') assert(p.score_breakdown.preference_match.raw >= 0.6)
    }
  }
}

// 5. The drawn route and the chained trip agree with the network model.
const codeOf = n => info.stations[n].codes[0]
for (const a of month.stations) for (const b of month.stations) {
  const steps = routeBetween(codeOf(a), codeOf(b)), trip = tripsFrom(codeOf(a)).get(codeOf(b))
  assert.equal(steps.filter(s => !s.walk).length, trip.station_count, a + b)
  if (a !== b) {
    assert(info.stations[a].codes.includes(steps[0].from) && info.stations[b].codes.includes(steps.at(-1).to))
    for (let i = 1; i < steps.length; i++) {
      const name = c => month.stations.find(n => info.stations[n].codes.includes(c))
      assert.equal(name(steps[i].from), name(steps[i - 1].to))
    }
  }
}
const trip = chain('台北車站', ['西門', '龍山寺', '國父紀念館'], codeOf)
assert.deepEqual(trip.legs.map(l => l.to), ['西門', '龍山寺', '國父紀念館'])
assert.deepEqual([trip.stations, trip.transfers], [9, 0])
assert.equal(chain('台北車站', [], codeOf).legs.length, 0)
console.log('Home OK: 75 + 15 queries match stage 2,', queries, 'queries over 119 origins, no database or place data')
