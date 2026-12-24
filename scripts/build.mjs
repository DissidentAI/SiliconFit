import { build } from 'esbuild'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
const files = {}
for (const path of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!path.isFile()) continue
  const file = join(path.parentPath, path.name)
  files[file.substring(4).split(sep).join('/')] = readFileSync(file).toString('base64')
}
if (!files['/index.html']) throw Error('Build web first')
await build({
  entryPoints: ['src/cli.ts'],
  outfile: 'build/siliconfit.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  define: { SF_ASSETS: JSON.stringify(files) },
  legalComments: 'eof',
})
writeFileSync(
  'build/sea.json',
  JSON.stringify({
    main: 'build/siliconfit.cjs',
    output: process.platform === 'win32' ? 'build/siliconfit.exe' : 'build/siliconfit',
    useCodeCache: false,
    disableExperimentalSEAWarning: true,
  }),
)
