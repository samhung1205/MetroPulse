// The research page's numbers: static files against each other, against the old /analytics API on the local
// corrected database (read-only), and against the numpy comparison of PageRank and arrivals.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { STUDY, pageJs } from './build_home_js.mjs'
import { DIR, PERIODS } from './export_station_history.mjs'
import { DB, bundle, localApp } from './local_app.mjs'

const read = f => readFileSync(f, 'utf8'), json = f => JSON.parse(read(f))
const { module: { EVENTS, MONTHS, RANGES, opening, rangeLabel, renderStudy } } = await bundle('src/study/page.ts')
const { module: { describeFit, fitArrivals } } = await bundle('src/lib/arrivals.ts')
const { module: { ticks, percentTick } } = await bundle('src/study/charts.ts')
const { module: { exampleHtml } } = await bundle('src/study/example.ts')
const { module: { odFile, recommendTotal } } = await bundle('src/home/engine.ts')
const { module: { HOME_DAYS, HOME_MONTH, HOME_PERIODS, HOME_PREFERENCES, SPAN } } = await bundle('src/home/page.ts')

// 1. The bundle is current, reads static files only, and every month, year and holiday can be chosen.
const { module: { study: say } } = await bundle('src/study/words.ts'), { module: { words } } = await bundle('src/home/words.ts')
const js = await pageJs(STUDY), html = renderStudy(), en = renderStudy('en'), chinese = /[\u2e80-\u9fff]/
assert.equal(read(STUDY), js.text)
const urls = [...new Set(js.text.match(/["'`]\/[a-z][^"'`\s]*/g).map(u => u.slice(1).replace(/\$\{.*/, '')))].sort()
assert.deepEqual(urls, ['/city', '/data/', '/data/ranges/', '/data/station-info', '/data/station/', '/data/total/od/', '/data/total/stations.json', '/en', '/study'])   // all but /data/ are links, not requests
assert(!js.text.includes('南港軟體園區') && !js.text.includes('Nangang Software Park'), 'the fixed table of /method must not be bundled')
assert.doesNotMatch(js.text + html, /分鐘|待補/); assert.doesNotMatch(en, /\bminutes?\b|undefined/)
assert(js.inputs.every(f => /^src\/(home|lib|study)\/|^src\/data\/(map-layout|month|study-index|pagerank-arrivals)\.json$/.test(f)), String(js.inputs))
assert.deepEqual(MONTHS, readdirSync('public/data').filter(d => /^\d{6}$/.test(d)).sort())
assert.deepEqual(RANGES.map(r => r.id).sort(), readdirSync('public/data/ranges').map(f => f.slice(0, -5)).sort())
for (const id of [...MONTHS, ...RANGES.map(r => r.id)]) assert(html.includes(`<option value="${id}"`) && html.includes('>' + rangeLabel(id) + '</option>'), id)
assert.match(html, />45<[\s\S]*>20<[\s\S]*>15<[\s\S]*>−20</)

// 2. One file per station, the same numbers as the month and range files, never 0 or a rank where data is missing.
const month = Object.fromEntries(MONTHS.map(m => [m, json(`public/data/${m}/stations.json`)])), range = Object.fromEntries(RANGES.map(r => [r.id, json(`public/data/ranges/${r.id}.json`)]))
// The English page has the same parts in the same order, every month, year and holiday, and no Chinese that is not marked as Chinese.
const skeleton = h => h.slice(h.indexOf('<main')).split('<footer')[0].replace(/ (aria-label|placeholder|label|class="sr")(="[^"]*")?/g, '').match(/<[^>]+>/g).filter(t => !/^<\/?(i|sub|br)\b/.test(t))
assert.deepEqual(skeleton(en), skeleton(html))
assert.doesNotMatch(en.replace(/<(\w+)[^>]*lang="zh-Hant-TW"[^>]*>.*?<\/\1>/gs, ''), chinese)
for (const page of [html, en]) for (const [lang, path] of [['zh-Hant-TW', '/study'], ['en', '/en/study']]) assert(page.includes(`<link rel="alternate" hreflang="${lang}" href="https://metro-go.pages.dev${path}">`))
const labels = [...MONTHS, ...RANGES.map(x => x.id)].map(id => rangeLabel(id, 'en'))
assert.equal(new Set(labels).size, labels.length); labels.forEach(l => { assert.match(l, /20\d\d/); assert.doesNotMatch(l, chinese); assert(en.includes(`>${l}</option>`), l) })
assert.throws(() => rangeLabel('new-holiday-2027', 'en'))   // a new holiday needs an English name first
const { stations, ids } = month[MONTHS[0]], history = stations.map(n => json(DIR + n.replaceAll('/', '_') + '.json'))
assert.equal(readdirSync(DIR).filter(f => f.endsWith('.json')).length, 119)
history.forEach((h, i) => {
  assert.equal(h.name, stations[i])
  for (const p of PERIODS) for (const f of ['pagerank', 'rank', 'arrivals']) assert.deepEqual(h[f][p], MONTHS.map(m => month[m][f].all[p][i]))
  for (const r of RANGES) {
    const x = h.ranges[r.id], status = range[r.id].status[i]
    PERIODS.forEach((p, k) => {
      assert.equal(x.pagerank[k], range[r.id].pagerank[p][i]); assert.equal(x.rank[k], range[r.id].rank[p][i])
      if (status) assert(x.pagerank[k] === null && x.rank[k] === null && x.in[k] === null)
      else assert(Math.abs(x.in[k] / r.days - range[r.id].arrivals[p][i]) < .051)
      assert.equal(x.out[k] === null, status !== null && status !== 'no_arrivals')
    })
  }
})
for (const d of [...Object.values(month).map(m => m.rank.all), ...Object.values(range).map(r => r.rank)]) for (const p of PERIODS)
  assert.deepEqual(d[p].filter(r => r !== null && r <= 100).sort((a, b) => a - b), Array.from({ length: 100 }, (_, i) => i + 1))   // 前 100 名沒有缺號

// 3. Whatever the old page's API answers, the research page has too. The local database ends with 2026-08; later periods are
// checked against the source file by check_static.py. Without that database, as on GitHub, this part is skipped.
const local = existsSync(DB), { app, env, db } = local ? await localApp() : {}
const known = new Set(local ? db.prepare("SELECT range_id FROM date_ranges WHERE is_complete = 1 AND range_type = 'holiday'").all().map(r => r.range_id.replace('holiday:', '').replace(':', '-')) : [])
const get = async path => { const r = await app.request('/api/analytics/' + path, {}, env); assert.equal(r.status, 200, path); return r.json() }
let compared = 0
const close = (a, b, e, label) => { assert(Math.abs(a - b) <= e, `${label}: ${a} ${b}`); compared++ }
if (local) await Promise.all(history.map(async (h, i) => {
  const p = PERIODS[i % 6], k = i % 6
  const { trends } = await get(`trends?station=${ids[i]}&period=${p}`)
  for (const t of trends) { const m = MONTHS.indexOf(`${t.year}${String(t.month).padStart(2, '0')}`); if (h.pagerank[p][m] !== null) { close(t.pr_value, h.pagerank[p][m], 6e-7, h.name); assert.equal(t.pr_rank, h.rank[p][m]) } }
  for (const e of EVENTS) {
    const { years } = await get(`holiday-comparison?event_key=${e.key}&station=${ids[i]}&period=${p}`)
    assert.deepEqual(years.filter(y => y.status === 'complete').map(y => `${e.key}-${y.year}`).sort(), e.ranges.filter(r => known.has(r)).sort())
    for (const y of years.filter(y => y.status === 'complete')) {
      const x = h.ranges[`${e.key}-${y.year}`]
      if (x.pagerank[k] !== null) { close(y.pagerank.pr_value, x.pagerank[k], 6e-7, h.name); assert.equal(y.pagerank.pr_rank, x.rank[k]); assert.equal(y.flow.inbound_total, x.in[k]) }
      if (x.out[k] !== null) assert.equal(y.flow.outbound_total, x.out[k])
    }
  }
}))
if (local) assert.equal(compared, 108 * (20 + 10))   // every station with arrivals, every month and holiday of that database

// 4. The regression agrees with numpy, and the sentence states the correlation, the largest gap and its station.
const fixed = json('src/data/pagerank-arrivals.json')
for (const row of fixed.rows) {
  const m = month[fixed.month], fit = fitArrivals(m.stations, m.pagerank[row.kind][row.period], m.arrivals[row.kind][row.period]), { points } = fit
  assert.equal(points.length, fixed.stations); assert.equal(fit.pearson, row.pearson)
  assert.deepEqual([points[0].name, Number(points[0].gap.toFixed(1)), points.at(-1).name, Number(points.at(-1).gap.toFixed(1))], [...row.high, ...row.low])
}
let described = 0
const info = json('public/data/station-info.json')
const judge = (names, pr, came) => {
  const fit = fitArrivals(names, pr, came), text = describeFit('X', fit), far = [...fit.points].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0]
  assert(text.includes(fit.pearson.toFixed(4)) && text.includes(`差距最大的是${far.name}，PageRank 比人次推算的${far.gap < 0 ? '低' : '高'} ${Math.abs(far.gap).toFixed(1)}%`), text); assert.doesNotMatch(text, /準|幾乎一樣/)
  assert.equal(fit.points.length, pr.filter(v => v !== null).length)
  const e = describeFit('in the afternoon', fit, 'en', n => info.stations[n].en); assert(e.includes(fit.pearson.toFixed(4)) && e.includes(info.stations[far.name].en) && e.includes(`${Math.abs(far.gap).toFixed(1)}% ${far.gap < 0 ? 'lower' : 'higher'}`), e); assert.doesNotMatch(e, /[\u2e80-\u9fff]|undefined|accurate|almost the same/)
  described++
}
for (const m of MONTHS) for (const kind of ['weekday', 'weekend']) for (const p of PERIODS) judge(stations, month[m].pagerank[kind][p], month[m].arrivals[kind][p])
for (const r of RANGES) for (const p of PERIODS) judge(stations, range[r.id].pagerank[p], range[r.id].arrivals[p])

// 5. The opening sentence holds for the newest month, and gives way when it would not.
const newest = month[MONTHS.at(-1)], place = (name, p) => newest.rank.all[p][stations.indexOf(name)]
const said = html.match(/<p>(\S+?)一直是第一。早上緊跟在後的是(\S+?)和(\S+?)，晚上換成(\S+?)和(\S+?)。<\/p>/)?.slice(1)
if (said) {
  assert(PERIODS.every(p => place(said[0], p) === 1))
  assert.deepEqual([place(said[1], 'morning_peak'), place(said[2], 'morning_peak'), place(said[3], 'night'), place(said[4], 'night')], [2, 3, 2, 3])
} else assert(html.includes('<p>按一下時段，看哪些站變大，哪些站縮小。</p>'))
const saidEn = en.match(/<p>(.+?) always comes first\. In the early morning (.+?) and (.+?) follow\. At night it is (.+?) and (.+?)\.<\/p>/)?.slice(1)
if (said) assert.deepEqual(saidEn, said.map(n => info.stations[n].en)); else assert(en.includes(say.en.openingPlain))
const three = (early, late) => Object.fromEntries(PERIODS.map(p => [p, p === 'night' ? late : early]))
assert.match(opening(three(['a', 'b', 'c'], ['a', 'd', 'e'])), /^a一直是第一/)
for (const late of [['b', 'a', 'd'], ['a', 'c', 'd']]) assert.match(opening(three(['a', 'b', 'c'], late)), /^按一下時段/)

// 6. The worked example shows the homepage's own answer, and its rows add up to the score that ranks it.
assert.equal(HOME_MONTH, MONTHS.at(-1))
const total = json('public/data/total/stations.json'), nameIn = n => info.stations[n].en, plain = s => s.replace(/<[^>]+>/g, '|').split('|').filter(Boolean), num = s => s === '—' ? 0 : Number(s.replace('−', '-'))
let examples = 0
for (const origin of stations) {
  const od = json('public' + decodeURIComponent(odFile(origin)))
  for (const [kind, dayLabel] of HOME_DAYS) for (const [period, periodLabel] of HOME_PERIODS) for (const [preference] of HOME_PREFERENCES) {
    const result = recommendTotal({ total, od, kind, info, origin, period, preference }), asked = { origin, preference, when: dayLabel + periodLabel, span: SPAN }
    assert(result.available)
    for (const p of result.picks) {
      const t = exampleHtml(result, asked, p.name, '/')
      assert.deepEqual([...t.matchAll(/data-pick="(.+?)" aria-pressed="(.+?)"/g)].map(x => [x[1], x[2]]), result.picks.map(x => [x.name, String(x === p)]))
      const rows = [...t.matchAll(/<tr(?: class="pr")?><th scope="row"[^>]*>.*?<\/tr>/g)].map(x => plain(x[0]))
      assert.equal(rows.length, 5)
      const total = num(rows[4][1]); assert(Math.abs(total - p.total_score) < .00051)
      assert(Math.abs(rows.slice(0, 4).reduce((s, r) => s + num(r.at(-1)), 0) - total) < .0026, `${origin} ${p.name}`)
      for (const r of rows.slice(0, 4)) assert(Math.abs(num(r[3]) * num(r[4]) - Math.abs(num(r[5]))) < .003, r.join(' '))
      for (const r of rows.slice(1, 3)) assert.equal(r[1] === '資料不足', r[5] === '—')
      const e = exampleHtml(result, { ...asked, when: words.en.when(kind, period), span: words.en.span, lang: 'en', label: nameIn }, p.name, '/'), digits = s => [...s.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(x => (x[1].match(/[−+]?\d+(\.\d+)?/g) ?? []).join())
      assert.deepEqual(digits(e), digits(t)); assert(e.includes(`>${nameIn(p.name).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)}<`), p.name)
      assert.doesNotMatch(e.replace(/data-pick="[^"]*"/g, ''), /[\u2e80-\u9fff]|undefined/)
      examples++
    }
  }
}
assert.equal(examples, 119 * 3 * 6 * 6 * 3)
const nothing = exampleHtml({ available: false, eligible: 0, picks: [], popular: [] }, { origin: '淡水', preference: 'all', when: '平日下午', span: SPAN }, '', '/')
assert.match(exampleHtml({ available: false, eligible: 0, picks: [], popular: [] }, { origin: '淡水', preference: 'all', when: 'in the afternoon', span: 'x', lang: 'en', label: nameIn }, '', '/'), /not enough ridership data/)
assert.match(nothing, /資料不足/); assert.doesNotMatch(nothing, /<table/)

// 7. Axis ticks cover the data and are distinguishable.
for (const [lo, hi] of [[0, .0738], [.0143, .0195], [.02, .02], [0, 3], [0, 29190], [.00297, .00301]]) {
  const t = ticks(lo, hi), text = t.map(percentTick(t))
  assert(t[0] <= lo && t.at(-1) >= hi && t.length <= 7, String(t))
  if (hi < 1) assert.equal(new Set(text).size, t.length, String(text))
}
console.log('Study OK: 119 stations,', examples, 'worked examples,', local ? compared + ' values equal to the old API,' : 'old API skipped, no local database,', described, 'comparisons described')
