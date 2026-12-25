// Build the static website for publication: no Pages Functions, no D1, nothing but the files the pages read.
// Writes only to scripts/output/site.nosync. Never touches dist/, never contacts Cloudflare.
// Usage: node scripts/build_home_js.mjs && node scripts/build_site.mjs && node scripts/check_site.mjs
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { SCRIPTS, pageJs } from './build_home_js.mjs'
import { bundle } from './local_app.mjs'

export const OUT = 'scripts/output/site.nosync'
export async function siteFiles() {
  const { module: home } = await bundle('src/home/page.ts'), { module: station } = await bundle('src/station/page.ts'), { module: city } = await bundle('src/city/page.ts')
  const { module: study } = await bundle('src/study/page.ts'), { module: method } = await bundle('src/method/page.ts')
  const list = dir => readdirSync('public/' + dir).filter(f => f.endsWith('.json')).map(f => dir + '/' + f)
  const months = readdirSync('public/data').filter(d => /^\d{6}$/.test(d))
  const pages = {
    'index.html': home.renderHome(),
    'study.html': study.renderStudy(),
    'city.html': city.renderCity(),
    'method.html': method.renderMethod(),
    // Without 404.html, Pages answers every unknown path, including a missing data file, with the homepage and status 200.
    '404.html': home.renderNotFound(),
    // English. Pages answers an unknown address with the closest 404.html.
    'en/index.html': home.renderHome('en'), 'en/city.html': city.renderCity('en'), 'en/study.html': study.renderStudy('en'), 'en/method.html': method.renderMethod('en'), 'en/404.html': home.renderNotFound('en'),
    ...Object.fromEntries(station.STATION_CODES.map(code => [`en/station/${code}.html`, station.renderStation(code, 'en')])),
    // One per code, so /station/R10 and /station/BL12 both work.
    ...Object.fromEntries(station.STATION_CODES.map(code => [`station/${code}.html`, station.renderStation(code)])),
    '_redirects': '/analytics /study 302\n',   // old address of the research page; the query string is kept
    'data/LICENSE.txt': `臺北大眾捷運股份有限公司 ${home.DATA_YEARS} 年 臺北捷運每日分時各站OD流量統計資料\n${home.LICENSE_NOTICE}\n政府資料開放授權條款：https://data.gov.tw/license\n\n資料集：https://data.taipei/dataset/detail?id=63f31c7e-7fc3-418b-bd82-b95158755b4d\n這個資料夾的檔案由順路整理和計算，已和原始資料不同。提供機關沒有為結果背書。\nstation-info.json 和 station-info-en.json 的車站特色由順路自行整理，不屬於上述資料。\n`,
  }
  const copies = [
    ...Object.keys(SCRIPTS).map(f => f.replace('public/', '')), ...['home', 'pages', 'study'].map(n => `static/${n}.css`), ...['day', 'dusk', 'night'].map(n => `static/hero/${n}.webp`), ...['icon.svg', 'icon-32.png', 'icon-180.png', 'share.jpg'].map(n => 'static/icons/' + n),
    'data/station-info.json', 'data/station-info-en.json', ...months.map(m => `data/${m}/stations.json`), ...list('data/ranges'), ...list('data/station'),
    'data/total/stations.json', ...list('data/total/od'),   // departures: only the total of all months, no single month
  ]
  return { pages, copies }
}
if (import.meta.main) {
  for (const f of Object.keys(SCRIPTS)) assert.equal(readFileSync(f, 'utf8'), (await pageJs(f)).text, 'Run node scripts/build_home_js.mjs first')
  const { pages, copies } = await siteFiles()
  rmSync(OUT, { recursive: true, force: true })
  for (const f of [...Object.keys(pages), ...copies]) mkdirSync(dirname(`${OUT}/${f}`), { recursive: true })
  for (const [f, text] of Object.entries(pages)) writeFileSync(`${OUT}/${f}`, text)
  for (const f of copies) cpSync('public/' + f, `${OUT}/${f}`)
  console.log(OUT, Object.keys(pages).length + copies.length, 'files')
}
