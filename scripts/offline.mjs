import { buildSync } from 'esbuild'
// Optional post-build export. No bundler plugin or runtime server is required.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'

const read = (path) => readFileSync('dist/' + path, 'utf8')
const type = { '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp' }
function embed(path) {
  const mime = type[extname(path)]
  if (!mime) throw Error('Unknown static file: ' + path)
  return 'data:' + mime + ';base64,' + readFileSync('dist/' + path).toString('base64')
}
const assets = readdirSync('dist/assets')
function entry(ext) {
  const candidates = assets.filter((name) => name.startsWith('index-') && extname(name) === ext)
  if (candidates.length !== 1) throw Error('Expected a single entry for ' + ext)
  return read('assets/' + candidates[0])
}
const css = entry('.css').replace(
  /url\(\.\/([\w.-]+)\)/g,
  (_, name) => 'url(' + embed('assets/' + name) + ')',
)
// Inline the optional database chunks while keeping regular web navigation lazy.
const entryPoint = assets.find((n) => n.startsWith('index-') && n.endsWith('.js'))
let js = buildSync({
  entryPoints: ['dist/assets/' + entryPoint],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  write: false,
}).outputFiles[0].text
if (/\bimport\s*\(/.test(js)) throw Error('Unresolved offline dependency')
for (const name of assets.filter((n) => n.endsWith('.svg')))
  js = js.replaceAll(name, () => embed('assets/' + name))
const page = read('index.html')
  .replace(
    /<script type="module" crossorigin src="\.\/assets\/index-[^"]+"><\/script>/,
    () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(
    /<link rel="stylesheet" crossorigin href="\.\/assets\/index-[^"]+">/,
    () => '<style>' + css + '</style>',
  )
  .replaceAll('./mark.svg', embed('mark.svg'))
  .replaceAll('./chip.webp', embed('chip.webp'))
const license = readFileSync('LICENSE', 'utf8') + '\n' + read('THIRD_PARTY.txt')
if (!page.includes('<style>') || !page.includes('<script type="module">'))
  throw Error('Unexpected HTML template')
writeFileSync(
  'build/SiliconFit-offline.html',
  page + '\n<!--\n' + license.replaceAll('--', '- -') + '\n-->\n',
)
