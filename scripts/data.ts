// Deliberately offline. No upload, auto-merge or contributor code execution.
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { entrySchema } from '../src/data/validation.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const name = 'benchmark-v1.schema.json'
const filename = join(root, 'schemas', name)
const canonical = JSON.stringify(z.toJSONSchema(entrySchema), null, 2) + '\n'
const [command, path, ...extra] = process.argv.slice(2)

async function run() {
  if (extra.length || !command)
    throw new Error('Usage: data.ts check | schema | review FILE | export NEW_DIR')
  if (command === 'schema' && !path) {
    await writeFile(filename, canonical)
    return
  }
  if (
    JSON.stringify(JSON.parse(await readFile(filename, 'utf8'))) !== JSON.stringify(JSON.parse(canonical))
  ) {
    throw new Error('Schema drift. Review backwards compatibility before running data.ts schema.')
  }
  const { entries, review } = await import('../src/data/index.ts')
  const raw = await readFile(join(root, 'data/benchmarks.json'), 'utf8')
  // Require canonical order and representation, including no duplicate keys.
  if (raw.replace(/\r\n/g, '\n') !== JSON.stringify(entries, null, 2) + '\n') {
    throw new Error('Expected canonical benchmark JSON. Rebuild from reviewed records only.')
  }
  if (command === 'check' && !path) {
    console.log('Validated Open Data v1 records:', entries.length)
    return
  }
  if (command === 'review' && path) {
    const stat = await lstat(path)
    if (!stat.isFile() || stat.size > 16_384) throw new Error('Expected a regular JSON file up to 16 KiB')
    const input = await readFile(path, 'utf8')
    let value: unknown
    try {
      value = JSON.parse(input)
    } catch {
      throw new Error('Invalid JSON')
    }
    // Only print the validated reconstruction. Never copy input bytes or
    // include unverified raw text in a CI log or a maintained dataset.
    console.log(JSON.stringify(review(value), null, 2))
    return
  }
  if (command === 'export' && path) {
    const out = resolve(path)
    const card = await readFile(join(root, 'data/README.md'), 'utf8')
    await mkdir(out)
    const save = (file: string, text: string) => writeFile(join(out, file), text, { flag: 'wx' })
    await save('README.md', card)
    await save(name, canonical)
    await save('benchmarks.jsonl', entries.map((row) => JSON.stringify(row) + '\n').join(''))
    console.log('Exported Open Data v1 records:', entries.length)
    if (!entries.length) console.log('Empty dataset. Do not publish until a contribution passes review.')
    return
  }
  throw new Error('Usage: data.ts check | schema | review FILE | export NEW_DIR')
}

run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Failed to process dataset')
  process.exitCode = 1
})
