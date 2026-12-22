// The site's own tables (first migration, seed.sql, later migrations) in memory. No D1 client, no network.
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

export function siteData() {
  const db = new DatabaseSync(':memory:')
  const files = readdirSync('migrations').filter(f => f.endsWith('.sql')).sort().map(f => 'migrations/' + f)
  for (const f of [files[0], 'seed.sql', ...files.slice(1)]) db.exec(readFileSync(f, 'utf8'))
  return db
}
