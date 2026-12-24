/**
 * Isolated external evaluation. No dataset is ingested into the app.
 * Source and CC BY 4.0 attribution in research/engine-evaluation.md.
 */
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import type { Hardware } from '../src/contracts.ts'
import { makeCalibration, models, predict, type Range } from '../src/engine/index.ts'

const source =
  'https://huggingface.co/datasets/khadim-hussain/llama-bench-consumer-gpus/raw/2d8973a712df9f9f06fdddeb2041dde94e581c8a/data/measurements.csv'
const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(20000) })
if (!response.ok) throw Error('Dataset unavailable')
const text = await response.text()
assert.equal(
  createHash('sha256').update(text).digest('hex'),
  'ac2a8ce6f6409edf9a0e9ec29e371cf272f26fb0c91e4d69370c9b32e1f6d487',
)
// The pinned selection has no CSV escapes. Fail closed if that changes.
const [header, ...rows] = text.trim().split(/\r?\n/)
const keys = header.split(',')
for (const depth of [0, 4096]) {
  console.log('Initial depth', depth)
  const context = 2 * depth + 128
  const data = rows
    .filter(
      (r) =>
        /^Llama-3\..+,CUDA,.+,512,128,(?:0|4096),1,.+,99,0,/.test(r) &&
        r.includes(',512,128,' + depth + ',1,'),
    )
    .map((row) => {
      assert(!row.includes('"'))
      const fields = row.split(',')
      assert.equal(fields.length, keys.length)
      const r = Object.fromEntries(keys.map((k, i) => [k, fields[i]]))
      assert(r.engine === 'llama.cpp' && r.quant === 'Q4_K_M' && r.repeats === '3')
      const model = models.find(
        (m) => m.source === 'https://huggingface.co/' + r.hf_id && m.quant === r.quant,
      )
      assert(model)
      const bw = ({ 'RTX 4050 Laptop': 192, 'RTX 5090': 1792 } as Record<string, number>)[r.hardware]
      assert(bw)
      const hardware: Hardware = {
        os: r.hardware === 'RTX 5090' ? 'Linux' : 'Windows',
        arch: 'x64',
        cpu: r.cpu,
        cores: null,
        // Fixed nonbinding RAM scenario, never reported as the host's physical inventory.
        ramGB: 32,
        freeRamGB: null,
        diskGB: null,
        backend: 'CUDA',
        bandwidthGBs: null,
        watts: null,
        gpus: [
          {
            name: r.hardware,
            vramGB: Number(r.vram_gb),
            freeGB: null,
            memory: 'dedicated',
            bandwidthGBs: bw,
          },
        ],
      }
      // 128 generated tokens => average occupied KV depth ~initial depth + 64.
      const prediction = predict(model, hardware, context)

      return { model, hardware, bw, actual: Number(r.tg_tps), speed: prediction.speed }
    })
  assert.equal(data.length, 4)
  const mid = (s: Range) => (s[0] + s[1]) / 2
  const folds = data.flatMap(({ hardware, model, bw, actual, speed }) => {
    if (!speed) {
      console.log('No full offload prediction', hardware.gpus[0].name, model.id)
      return []
    }
    const local = data.find((v) => v.bw === bw && v.model.id !== model.id)!
    const remote = data.find((v) => v.bw !== bw && v.model.id === model.id)!
    const record = makeCalibration(local.model, local.hardware, context, local.actual)
    const calibrated = record ? predict(model, hardware, context, [record]) : null
    const ape = (pred: number) => (Math.abs(pred - actual) / actual) * 100
    return {
      gpu: hardware.gpus[0].name,
      model: model.id,
      ideal: ape(bw / model.sizeGB),
      crossDevice: ape((remote.actual * bw) / remote.bw),
      theoretical: ape(mid(speed)),
      corrected:
        calibrated?.speed && calibrated.basis === 'calibrated' ? ape(mid(calibrated.speed)) : null,
      insideTheory: speed[0] <= actual && actual <= speed[1],
      insideCorrected:
        calibrated?.speed && calibrated.basis === 'calibrated'
          ? calibrated.speed[0] <= actual && actual <= calibrated.speed[1]
          : null,
    }
  })
  console.table(folds)
  for (const key of ['ideal', 'crossDevice', 'theoretical', 'corrected'] as const) {
    const usable = folds.flatMap((row) => row[key] ?? [])
    console.log(
      key,
      (usable.reduce((s, v) => s + v, 0) / usable.length).toFixed(1) + '% MAPE',
      usable.length + ' of ' + data.length,
    )
  }
}
