// Station pages, 「城市的一天」, 「推薦方法」 and the attribution: generated files against the data. No database involved.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CITY, STATION, pageJs } from './build_home_js.mjs'
import { REPORT, report } from './nearly_same.mjs'
import { stationInfoEn } from './export_station_info.mjs'
import { bundle } from './local_app.mjs'

const read = f => readFileSync(f, 'utf8'), json = f => JSON.parse(read(f))
const { module: { X, dayOf, describeDay, describePeak, middle, peakOf, ridge } } = await bundle('src/lib/heat.ts')
const { module: { renderCity } } = await bundle('src/city/page.ts')
const { module: { city: cityWords } } = await bundle('src/city/words.ts'), { module: { words } } = await bundle('src/home/words.ts')
const { module: { STATION_CODES, renderStation } } = await bundle('src/station/page.ts')
const { module: { ranksOf } } = await bundle('src/home/engine.ts')
const { module: { HOME_DAYS, HOME_MONTH, HOME_PERIODS, hoursLabel } } = await bundle('src/home/page.ts')
const total = json('public/data/total/stations.json'), info = json('public/data/station-info.json').stations
const PERIODS = HOME_PERIODS.map(p => p[0]), HOURS = HOME_PERIODS.map(hoursLabel), HOURS_EN = words.en.periods.map(cityWords.en.hours)
assert.deepEqual(words.zh.periods.map(cityWords.zh.hours), HOURS); assert.deepEqual([HOURS_EN[0], HOURS_EN[1], HOURS_EN[5]], ['Early morning 7:00–9:00', 'Late morning 9:00–12:00', 'Night 19:00–23:00'])
const NO_ARRIVALS = ['大坪林', '十四張', '秀朗橋', '景平', '中和', '橋和', '中原', '板新', '新埔民生', '幸福', '新北產業園區', '廣慈/奉天宮']

// 1. The bundles are current, read static files only, and carry no place data, fixed ranking or minutes.
for (const [file, want] of [[CITY, ['/?', '/city', '/data/station-info', '/data/total/od/', '/data/total/stations.json', '/en', '/study']], [STATION, ['/?', '/city', '/data/station-info', '/data/total/od/', '/data/total/stations.json', '/en', '/study']]]) {
  const js = await pageJs(file)
  assert.equal(read(file), js.text)
  assert.deepEqual([...new Set(js.text.match(/["'`]\/[a-z?][^"'`\s]*/g).map(u => u.slice(1).replace(/\$\{.*/, '')))].sort(), want)
  assert(js.inputs.every(f => /^src\/(home|lib|city|station)\/|^src\/data\/(map-layout|month)\.json$/.test(f)) && !js.inputs.some(f => /preference-snapshot|nearby|personalization/.test(f)), String(js.inputs))
  assert.doesNotMatch(js.text, /分鐘|\/api|openstreetmap|osm\b/i)
}

// 2. One page per station code. Features are the site's own words. A kind with nothing found is named in one line.
assert.equal(STATION_CODES.length, 136); assert.equal(renderStation('X99'), null)
const escape = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const noted = s => Object.values(s.features).map(f => f[1]).filter(Boolean), KIND = Object.fromEntries(words.zh.preferences)
let checked = 0
for (const [name, s] of Object.entries(info)) for (const code of s.codes) {
  const html = renderStation(code), shown = [...html.matchAll(/<dd>(.*?)<\/dd>/g)].map(m => m[1])
  assert(html.includes(`data-station="${escape(name)}"`) && s.codes.every(c => html.includes('>' + c + '</span>')))
  assert.deepEqual([...shown].sort(), noted(s).map(escape).sort())
  const none = Object.entries(s.features).filter(([, f]) => !f[1]).map(([k]) => KIND[k])
  assert(Object.values(s.features).every(f => f[1] ? f[0] > (s.checked && !f[1].includes("（較遠）") ? .2 : 0) : f[0] === .2)); assert(s.checked || !none.length, name)
  const line = html.match(/沒有查到代表性的地點：([^<]*)</)?.[1].split('、') ?? (html.includes('五種特色都沒有查到') ? Object.values(KIND).filter(k => none.includes(k)) : [])
  assert.deepEqual(line.sort(), none.sort(), name); assert.equal(html.includes('依 2026 年 12 月查到的網路資料整理'), !!s.checked)
  if (s.checked && code === s.codes[0]) checked++
  assert.doesNotMatch(html, /分鐘|待補/); assert.match(html, /不是即時人潮/)
}
assert.equal(checked, 78)
// The same 136 pages in English. Every feature has a translation, and what is still Chinese is marked as Chinese.
const enInfo = json('public/data/station-info-en.json').stations, chinese = /[\u2e80-\u9fff]/
assert.equal(read('public/data/station-info-en.json'), stationInfoEn())
assert.equal(renderStation('X99', 'en'), null); assert.deepEqual(Object.keys(enInfo), Object.keys(info))
for (const [name, s] of Object.entries(info)) {
  const e = enInfo[name]
  assert.deepEqual([e.en, e.codes, Object.entries(e.features ?? {}).map(([k, f]) => [k, f[0]])], [s.en, s.codes, Object.entries(s.features ?? {}).map(([k, f]) => [k, f[0]])], name)
  for (const [k, [, text]] of Object.entries(e.features)) assert(!!text === !!s.features[k][1] && !chinese.test(text), name)
  for (const code of s.codes) {
    const html = renderStation(code, 'en'), shown = [...html.matchAll(/<dd>(.*?)<\/dd>/g)].map(m => m[1])
    assert.deepEqual([...shown].sort(), noted(e).map(escape).sort()); assert.equal(html.includes('Nothing notable found for'), Object.values(e.features).some(f => !f[1]))
    for (const page of [html, renderStation(code)]) for (const [lang, path] of [['zh-Hant-TW', ''], ['en', '/en']]) assert(page.includes(`<link rel="alternate" hreflang="${lang}" href="https://metro-go.pages.dev${path}/station/${s.codes[0]}">`), code)
    assert.match(html, /not live crowding/); assert(html.includes(`<link rel="canonical" href="/en/station/${s.codes[0]}">`))
    assert.doesNotMatch(html.replace(/<(\w+)[^>]*lang="zh-Hant-TW"[^>]*>.*?<\/\1>/gs, '').replace(/data-station="[^"]*"/, ''), chinese, code)
  }
}

// The city page in both languages
for (const [html, code] of [[renderCity(), 'zh'], [renderCity('en'), 'en']]) {
  for (const [lang, path] of [['zh-Hant-TW', '/city'], ['en', '/en/city']]) assert(html.includes(`<link rel="alternate" hreflang="${lang}" href="https://metro-go.pages.dev${path}">`), code)
  assert.match(html, code === 'en' ? /not live crowding/ : /不是即時人潮/)
}
assert.doesNotMatch(renderCity('en').replace(/<(\w+)[^>]*lang="zh-Hant-TW"[^>]*>.*?<\/\1>/gs, ''), chinese)

// 3. The day: the same heat as the recommendation, the total's ranks, and nothing for stations without arrivals or with fewer days.
let lack
for (const [kind] of HOME_DAYS) {
  const data = ranksOf(total, kind), days = Object.fromEntries(data.stations.map(n => [n, dayOf(data, n)]))
  lack = data.stations.filter(n => !days[n])
  assert.deepEqual(lack, total.stations.filter((_, i) => total.status[i])); assert.deepEqual([...lack].sort(), NO_ARRIVALS.filter(n => n !== '大坪林').sort())
  for (const [i, name] of data.stations.entries()) {
    const day = days[name]; if (!day) continue
    const pr = PERIODS.map(p => data.pagerank[p][i]), hi = pr.indexOf(Math.max(...pr)), lo = pr.indexOf(Math.min(...pr))
    day.heat.forEach((v, k) => assert(Math.abs(v - pr[k] / (pr.reduce((a, b) => a + b) / 6)) < 1e-12))
    assert.deepEqual(day.rank, PERIODS.map(p => data.rank[p][i])); assert.equal(peakOf(day), hi); assert(middle(day) > X[0] && middle(day) < X[5])
    const say = describeDay(day), peak = describePeak(day, HOURS)
    assert(peak.includes(HOURS[hi]) && peak.includes(HOURS[lo]) && peak.includes(`全路網第 ${day.rank[hi]} 名`) && peak.includes(`平均高 ${Math.round((day.heat[hi] - 1) * 100)}%`))
    const peakEn = describePeak(day, HOURS_EN, 'en'); assert(/^it is most popular .*\.$/.test(peakEn) && !/undefined|NaN|null|[\u2e80-\u9fff]/.test(peakEn), peakEn)
    assert(peakEn.includes(`(${HOURS_EN[hi].match(/\d.*/)}), ${Math.round((day.heat[hi] - 1) * 100)}% above`) && peakEn.includes(`#${day.rank[hi]} among`) && peakEn.includes(`(${HOURS_EN[lo].match(/\d.*/)})`) && peakEn.endsWith(`at #${day.rank[lo]}.`), peakEn)
    const en = describeDay(day, 'en'); assert(/^it .*\.$/.test(en) && !/undefined|NaN|[\u2e80-\u9fff]/.test(en), en)
    assert.equal(en.includes('equally popular'), say.startsWith('一整天')); assert.equal(en.includes('more popular as the day goes on'), say.includes('越晚')); assert.equal(en.includes('less so as the day goes on'), say.includes('越早'))
    if (!en.includes('equally popular')) assert(en.includes(`#${day.rank[hi]} `) && en.includes('#' + day.rank[lo]) || day.rank[hi] === day.rank[lo], en)
    if (say.startsWith('一整天')) assert(Math.max(...day.heat) - Math.min(...day.heat) < .2)
    else assert(say.includes(`第 ${day.rank[hi]} 名`) && say.includes(HOME_PERIODS[hi][1]) && say.includes(HOME_PERIODS[lo][1] + '最冷清'), name + say)
    if (say.includes('越晚')) assert(hi === 5 && lo === 0); if (say.includes('越早')) assert(hi === 0 && lo === 5)
    assert.doesNotMatch(ridge(day.heat, v => 300 - v * 90, 460).fill, /NaN|undefined/)
  }
}
// Earlier stations come first: a day that only wakes up in the morning is before one that only wakes up at night.
assert(middle({ heat: [2, 1, 1, 1, 1, 1] }) < middle({ heat: [1, 1, 1, 1, 1, 1] }) && middle({ heat: [1, 1, 1, 1, 1, 1] }) < middle({ heat: [1, 1, 1, 1, 1, 2] }))

// 4. No page judges with a threshold any more; the table in the research report is what the data says today.
const doc = read(REPORT); assert(doc.includes(await report()))
const { module: { renderMethod } } = await bundle('src/method/page.ts'), { module: { renderStudy } } = await bundle('src/study/page.ts')
for (const html of [renderMethod(), renderStudy()]) { assert.doesNotMatch(html, /幾乎一樣|href="\/api"/); assert.equal((html.match(/比較準/g) ?? []).length, 1) }
assert.match(renderStudy(), /名單不同，不代表哪一種比較好/); assert.match(renderStudy('en'), /A different list does not mean a better one/); assert.match(renderStudy('en'), /does not mean PageRank is more accurate/)
// The method page in both languages: the same headings, paragraphs, tables, formulas and numbers.
{
  const main = h => h.slice(h.indexOf('<main'), h.indexOf('<footer')), [zh, en] = [renderMethod(), renderMethod('en')].map(main)
  const tags = h => (h.match(/<\/?(section|h[1-6]|p|div|dl|dt|dd|table|thead|tbody|tr|th|td|details|summary|ul|ol|li)\b/g) ?? []).join(' ')
  assert.equal(tags(en), tags(zh))
  const numbers = h => (h.replace(/<caption>.*?<\/caption>/gs, '').replace(/<[^>]+>/g, ' ').match(/\d+\.\d+%?|\d+%/g) ?? []).sort()
  assert(numbers(zh).length > 40); assert.deepEqual(numbers(en), numbers(zh))
  assert.doesNotMatch(renderMethod('en').replace(/<(\w+)[^>]*lang="zh-Hant-TW"[^>]*>.*?<\/\1>/gs, ''), /[\u2e80-\u9fff]|undefined/); assert.match(en, /not live crowding/)
  for (const page of [renderMethod(), renderMethod('en')]) for (const [lang, path] of [['zh-Hant-TW', '/method'], ['en', '/en/method']]) assert(page.includes(`<link rel="alternate" hreflang="${lang}" href="https://metro-go.pages.dev${path}">`))
}

// 5. The attribution follows the annex of the licence, on every page with data.
const { module: { renderHome } } = await bundle('src/home/page.ts')
for (const html of [renderHome('en'), renderCity('en'), renderMethod('en'), renderStudy('en'), renderStation('R28', 'en')]) assert(html.replace(/<[^>]+>/g, '').includes(`Taipei Rapid Transit Corporation (臺北大眾捷運股份有限公司), 2025–${HOME_MONTH.slice(0, 4)}, 臺北捷運每日分時各站OD流量統計資料`) && html.includes('The Open Data is made available to the public under the Open Government Data License') && html.includes('https://data.gov.tw/license'))
for (const html of [renderHome(), renderCity(), renderMethod(), renderStudy(), renderStation('R28')]) assert(html.replace(/<[^>]+>/g, '').includes(`臺北大眾捷運股份有限公司 2025–${HOME_MONTH.slice(0, 4)} 年「臺北捷運每日分時各站OD流量統計資料」。此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license`))
console.log('Pages OK: 136 station pages,', checked, 'with features from web pages,', lack.length, 'without arrivals:', lack.join(' '))
