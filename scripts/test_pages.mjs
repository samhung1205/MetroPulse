// Station pages, 「城市的一天」, 「推薦方法」 and the attribution: generated files against the data. No database involved.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { CITY, STATION, pageJs } from './build_home_js.mjs'
import { FILE as TITLE, cityTitle as makeTitle } from './export_city_title.mjs'
import { REPORT, report } from './nearly_same.mjs'
import { bundle } from './local_app.mjs'

const read = f => readFileSync(f, 'utf8'), json = f => JSON.parse(read(f))
const { module: { dayOf, describeDay, describePeak, ridge } } = await bundle('src/lib/heat.ts')
const { module: { CITY_STATIONS, cityTitle, renderCity } } = await bundle('src/city/page.ts')
const { module: { STATION_CODES, renderStation } } = await bundle('src/station/page.ts')
const { module: { noDepartures, odFile, recommendFrom } } = await bundle('src/home/engine.ts')
const { module: { HOME_MONTH, HOME_PERIODS, HOME_PREFERENCES, hoursLabel } } = await bundle('src/home/page.ts')
const month = json(`public/data/${HOME_MONTH}/stations.json`), info = json('public/data/station-info.json').stations
const PERIODS = HOME_PERIODS.map(p => p[0]), HOURS = HOME_PERIODS.map(hoursLabel)
const NO_ARRIVALS = ['大坪林', '十四張', '秀朗橋', '景平', '中和', '橋和', '中原', '板新', '新埔民生', '幸福', '新北產業園區', '廣慈/奉天宮']

// 1. The bundles are current, read static files only, and carry no place data, fixed ranking or minutes.
for (const [file, want] of [[CITY, ['/?', '/city', '/data/', '/data/station-info.json', '/station/', '/study']], [STATION, ['/?', '/city', '/data/', '/data/station-info.json', '/station/', '/study']]]) {
  const js = await pageJs(file)
  assert.equal(read(file), js.text)
  assert.deepEqual([...new Set(js.text.match(/["'`]\/[a-z?][^"'`\s]*/g).map(u => u.slice(1).replace(/\$\{.*/, '')))].sort(), want)
  assert(js.inputs.every(f => /^src\/(home|lib|city|station)\/|^src\/data\/(map-layout|month|city-title)\.json$/.test(f)) && !js.inputs.some(f => /preference-snapshot|nearby|personalization/.test(f)), String(js.inputs))
  assert.doesNotMatch(js.text, /分鐘|\/api|openstreetmap|osm\b/i)
}

// 2. One page per station code. Features are the site's own words, or 「尚未整理」.
assert.equal(STATION_CODES.length, 136); assert.equal(renderStation('X99'), null)
const escape = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
let missing = 0
for (const [name, s] of Object.entries(info)) for (const code of s.codes) {
  const html = renderStation(code), shown = [...html.matchAll(/<dd>(.*?)<\/dd>/g)].map(m => m[1])
  assert(html.includes(`data-station="${escape(name)}"`) && s.codes.every(c => html.includes('>' + c + '</span>')))
  assert.deepEqual([...shown].sort(), Object.values(s.features ?? {}).map(f => escape(f[1])).sort())
  assert.equal(html.includes('尚未整理'), !s.features); if (!s.features && code === s.codes[0]) missing++
  assert.doesNotMatch(html, /分鐘|待補/); assert.match(html, /不是即時人潮/)
}
assert.equal(missing, 78)

// 3. The day: the same heat as the recommendation, the month file's ranks, and nothing for stations without arrivals.
const days = Object.fromEntries(month.stations.map(n => [n, dayOf(month, n)]))
const lack = month.stations.filter(n => !days[n])
assert.deepEqual(lack, month.stations.filter((_, i) => month.status[i])); assert(lack.every(n => NO_ARRIVALS.includes(n)), String(lack))
for (const [i, name] of month.stations.entries()) {
  const day = days[name]; if (!day) continue
  const pr = PERIODS.map(p => month.pagerank.all[p][i]), hi = pr.indexOf(Math.max(...pr)), lo = pr.indexOf(Math.min(...pr))
  day.heat.forEach((v, k) => assert(Math.abs(v - pr[k] / (pr.reduce((a, b) => a + b) / 6)) < 1e-12))
  assert.deepEqual(day.rank, PERIODS.map(p => month.rank.all[p][i]))
  const say = describeDay(day), peak = describePeak(day, HOURS)
  assert(peak.includes(HOURS[hi]) && peak.includes(HOURS[lo]) && peak.includes(`全路網第 ${day.rank[hi]} 名`) && peak.includes(`平均高 ${Math.round((day.heat[hi] - 1) * 100)}%`))
  if (say.startsWith('一整天')) assert(Math.max(...day.heat) - Math.min(...day.heat) < .2)
  else assert(say.includes(`第 ${day.rank[hi]} 名`) && say.includes(HOME_PERIODS[hi][1]) && say.includes(HOME_PERIODS[lo][1] + '最冷清'), name + say)
  if (say.includes('越晚')) assert(hi === 5 && lo === 0); if (say.includes('越早')) assert(hi === 0 && lo === 5)
  assert.doesNotMatch(ridge(day.heat, v => 300 - v * 90, 460).fill, /NaN|undefined/)
}

// 4. The headline of 「城市的一天」 comes from the data: the file is current, and the hand-made lists of Neihu and New Taipei agree.
const NEIHU = ['西湖', '港墘', '文德', '內湖', '大湖公園', '葫洲'], rank = k => Object.keys(days).filter(n => days[n]).sort((a, b) => days[b].heat[k] - days[a].heat[k])
const NEW_TAIPEI = ['丹鳳', '輔大', '新莊', '頭前庄', '先嗇宮', '三重', '菜寮', '三重國小', '三和國中', '徐匯中學', '三民高中', '蘆洲', '頂溪', '永安市場', '景安', '南勢角', '頂埔', '永寧', '土城', '海山', '亞東醫院', '府中', '板橋', '新埔', '江子翠', '淡水', '紅樹林', '竹圍', '新店', '新店區公所', '七張', '小碧潭', '大坪林']
const title = json(TITLE), all = readdirSync('public/data').filter(d => /^\d{6}$/.test(d)).sort()
assert.deepEqual(title, await makeTitle(all.at(-1))); assert.equal(title.month, HOME_MONTH)
assert.deepEqual([title.morning.top, title.night.top], [rank(0).slice(0, 5), rank(5).slice(0, 5)])
for (const m of all) {
  const { morning, night } = await makeTitle(m)
  if (morning.place === '內湖') assert(morning.top.slice(0, 2).every(n => NEIHU.includes(n)), m)
  if (night.place === '新北') assert(night.top.filter(n => NEW_TAIPEI.includes(n)).length >= 4, m)
}
assert.equal(cityTitle(title), `早上熱在${title.morning.place}，<br>晚上熱在${title.night.place}`); assert(renderCity().includes(`<h1>${cityTitle(title)}</h1>`))
assert.match(cityTitle({ morning: { place: '新北', top: [] }, night: { place: '新北', top: [] } }), /^早上到晚上，<br>都熱在新北$/)
assert(CITY_STATIONS.every(n => days[n]))

// 5. Stations without arrivals can still be a starting point when the file has departures. The other one is never guessed.
for (const name of lack) {
  const r = recommendFrom({ month, od: json('public' + decodeURIComponent(odFile(HOME_MONTH, name))), info: { stations: info }, origin: name, period: 'afternoon', preference: 'attraction' })
  if (noDepartures(month, name)) assert(!r.available && !r.popular.length)
  else { assert(r.available); assert.equal(r.picks.length, 3); assert.equal(r.popular.length, 5); assert(r.popular.every(p => p.perDay > 0)) }
}

// 6. No page judges with a threshold any more; the table in the research report is what the data says today.
const doc = read(REPORT); assert(doc.includes(await report()))
const { module: { renderMethod } } = await bundle('src/method/page.ts'), { module: { renderStudy } } = await bundle('src/study/page.ts')
for (const html of [renderMethod(), renderStudy()]) { assert.doesNotMatch(html, /幾乎一樣|href="\/api"/); assert.equal((html.match(/比較準/g) ?? []).length, 1) }
assert.match(renderStudy(), /名單不同，不代表哪一種比較好/)

// 7. The attribution follows the annex of the licence, on every page with data.
const { module: { renderHome } } = await bundle('src/home/page.ts')
for (const html of [renderHome(), renderCity(), renderMethod(), renderStudy(), renderStation('R28')]) assert(html.replace(/<[^>]+>/g, '').includes(`臺北大眾捷運股份有限公司 2025–${HOME_MONTH.slice(0, 4)} 年「臺北捷運每日分時各站OD流量統計資料」。此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license`))
console.log('Pages OK: 136 station pages,', missing, 'without features,', lack.length, 'without arrivals:', lack.join(' '))
