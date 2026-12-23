// Bundle the homepage, research, city and station pages into public/static/. The tests fail when a file is out of date.
// Usage: node scripts/build_home_js.mjs
import { writeFileSync } from 'node:fs'
import { build } from 'esbuild'

export const SCRIPTS = { 'public/static/home.js': 'src/home/client.ts', 'public/static/study.js': 'src/study/client.ts',
  'public/static/city.js': 'src/city/client.ts', 'public/static/station.js': 'src/station/client.ts' }
export const [FILE, STUDY, CITY, STATION] = Object.keys(SCRIPTS)
export async function pageJs(file) {
  const out = await build({ entryPoints: [SCRIPTS[file]], bundle: true, write: false, metafile: true, format: 'esm', target: 'es2022', minify: true, charset: 'utf8' })
  return { text: out.outputFiles[0].text, inputs: Object.keys(out.metafile.inputs).sort() }
}
if (import.meta.main) for (const file of Object.keys(SCRIPTS)) {
  const { text, inputs } = await pageJs(file)
  writeFileSync(file, text)
  console.log(file, text.length, 'bytes from', inputs.length, 'files')
}
