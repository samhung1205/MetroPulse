// Write src/data/city-title.json: where the stations hottest against their own average are, in the morning and at night.
// 「城市的一天」 builds its headline from it. The rule: the top two in one district -> that district; else four of the
// top five in one city -> that city; else the hottest station itself. Districts come from the site's own station table.
// Usage: node scripts/export_city_title.mjs
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { bundle } from './local_app.mjs'
import { siteData } from './site_data.mjs'

export const FILE = 'src/data/city-title.json'
const TAIPEI = '中正 大同 中山 松山 大安 萬華 信義 士林 北投 內湖 南港 文山'.split(' ').map(d => d + '區')
export async function cityTitle(month) {
  const { module: { dayOf } } = await bundle('src/lib/heat.ts')
  const data = JSON.parse(readFileSync(`public/data/${month}/stations.json`, 'utf8'))
  const district = Object.fromEntries(siteData().prepare('SELECT name_zh, district FROM stations').all().map(r => [r.name_zh, r.district]))
  const city = n => TAIPEI.includes(district[n]) ? '台北' : district[n] === '龜山區' ? '桃園' : '新北'
  const days = data.stations.flatMap(name => { const day = dayOf(data, name); return day ? [{ name, heat: day.heat }] : [] })
  const half = k => {
    const top = [...days].sort((a, b) => b.heat[k] - a.heat[k]).slice(0, 5).map(d => d.name)
    assert(top.every(n => district[n]))
    const most = ['台北', '新北'].find(c => top.filter(n => city(n) === c).length >= 4)
    return { place: district[top[0]] === district[top[1]] ? district[top[0]].replace(/區$/, '') : most ?? top[0], top }
  }
  return { month, morning: half(0), night: half(5) }
}
if (import.meta.main) {
  const month = readdirSync('public/data').filter(d => /^\d{6}$/.test(d)).sort().at(-1), title = await cityTitle(month)
  writeFileSync(FILE, JSON.stringify(title, null, 1) + '\n'); console.log(title)
}
