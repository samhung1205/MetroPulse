// The homepage's own calculation: static files in, the same answers as stage 2 out. No database involved.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { FILE as JS, pageJs } from './build_home_js.mjs'
import { compare } from './compare_formulas.mjs'
import { FILE as INFO, stationInfo } from './export_station_info.mjs'
import { FILE as LAYOUT, mapLayout } from './export_map_layout.mjs'
import { bundle } from './local_app.mjs'
import { monthFlows, monthRanks } from './month_query.mjs'

const read = f => readFileSync(f, 'utf8'), json = f => JSON.parse(read(f))
const { module: { chain, legsOf, odFile, ranksOf, recommendFrom, recommendTotal, routeBetween, tripsFrom } } = await bundle('src/home/engine.ts')
const { module: { FIRST_MONTH, HOME_DAYS, HOME_MONTH, HOME_PERIODS, HOME_PREFERENCES, SPAN, renderHome } } = await bundle('src/home/page.ts')
const { module: { rightNow } } = await bundle('src/home/shared.ts')
const { module: { reason, reasonParts } } = await bundle('src/home/reason.ts')

// 1. Generated files are current, and the total holds every month up to the newest one.
const months = readdirSync('public/data').filter(d => /^\d{6}$/.test(d)).sort(), total = json('public/data/total/stations.json')
assert.deepEqual(total.months, months); assert.deepEqual([FIRST_MONTH, HOME_MONTH], [months[0], months.at(-1)])
assert.equal(Object.values(total.days).reduce((a, b) => a + b), months.reduce((n, m) => n + json(`public/data/${m}/stations.json`).days.all, 0))
assert.equal(read(INFO), stationInfo()); assert.equal(read(LAYOUT), mapLayout())
// The monthly check reads the month from the live homepage. Use its own pattern on the page built here.
const marker = read('scripts/check_latest_od_month.py').match(/re\.search\(r'(.+)', page\)/)[1]
assert.equal(renderHome('en').match(new RegExp(marker))?.slice(1).join(''), HOME_MONTH)
assert.equal(renderHome().match(new RegExp(marker))?.slice(1).join(''), HOME_MONTH)
const js = await pageJs(JS)
assert.equal(read(JS), js.text)

// 2. The browser code can only read static files, and no place data is bundled.
const urls = [...new Set(js.text.match(/["'`]\/[a-z][^"'`\s]*/g).map(u => u.slice(1).replace(/\$\{.*/, '')))].sort()
assert.deepEqual(urls, ['/city', '/data/station-info', '/data/total/od/', '/data/total/stations.json', '/en', '/study'])   // all but /data/ are links, not requests
assert(js.inputs.every(f => /^src\/(home|lib)\/|^src\/data\/(map-layout|month)\.json$/.test(f)))
assert(!js.inputs.some(f => /preference-snapshot|nearby|personalization/.test(f)))
assert.doesNotMatch(js.text + read(INFO) + renderHome(), /openstreetmap|osm|800 公尺/i)
assert.doesNotMatch(js.text + renderHome(), /分鐘/)
assert.doesNotMatch(js.text + renderHome(), /<table|id="formula"/)   // the calculation is on the research page

const info = json(INFO), od = name => json('public' + decodeURIComponent(odFile(name)))

// 3. The 75 queries, and 「不限」 for the 15 origins, on the month that report used.
const BASE = '202608', base = monthRanks(BASE)
// That report had scores for 41 stations, before the other 78 were added.
const info41 = { ...info, stations: Object.fromEntries(Object.entries(info.stations).map(([n, s]) => [n, s.checked ? { ...s, features: undefined } : s])) }
assert.equal(Object.values(info41.stations).filter(s => s.features).length, 41)
const ask = (origin, preference, period = 'afternoon', n = 5) => recommendFrom({ ranks: base, flows: monthFlows(BASE, origin, period), info: info41, origin, period, preference }, n)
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

// 4. Every origin, kind of day, period and preference. Evidence shown on the page reproduces the scores, and both come from the counts.
const ring = total.stations.filter((_, i) => total.status[i] === 'no_arrivals'), fresh = total.stations.filter((_, i) => total.status[i] === 'new')
assert.equal(ring.length, 10); assert.deepEqual(fresh, ['廣慈/奉天宮']); assert.equal(total.stations.length, 119)
let queries = 0, plain = 0
for (const origin of total.stations) {
  const file = od(origin), at = total.stations.indexOf(origin)
  for (const [kind] of HOME_DAYS) for (const [period] of HOME_PERIODS) {
    const counts = file[kind][period], left = counts.reduce((n, v, i) => i === at ? n : n + v, 0)
    const daysOf = n => fresh.includes(n) || fresh.includes(origin) ? total.opened.R01.days[kind] : total.days[kind]
    assert.equal(counts.length, 119)
    for (const [preference] of HOME_PREFERENCES) {
      const r = recommendTotal({ total, od: file, kind, info, origin, period, preference })
      queries++
      assert.equal(r.available, true); assert.equal(r.picks.length, 3); assert.equal(r.popular.length, 5)
      for (const p of [...r.picks, ...r.popular]) assert.notEqual(p.name, origin)
      for (const p of r.popular) { assert(p.trip); assert.equal(p.perDay, counts[total.stations.indexOf(p.name)] / daysOf(p.name)) }
      const least = r.popular.at(-1).perDay
      assert.equal(counts.filter((v, i) => i !== at && v / daysOf(total.stations[i]) > least).length, 4)
      for (const p of r.picks) {
        const { popularity: heat, connectivity: often } = p.score_breakdown, e = p.evidence, i = total.stations.indexOf(p.name)
        assert.equal(heat.raw === null, e.pagerank === null)
        if (heat.raw !== null) { assert.equal(e.pagerank, total.pagerank[kind][period][i]); assert(Math.abs(heat.raw - e.pagerank / e.average) < 1e-4) }
        if (often.raw !== null) { assert(Math.abs(e.share - counts[i] / left) < 1e-12); assert(Math.abs(often.raw - e.share / e.pagerank) < 1e-4) }
        if (ring.includes(p.name) || fresh.includes(p.name)) assert(heat.raw === null && often.raw === null)
        if (preference !== 'all') assert(p.score_breakdown.preference_match.raw >= 0.6)
        // The reason only says what is true of this station, and never calls a quieter time popular.
        const asked = { origin, when: '這時', preference, wish: '美食' }, said = reasonParts(p, asked), text = reason(p, asked)
        if (!said.length) plain++
        assert(said.length <= 2 && text.endsWith('。') && !/undefined|null|NaN/.test(text))
        if (text.includes('比平常熱門')) assert(heat.raw >= 1.05)
        if (text.includes('特別常去')) assert(often.raw >= 1.2)
        if (/直達|站就到/.test(text)) assert.equal(p.trip.transfer_count, 0)
        if (preference !== 'all') assert(said.some(x => x.includes('美食特色')))
        const inEnglish = { ...asked, origin: info.stations[origin].en, when: 'at night', lang: 'en' }, en = reason(p, inEnglish)
        assert.equal(reasonParts(p, inEnglish).length, said.length)
        assert(/^[A-Z].*\.$/.test(en) && !/undefined|null|NaN|[\u2e80-\u9fff]/.test(en), en)
        assert.equal(en.includes('more popular than usual'), text.includes('比平常熱門')); assert.equal(en.includes('more often than most'), text.includes('特別常去')); assert.equal(en.includes('without changing'), text.includes('直達'))
      }
    }
  }
}
for (const [kind] of HOME_DAYS) for (const [period] of HOME_PERIODS) {
  const { pagerank, rank } = ranksOf(total, kind), seen = rank[period].filter(r => r !== null)
  assert.equal(seen.length, 108); assert.equal(new Set(seen).size, 108)
  pagerank[period].forEach((v, i) => assert.equal(v === null, total.status[i] !== null))
}
// Without a choice the page follows the day and hour in Taiwan. From 23:00 to 07:00 nothing is counted, so it shows the morning that comes next.
// A long holiday is always chosen by hand.
for (const [time, days, period] of [   // Taiwan time; 2026-12-25 is a Friday
  ['2026-12-25T06:59', 'weekday', 'morning_peak'], ['2026-12-25T07:00', 'weekday', 'morning_peak'], ['2026-12-25T08:59', 'weekday', 'morning_peak'], ['2026-12-25T09:00', 'weekday', 'morning'],
  ['2026-12-25T12:00', 'weekday', 'noon'], ['2026-12-25T13:59', 'weekday', 'noon'], ['2026-12-25T14:00', 'weekday', 'afternoon'], ['2026-12-25T17:00', 'weekday', 'evening_peak'],
  ['2026-12-25T19:00', 'weekday', 'night'], ['2026-12-25T22:59', 'weekday', 'night'], ['2026-12-25T23:00', 'weekend', 'morning_peak'], ['2026-12-26T00:00', 'weekend', 'morning_peak'],
  ['2026-12-27T22:59', 'weekend', 'night'], ['2026-12-27T23:00', 'weekday', 'morning_peak'], ['2026-12-28T00:30', 'weekday', 'morning_peak'],
]) assert.deepEqual(rightNow(new Date(time + ':00+08:00')), { days, period }, time)
assert(renderHome().includes(`依 ${SPAN}的歷史旅運紀錄計算`))

// 5. The drawn route and the chained trip agree with the network model.
const codeOf = n => info.stations[n].codes[0]
for (const a of total.stations) for (const b of total.stations) {
  const steps = routeBetween(codeOf(a), codeOf(b)), trip = tripsFrom(codeOf(a)).get(codeOf(b))
  assert.equal(steps.filter(s => !s.walk).length, trip.station_count, a + b)
  if (a !== b) {
    assert(info.stations[a].codes.includes(steps[0].from) && info.stations[b].codes.includes(steps.at(-1).to))
    for (let i = 1; i < steps.length; i++) {
      const name = c => total.stations.find(n => info.stations[n].codes.includes(c))
      assert.equal(name(steps[i].from), name(steps[i - 1].to))
    }
    // The legs shown under a chosen station: the same stations, and one change between every two of them.
    const legs = legsOf(steps), ends = Number(legs[0].walk) + Number(legs.at(-1).walk)
    assert.equal(legs.reduce((n, l) => n + l.stations, 0), trip.station_count, a + b)
    assert.equal(legs.filter(l => !l.walk).length - 1 + ends, trip.transfer_count, a + b)
    assert.equal(legs.some(l => l.walk || l.outside), trip.outside_transfer, a + b)
    for (let i = 1; i < legs.length; i++) assert.equal(steps.find(s => s.from === legs[i].from) !== undefined, true)
  }
}
const way = (a, b) => legsOf(routeBetween(codeOf(a), codeOf(b))).map(l => [l.name, l.stations, info.stations[b].codes.includes(l.to) ? b : total.stations.find(n => info.stations[n].codes.includes(l.to))])
assert.deepEqual(way('動物園', '西門'), [['文湖線', 9, '忠孝復興'], ['板南線', 4, '西門']])
assert.deepEqual(way('台北車站', '新北投'), [['淡水信義線', 12, '北投'], ['新北投支線', 1, '新北投']])
assert.deepEqual(way('新埔民生', '西門'), [['站外步行', 0, '新埔'], ['板南線', 3, '西門']])
const trip = chain('台北車站', ['西門', '龍山寺', '國父紀念館'], codeOf)
assert.deepEqual(trip.legs.map(l => l.to), ['西門', '龍山寺', '國父紀念館'])
assert.deepEqual([trip.stations, trip.transfers], [9, 0])
assert.equal(chain('台北車站', [], codeOf).legs.length, 0)
console.log('Home OK: 75 + 15 queries match stage 2,', queries, 'queries over 119 origins, no database or place data;', plain, 'picks without a single strong reason')
