// Run from the repository root with Node 24. No Cloudflare bindings.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tripsFrom, tripLabel } from '../src/lib/network.ts'

const stations = JSON.parse(readFileSync('public/static/stations-fallback.json', 'utf8'))
assert.equal(stations.length, 136)
for (const { id, name_zh } of stations) {
  const trips = tripsFrom(id)
  assert.equal(trips.size, stations.length)
  for (const to of stations) {
    const trip = trips.get(to.id)
    assert(trip, id + ' → ' + to.id)
    assert.deepEqual(trip, tripsFrom(to.id).get(id))
    assert.equal(trip.cost_score === 0, name_zh === to.name_zh)
    assert.equal(trip.cost_score, trip.station_count + 3 * trip.transfer_count)
  }
}
assert.equal(tripsFrom('BL12'), tripsFrom('R10'))
assert.equal(tripsFrom('unknown').size, 0)
for (const [from, to, stops, changes, outside = false] of [
  ['BL11', 'R10', 1, 0], ['G12', 'R11', 2, 0],
  ['R22A', 'R22', 1, 0], ['R22A', 'R23', 2, 1],
  ['G03A', 'G04', 2, 1], ['R01', 'R03', 2, 0],
  ['O11', 'O50', 2, 0], ['O13', 'O50', 2, 1],
  ['Y08', 'G05', 2, 1], ['Y17', 'Y19', 2, 0],
  ['Y15', 'BL06', 2, 1, true], ['BL09', 'Y18', 2, 1, true],
  ['BR01', 'BR24', 17, 1], // BR10 → BL15 saves six stops
]) {
  const t = tripsFrom(from).get(to)
  assert.deepEqual([t.station_count, t.transfer_count, t.outside_transfer],
    [stops, changes, outside], from + ' → ' + to)
}
// the site once added a stop and a transfer when leaving an interchange on another line.
// Check every code of both stations, and the label shown to users.
for (const [from, to, stops] of [
  ['西門', '中山', 2], ['西門', '北門', 1], ['西門', '中正紀念堂', 2],
  ['台北車站', '中山', 1], ['台北車站', '劍潭', 5],
]) {
  const codes = name => stations.filter(s => s.name_zh === name).map(s => s.id)
  assert(codes(from).length === 2 && codes(to).length)
  for (const a of codes(from)) for (const b of codes(to)) {
    const t = tripsFrom(a).get(b)
    assert.deepEqual([t.station_count, t.transfer_count, tripLabel(t)], [stops, 0, `搭 ${stops} 站 · 直達`],
      `${from} ${a} → ${to} ${b}`)
  }
}
assert.equal(tripLabel(tripsFrom('BL08').get('Y17')), '站外步行銜接')
console.log('Network OK', stations.length ** 2, 'ordered code pairs')
