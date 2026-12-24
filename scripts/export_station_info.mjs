// Write public/data/station-info.json: names, codes and the site's own five feature scores per station.
// Source: seed.sql and migrations. No place data (OpenStreetMap, tourism bureau) is read or written.
// Usage: node scripts/export_station_info.mjs
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { siteData } from './site_data.mjs'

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
  assert.equal(Object.keys(stations).length, 119)
  assert.equal(Object.values(stations).filter(s => s.features).length, 41)
  return JSON.stringify({ source: 'MetroPulse 自訂的車站特色分數與說明，由人工設定，尚未逐筆查證', stations }) + '\n'
}
/** The same file with the features in English. src/data/features-en.json maps each Chinese text to its translation, so a changed text needs a new one. */
export function stationInfoEn() {
  const info = JSON.parse(stationInfo()), words = JSON.parse(readFileSync('src/data/features-en.json', 'utf8')), used = new Set()
  for (const s of Object.values(info.stations)) for (const f of Object.values(s.features ?? {})) {
    assert(words[f[1]], 'no English for ' + f[1])
    used.add(f[1]); f[1] = words[f[1]]
  }
  assert.deepEqual(Object.keys(words).filter(w => !used.has(w)), [], 'translations that are no longer used')
  info.source = 'Station scores and notes written by hand for MetroPulse, not all checked. English translated from station-info.json'
  return JSON.stringify(info) + '\n'
}
if (import.meta.main) { writeFileSync(FILE, stationInfo()); writeFileSync(FILE_EN, stationInfoEn()) }
