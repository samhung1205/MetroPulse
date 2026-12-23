// Bundle the current source and bind it to the corrected 119-station database, read-only.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'

export const DB = 'scripts/output/corrected-20261222-119.nosync/aggregate.sqlite'

export async function bundle(entry) {
  const out = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', metafile: true })
  const module = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'))
  return { module, inputs: Object.keys(out.metafile.inputs) }
}

export async function localApp(path = DB) {
  const db = new DatabaseSync(path, { readOnly: true })
  db.exec('PRAGMA query_only=ON')
  const log = []
  const env = { mrt_rank_db: { prepare(sql) {
    assert.match(sql, /^\s*SELECT/i)
    assert.doesNotMatch(sql, /daily_od_flow/i)
    log.push(sql)
    const st = db.prepare(sql)
    const bind = (...a) => ({ first: async () => st.get(...a) ?? null, all: async () => ({ results: st.all(...a) }) })
    return { bind, ...bind() }
  } } }
  const { module } = await bundle('src/index.ts')
  return { app: module.default, env, db, log }
}
