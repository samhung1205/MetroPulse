// Write public/data/station-info.json: names, codes and the site's own five feature scores per station.
// Source: 41 stations from seed.sql and migrations, 78 from src/data/station-features.json, which lists a source for every line.
// Something nobody found is [0.2, ''], so "any" has five scores for every station. No place data (OpenStreetMap, tourism bureau) is read or written.
// Usage: node scripts/export_station_info.mjs
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { siteData } from './site_data.mjs'

const NOT_FOUND = 0.2, KINDS = ['attraction', 'family', 'food', 'nightlife', 'shopping']
export const FILE = 'public/data/station-info.json', FILE_EN = 'public/data/station-info-en.json'
export function stationInfo() {
  const db = siteData(), stations = {}
  for (const r of db.prepare('SELECT * FROM stations ORDER BY line, station_number').all()) {
    const s = stations[r.name_zh] ??= { en: r.name_en, codes: [] }
    // Some interchanges carry two English spellings. Show the fuller one, keep both searchable.
    if (r.name_en !== s.en) {
      s.also = [s.en, r.name_en].sort((a, b) => a.length - b.length)[0]
      s.en = [s.en, r.name_en].sort((a, b) => b.length - a.length)[0]
    }
    s.codes.push(r.id)
  }
  for (const t of db.prepare('SELECT s.name_zh, t.* FROM station_tags t JOIN stations s ON s.id = t.station_id ORDER BY t.station_id, t.tag_category').all()) {
    const f = stations[t.name_zh].features ??= {}
    assert(!f[t.tag_category], 'duplicate ' + t.name_zh)
    f[t.tag_category] = [t.tag_score, t.tag_reason]
  }
  assert.equal(Object.values(stations).filter(s => s.features).length, 41)
  const web = JSON.parse(readFileSync('src/data/station-features.json', 'utf8'))
  for (const [name, found] of Object.entries(web.stations)) {
    assert(stations[name] && !stations[name].features, name); assert(Object.keys(found).every(k => KINDS.includes(k)), name)
    for (const f of Object.values(found)) assert((f.score > NOT_FOUND || f.score === NOT_FOUND && f.text.split("、").every(t => t.includes("（較遠）"))) && f.score <= 1 && f.text && f.sources.length && f.sources.every(u => u.startsWith('https://')), name + ' ' + f.text)
    stations[name].checked = web.checked
    stations[name].features = Object.fromEntries(KINDS.map(k => [k, found[k] ? [found[k].score, found[k].text] : [NOT_FOUND, '']]))
  }
  assert.equal(Object.keys(stations).length, 119); assert(Object.values(stations).every(s => Object.keys(s.features).length === 5))
  return JSON.stringify({ source: 'MetroPulse 自訂的車站特色分數與說明，由人工設定。有 checked 的站依網路資料整理，來源在 src/data/station-features.json；其他 41 站尚未逐筆查證。文字空白是沒有查到', stations }) + '\n'
}
/** The same file with the features in English. src/data/features-en.json maps each Chinese text to its translation, so a changed text needs a new one. */
export function stationInfoEn() {
  const info = JSON.parse(stationInfo()), words = JSON.parse(readFileSync('src/data/features-en.json', 'utf8')), used = new Set()
  for (const s of Object.values(info.stations)) for (const f of Object.values(s.features)) if (f[1]) {
    assert(words[f[1]], 'no English for ' + f[1])
    used.add(f[1]); f[1] = words[f[1]]
  }
  assert.deepEqual(Object.keys(words).filter(w => !used.has(w)), [], 'translations that are no longer used')
  info.source = 'Station scores and notes written by hand for MetroPulse, not all checked. An empty note means nothing was found. English translated from station-info.json'
  return JSON.stringify(info) + '\n'
}
if (import.meta.main) { writeFileSync(FILE, stationInfo()); writeFileSync(FILE_EN, stationInfoEn()) }
