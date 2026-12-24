// Check the publication folder: exactly the expected files, and none of the things that must not be published.
// Writes the full list with sizes and SHA-256 to docs/operations/site-files.csv. Usage: node scripts/check_site.mjs [--check]
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { OUT, siteFiles } from './build_site.mjs'

export const LIST = 'docs/operations/site-files.csv'
const { pages, copies } = await siteFiles(), want = [...Object.keys(pages), ...copies].sort()
const entries = readdirSync(OUT, { recursive: true, withFileTypes: true })
assert(entries.every(e => e.isFile() || e.isDirectory()), 'links are not allowed')
const files = entries.filter(e => e.isFile()).map(e => `${e.parentPath}/${e.name}`.slice(OUT.length + 1)).sort()
assert.deepEqual(files, want)
for (const [f, text] of Object.entries(pages)) assert.equal(readFileSync(`${OUT}/${f}`, 'utf8'), text, f)
for (const f of copies) assert(readFileSync(`${OUT}/${f}`).equals(readFileSync('public/' + f)), f)
assert(!files.some(f => /^(_worker|_routes|functions|docs)|\.(csv|sql|sqlite|env|ts|map|md|py)$|(^|\/)\./.test(f)))

// Names and ids from the mixed place data, where that data is still in the repository. Words the site's own tables also use do not count.
const places = new Set(), own = readFileSync('seed.sql', 'utf8') + readFileSync('public/data/station-info.json', 'utf8')
for (const f of ['src/data/nearby-v9.json', 'src/data/nearby.json']) if (existsSync(f)) for (const p of Object.values(JSON.parse(readFileSync(f, 'utf8')).places)) if (p.name.length >= 4 && !own.includes(p.name)) places.add(p.name)
const BANNED = [
  ['place data', /openstreetmap|overpass|\bosm\b|\bodbl\b|Attraction_[A-Z0-9]+_\d+|"[nwr]\d{6,}"|preference-snapshot|nearby/i],
  ['diverse', /diverse|personalization/i],
  ['old API or D1', /["'`(=]\/api\b|mrt_rank_db|mrt-rank-db|\bD1\b|\bhono\b|SELECT .* FROM/i],
  ['internal paths', /docs\/|raw-cache|research-backup|\/Users\/|localhost|127\.0\.0\.1|sourceMappingURL/],
  ['keys', /CLOUDFLARE_|api[_-]?key|secret|BEGIN [A-Z ]*PRIVATE KEY|\bgh[pousr]_\w{20,}|\bsk-\w{20,}|Bearer \w{16,}|[\w.]+@[\w-]+\.\w{2,}/i],
]
let bytes = 0
const rows = files.map(f => {
  const body = readFileSync(`${OUT}/${f}`); bytes += body.length
  assert(body.length <= 25 * 1024 * 1024, 'Pages limit: 25 MiB a file')
  if (!/\.(webp|png|jpg)$/.test(f)) {
    const text = body.toString('utf8')
    for (const [what, pattern] of BANNED) assert(!pattern.test(text), `${what} in ${f}: ${text.match(pattern)?.[0]}`)
    for (const name of places) assert(!text.includes(name), `place name ${name} in ${f}`)
  }
  return `${f},${body.length},${createHash('sha256').update(body).digest('hex')}`
})
assert(files.length <= 20000)
for (const f of files.filter(f => f.endsWith('.html') && !f.endsWith('404.html'))) {
  const html = readFileSync(`${OUT}/${f}`, 'utf8')
  if (f.startsWith('en/')) {
    assert(html.includes('<html lang="en">') && html.includes('臺北大眾捷運股份有限公司</span>), 2025') && html.includes('The Open Data is made available to the public under the Open Government Data License') && html.includes('https://data.gov.tw/license') && html.includes('not live crowding'), f)
  } else assert(html.includes('臺北大眾捷運股份有限公司 2025') && html.includes('此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出') && html.includes('https://data.gov.tw/license') && html.includes('不是即時人潮'), f)
}
const list = 'file,bytes,sha256\n' + rows.join('\n') + '\n'
if (process.argv.includes('--check')) assert.equal(readFileSync(LIST, 'utf8'), list, 'The folder is not the reviewed one')
else writeFileSync(LIST, list)
const group = {}; for (const r of rows) { const [f, n] = r.split(','), k = f.replace(/^data\/\d{6}\/stations.json$/, 'data/<月份>/stations.json').replace(/\/[^/]*$/, m => m.includes('stations.json') ? m : '/*'); (group[k] ??= [0, 0])[0]++; group[k][1] += Number(n) }
console.table(Object.fromEntries(Object.entries(group).map(([k, [n, b]]) => [k, { files: n, bytes: b }])))
console.log(files.length, 'files,', bytes, 'bytes, list sha256', createHash('sha256').update(list).digest('hex'), places.size, 'place names checked')
