import { parts } from './data/systems.ts'
import { modelIndex } from './data/models.ts'
import { findModels, partIndex, findParts } from './data/search.ts'
import { configure } from './scenario.ts'
import pkg from '../package.json' with { type: 'json' }
import { parseArgs } from 'node:util'
import { readFile, stat } from 'node:fs/promises'
import { reviewHistory } from './evidence.ts'
import { ZodError } from 'zod'
import { scan } from './native/scan.ts'
import { llamaBench } from './native/bench.ts'
import { models, recommend, goals, type Prediction } from './engine/index.ts'
import { contextSchema, example, profile, optionsSchema, backend } from './profile.ts'
import { catalogModel, execute, history, localHistory, save } from './local.ts'
import { contribution } from './data/index.ts'
import { desktop } from './server.ts'
import type { Hardware, Progress, Run } from './contracts.ts'
const help = `SiliconFit ${pkg.version} · Your hardware. Your models. Your intelligence.
  desktop [--no-open]
  scan | report [--format json]
  models [--catalog]
  hardware [--kind cpu|gpu|soc|phone|system] [--search TEXT]
  library [--search TEXT] [--registry Ollama|"Hugging Face"]
  simulate --device "Google Pixel 9" [--app-limit 4]
  recommend [--use-case coding] [--context 4096] [--occupied 256] [--hardware report.json]
  simulate [--ram 32] [--vram 12] [--backend CUDA] [--bandwidth 60]
  compare TAG TAG [--hardware report.json]
  install TAG --yes
  benchmark --model TAG [--mode quick|standard|deep|custom] --yes
  benchmark --gguf FILE --threads 1 --yes
  history [--threads N] [--json]
  export-benchmark [--index 0]
  --json for structured output. Omit --yes to preview workloads safely.
  Goals: ${goals.join(', ')}`
class Usage extends Error {}
const string = { type: 'string' } as const
const bool = { type: 'boolean' } as const
function print(rows: Prediction[]) {
  console.table(
    rows.map((p) => ({
      tag: p.model.id,
      fit: p.fit,
      'tok/s': p.speed?.map((v) => +v.toPrecision(2)).join('–') ?? 'unknown',
      basis: p.basis,
      'RAM GiB': p.ramGB?.toFixed(1) ?? '?',
      'VRAM GiB': p.vramGB?.toFixed(1) ?? '?',
      pareto: p.pareto,
    })),
  )
}
async function main() {
  const {
    positionals: [cmd, ...args],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: {
      json: bool,
      yes: bool,
      catalog: bool,
      help: bool,
      version: bool,
      'no-open': bool,
      format: string,
      model: string,
      mode: string,
      context: string,
      occupied: string,
      threads: string,
      batch: string,
      'gpu-layers': string,
      repeats: string,
      tokens: string,
      gguf: string,
      index: string,
      hardware: string,
      device: string,
      search: string,
      registry: string,
      kind: string,
      'app-limit': string,
      'use-case': string,
      ram: string,
      vram: string,
      backend: string,
      bandwidth: string,
      'gpu-bandwidth': string,
      watts: string,
    },
  })
  if (v.help || cmd === 'help') {
    console.log(help)
    return
  }
  if (v.version) {
    console.log(pkg.version)
    return
  }
  if (!cmd || cmd === 'desktop') {
    await desktop(!v['no-open'])
    return
  }
  const json = v.json || v.format === 'json'
  const output = (value: unknown) => console.log(JSON.stringify(value, null, json ? 0 : 2))
  const abort = new AbortController()
  process.once('SIGINT', () => {
    abort.abort()
    process.exitCode = 130
  })
  const progress = (p: Progress) => {
    if (!json)
      console.error(
        p.status || '',
        p.total && p.completed !== undefined ? Math.round((100 * p.completed) / p.total) + '%' : '',
      )
  }
  if (cmd === 'hardware' || cmd === 'library') {
    const rows =
      cmd === 'hardware'
        ? findParts(partIndex(parts), v.search || '', v.kind || '')
        : findModels(modelIndex, v.search || '', v.registry || '')
    if (json) output(rows)
    else {
      console.table(
        rows
          .slice(0, 40)
          .map(({ name, kind, registry, cpu, gpu, ram, vram, description }) => ({
            name,
            category: kind || registry,
            info:
              description ||
              [cpu, gpu, ram ? ram + ' GiB RAM' : '', vram ? vram + ' GiB VRAM' : '']
                .filter(Boolean)
                .join(' · '),
          })),
      )
      console.log(rows.length + ' results. Use --json for the full list.')
    }
    return
  }
  if (cmd === 'models') {
    const rows = v.catalog ? models : await execute({ action: 'inventory' }, abort.signal, progress)
    if (json) output(rows)
    else
      console.table(
        (rows as { id: string; quant: string | null; sizeGB: number }[]).map((m) => ({
          tag: m.id,
          quant: m.quant,
          GB: m.sizeGB.toFixed(2),
        })),
      )
    return
  }
  if (cmd === 'report' || cmd === 'scan') {
    const h = await scan()
    if (json || cmd === 'report') output(h)
    else {
      console.log(h.os, h.arch, '·', h.cpu, '·', h.ramGB?.toFixed(1) ?? '?', 'GiB RAM ·', h.backend)
      console.table(h.gpus)
      console.log('Detected tools:', h.engines?.join(', ') || 'none')
    }
    return
  }
  async function review() {
    const { records, runtime } = await localHistory()
    const tuning = optionsSchema.parse({
      mode: 'quick',
      context: 512,
      threads: v.threads === undefined ? undefined : +v.threads,
      batch: v.batch === undefined ? undefined : +v.batch,
      gpuLayers: v['gpu-layers'] === undefined ? undefined : +v['gpu-layers'],
    })
    return { records, ...reviewHistory(records, runtime, tuning) }
  }
  if (cmd === 'history') {
    const { records, audit } = await review()
    const rows = records.map(({ run: r }, i) => ({
      index: i,
      date: r.date,
      id: r.id,
      protocol: r.protocol,
      context: r.options.context,
      repeats: r.samples.length,
      median: r.median,
      ...audit[i],
    }))
    if (json) output(rows)
    else
      console.table(
        rows.map(({ index, id, context, repeats, median, status, replay }) => ({
          index,
          id,
          context,
          repeats,
          'tok/s': +median.toPrecision(3),
          calibration: status,
          'replay error %': replay ? +replay.errorPct.toFixed(1) : '—',
        })),
      )
    return
  }
  if (cmd === 'export-benchmark') {
    const pair = (await history())[Number(v.index ?? 0)]
    if (!pair) throw new Usage('No measurement at this index')
    output(contribution(pair.hardware, pair.run))
    return
  }
  if (cmd === 'install') {
    const m = catalogModel(args[0] || v.model || '')
    if (!v.yes)
      throw new Usage(
        'Download ' +
          m.id +
          ' (~' +
          m.sizeGB.toFixed(2) +
          ' GB, ' +
          m.license +
          '). Review ' +
          m.source +
          ' and add --yes to agree.',
      )
    output(await execute({ action: 'pull', id: m.id, confirmed: true }, abort.signal, progress))
    return
  }
  const context = Number(v.context ?? 4096)
  if (cmd === 'benchmark') {
    const options = optionsSchema.parse({
      mode: v.mode ?? 'quick',
      context,
      threads: v.threads ? +v.threads : undefined,
      batch: v.batch ? +v.batch : undefined,
      gpuLayers: v['gpu-layers'] ? +v['gpu-layers'] : undefined,
      repeats: v.repeats ? +v.repeats : undefined,
      tokens: v.tokens ? +v.tokens : undefined,
    })
    if (!v.yes)
      throw new Usage(
        'Benchmark may saturate CPU, GPU and memory. Choose an installed --model TAG or --gguf FILE and add --yes to start.',
      )
    if (v.gguf && v.model) throw new Usage('Select one runtime')
    let run: Run
    if (v.gguf) {
      const hardware = await scan()
      run = await llamaBench(v.gguf, options, abort.signal)
      await save({ hardware, run })
    } else {
      if (!v.model)
        throw new Usage('--model TAG is required. List installed models with siliconfit models.')
      run = (await execute(
        { action: 'benchmark', confirmed: true, id: v.model, options },
        abort.signal,
        progress,
      )) as Run
    }
    if (json) output(run)
    else {
      console.log(run.id, run.protocol, run.median.toFixed(2), 'tok/s · MAD', run.mad.toFixed(2))
      console.table(run.samples)
    }
    return
  }
  if (!['recommend', 'simulate', 'compare'].includes(cmd)) throw new Usage(help)
  contextSchema.parse(context)
  let h: Hardware
  if (v.device !== undefined) {
    if (v.hardware || cmd !== 'simulate' || v.vram || v['gpu-bandwidth'])
      throw new Usage('Use --device with simulate and no conflicting profile or VRAM')
    const matches = parts.filter(
      (p) =>
        ['phone', 'system', 'soc'].includes(p.kind) &&
        [p.name, p.source].some((x) => x.toLowerCase() === v.device!.toLowerCase()),
    )
    if (matches.length !== 1)
      throw new Usage('Select one exact device name or source URL from hardware --search')
    h = configure(example, matches[0])
  } else if (v.hardware) {
    const file = await stat(v.hardware)
    if (!file.isFile() || file.size > 131072)
      throw new Usage('Expected a hardware report below 128 KiB')
    h = profile.parse(JSON.parse(await readFile(v.hardware, 'utf8')))
  } else h = cmd === 'simulate' ? structuredClone(example) : await scan()
  const simulated =
    cmd === 'simulate' ||
    !!v.hardware ||
    [v['app-limit'], v.ram, v.vram, v.backend, v.bandwidth, v['gpu-bandwidth'], v.watts].some(
      (i) => i !== undefined,
    )
  if (v['app-limit'] !== undefined) h.appLimitGB = +v['app-limit']
  if (v.ram) {
    h.ramGB = +v.ram
    h.freeRamGB = null
  }
  if (v.vram)
    h.gpus =
      +v.vram === 0
        ? []
        : [
            {
              name: 'Simulated GPU',
              memory: 'dedicated',
              vramGB: +v.vram,
              freeGB: null,
              bandwidthGBs: null,
            },
          ]
  if (v['gpu-bandwidth'] && h.gpus[0]) h.gpus[0].bandwidthGBs = +v['gpu-bandwidth']
  if (v.backend) h.backend = backend.parse(v.backend)
  else if (!h.gpus.length) h.backend = 'CPU'
  if (v.bandwidth) h.bandwidthGBs = +v.bandwidth
  if (v.watts) h.watts = +v.watts
  const goal = v['use-case'] ?? 'general'
  if (!goals.some((g) => g === goal)) throw new Usage('Unknown goal. ' + goals.join(', '))
  const occupied = v.occupied === undefined ? Math.floor(context / 2) : Number(v.occupied)
  if (
    !Number.isSafeInteger(occupied) ||
    occupied < 0 ||
    occupied > context ||
    v.occupied?.trim() === ''
  )
    throw new Usage('--occupied must be between 0 and --context')
  const predictions = recommend(
    profile.parse(h),
    goal,
    context,
    simulated ? [] : (await review()).calibration,
    occupied,
  )
  if (cmd === 'compare' && args.length < 2) throw new Usage('Provide at least two catalogue tags')
  const rows =
    cmd === 'compare'
      ? args.map((tag) => predictions.find((p) => p.model.id === catalogModel(tag).id)!)
      : predictions
  if (json) output({ hardware: h, simulated, goal, context, occupiedTokens: occupied, results: rows })
  else {
    console.log(
      simulated ? 'Scenario' : 'Local hardware',
      h.cpu,
      h.backend,
      '·',
      goal,
      '·',
      context,
      'reserved ·',
      occupied,
      'occupied tokens',
    )
    print(rows)
  }
}
main().catch((e) => {
  const usage = e instanceof Usage || e instanceof ZodError || e?.code?.startsWith?.('ERR_PARSE_ARGS')
  process.exitCode = process.exitCode || (usage ? 2 : 1)
  const error = e instanceof ZodError ? 'Invalid arguments or hardware report' : String(e.message || e)
  console.error(
    process.argv.includes('--json') || process.argv.includes('json')
      ? JSON.stringify({ error, code: process.exitCode })
      : error,
  )
})
