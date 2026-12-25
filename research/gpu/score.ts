import { profiles, holdout, type Curve } from '../../src/data/depth.ts'
import { writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const large = profiles.filter((r) => r.paramsB >= 20)
const round = (n: number) => n.toFixed(2)
const mean = (x: number[]) => (x.length ? round(x.reduce((a, b) => a + b, 0) / x.length) : '—')
const sections: [string, Curve[]][] = [
  ['≥20B', large],
  ['<20B', profiles.filter((r) => r.paramsB < 20)],
  ['≥20B · 2 GPUs', large.filter((r) => r.count === 2)],
  ['≥20B · CPU experts', large.filter((r) => r.cpuExperts > 0)],
  ['≥20B · 1 GPU, no CPU experts', large.filter((r) => r.count === 1 && !r.cpuExperts)],
  ...[...new Set(profiles.map((r) => r.model))]
    .sort()
    .map((m): [string, Curve[]] => [m, profiles.filter((r) => r.model === m)]),
]
const rows = [
  '# Errors on previously published CUDA measurements',
  '',
  'Data: [Local LLM Advisor](https://localllmadvisor.com) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Selected and grouped source data](https://huggingface.co/datasets/LocalLLMAdvisor/local-llm-advisor-benchmarks/tree/5344bd2819acb1fccb43814895a54f14c4e61955) · [Protocol](protocol.md)',
  '',
  'Figures are absolute percentage errors. Mean, median and maximum refer to the two-anchor latency line. Nearest and linear-rate baselines show mean error. The rate line can become nonpositive when extrapolated. The last columns compare means on the cases where all methods have positive estimates. Groups overlap.',
  '',
]
for (const stress of [false, true]) {
  rows.push(
    stress ? '## Stress test at 16,384' : '## Interpolation at 4,096',
    '',
    '| Profile | Cases | Mean | Median | Maximum | Nearest | Common cases | Common latency | Common nearest | Common linear rate |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  )
  for (const [label, group] of sections) {
    const scores = group.map((r) => holdout(r, stress)).filter((x) => x !== null)
    const rates = scores.map((s) => s.error).sort((a, b) => a - b)
    const shared = scores.filter((s) => s.linearError !== null)
    const n = rates.length
    assert(n > 0)
    const median = (rates[(n - 1) >> 1] + rates[n >> 1]) / 2
    rows.push(
      '| ' +
        [
          label,
          n,
          mean(rates),
          round(median),
          round(rates[n - 1]),
          mean(scores.map((s) => s.nearestError)),
          shared.length,
          mean(shared.map((s) => s.error)),
          mean(shared.map((s) => s.nearestError)),
          mean(shared.map((s) => s.linearError!)),
        ].join(' | ') +
        ' |',
    )
  }
  rows.push('')
}
const output = rows.join('\n')
if (process.argv.includes('--check'))
  assert.equal(output, readFileSync('research/gpu/errors.md', 'utf8'))
else writeFileSync('research/gpu/errors.md', output)
