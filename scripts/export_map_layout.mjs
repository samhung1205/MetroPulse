// Copy the coordinates, line order and label offsets of public/static/mrt-map.js into src/data/map-layout.json,
// so the homepage draws the same route map. Usage: node scripts/export_map_layout.mjs
import { readFileSync, writeFileSync } from 'node:fs'

export const FILE = 'src/data/map-layout.json'
export function mapLayout() {
  const source = readFileSync('public/static/mrt-map.js', 'utf8')
  const body = source.slice(source.indexOf('{', source.indexOf('=>')) + 1, source.indexOf('const Y_STATION_NAMES'))
  const { colors, coords, paths, labels } = new Function(body +
    '\nreturn { colors: LINE_COLORS, coords: STATION_COORDS, paths: LINE_PATHS, labels: LABEL_OFFSETS }')()
  return JSON.stringify({
    colors,
    coords: Object.fromEntries(Object.entries(coords).map(([id, p]) => [id, [p.x, p.y]])),
    paths,
    labels: Object.fromEntries(Object.entries(labels).filter(([, l]) => l.dx || l.dy).map(([id, l]) => [id, [l.dx, l.dy, l.anchor]])),
  }) + '\n'
}
if (import.meta.main) writeFileSync(FILE, mapLayout())
