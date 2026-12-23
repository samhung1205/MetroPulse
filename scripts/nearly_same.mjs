// How the answer to "are PageRank and arrivals nearly the same?" depends on the threshold, over every month in public/data/.
// The website no longer uses a threshold. The table lives in the research report between the two markers.
// Usage: node scripts/nearly_same.mjs [--check]   --check: compare with the report, write nothing
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { bundle } from './local_app.mjs'

export const REPORT = 'docs/research/pagerank-arrivals-threshold-2026-12-23.md'
const PERIODS = ['morning_peak', 'morning', 'noon', 'afternoon', 'evening_peak', 'night']
export async function report() {
  const { module: { fitArrivals } } = await bundle('src/lib/arrivals.ts')
  const months = readdirSync('public/data').filter(d => /^\d{6}$/.test(d)).sort(), all = []
  for (const m of months) {
    const d = JSON.parse(readFileSync(`public/data/${m}/stations.json`, 'utf8'))
    for (const kind of ['weekday', 'weekend']) for (const period of PERIODS) {
      const { pearson, points } = fitArrivals(d.stations, d.pagerank[kind][period], d.arrivals[kind][period])
      const order = key => [...points].sort((a, b) => b[key] - a[key]).map(p => p.name), other = order('arrivals')
      const shift = order('pagerank').map((n, i) => Math.abs(i - other.indexOf(n)))
      all.push({ kind, period, pearson, gap: Math.max(...points.map(p => Math.abs(p.gap))), max: Math.max(...shift), mean: shift.reduce((a, b) => a + b, 0) / shift.length })
    }
  }
  const meets = (r, gap) => all.filter(x => x.pearson >= r && x.gap <= gap), old = meets(.999, 10), rest = all.filter(x => !old.includes(x))
  const mean = list => (list.reduce((n, x) => n + x.mean, 0) / list.length).toFixed(1), max = list => Math.max(...list.map(x => x.max))
  const rows = [[.999, 5], [.999, 8], [.999, 9], [.999, 10], [.999, 11], [.999, 12], [.999, 15], [.9985, 10], [.9995, 10]].map(([r, gap]) => {
    const ok = meets(r, gap), at = kind => ok.filter(x => x.kind === kind && x.period === 'afternoon').length
    return `| ${r} | ${gap}%${r === .999 && gap === 10 ? '（原本的門檻）' : ''} | ${at('weekday')} | ${at('weekend')} | ${ok.length - at('weekday') - at('weekend')} | ${ok.length} |`
  })
  return `| 相關係數至少 | 每站差距最多 | 平日下午 | 假日下午 | 其他 10 種時段 | 合計 |
|---|---|---:|---:|---:|---:|
${rows.join('\n')}

- 範圍：${months.length} 個月、平日和假日、六個時段，共 ${all.length} 個組合。平日下午和假日下午是 ${months.length} 個月裡符合的月份數，另外兩欄是組合數。
- 相關係數最低也有 ${Math.min(...all.map(x => x.pearson)).toFixed(3)}，只看它分不出差別。
- 平日下午有 ${all.filter(x => x.kind === 'weekday' && x.period === 'afternoon' && x.gap >= 9 && x.gap <= 11).length} 個月的最大差距落在 9% 到 11% 之間，所以門檻稍微移動，月份數就變很多。
- 改用人次排名次時，符合原本門檻的 ${old.length} 個組合平均每站差 ${mean(old)} 名，最多 ${max(old)} 名。不符合的平均差 ${mean(rest)} 名，最多 ${max(rest)} 名。`
}
if (import.meta.main) {
  const text = readFileSync(REPORT, 'utf8'), next = text.replace(/(<!-- table -->\n)[\s\S]*?(<!-- \/table -->)/, `$1${await report()}\n$2`)
  if (process.argv.includes('--check')) assert.equal(text, next)
  else writeFileSync(REPORT, next)
  console.log(REPORT, 'is current')
}
