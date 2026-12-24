---
license: cc0-1.0
language:
  - en
tags:
  - benchmark
  - inference
  - ollama
  - hardware
configs:
  - config_name: default
    data_files:
      - split: test
        path: benchmarks.jsonl
---

# SiliconFit Open Data

This card accompanies the **version 1** export of voluntary local inference measurements. Each record describes one complete run on one configuration. Multiple runs may come from the same computer. Use the row count in the actual file to determine coverage. An empty file means that no reviewed results are available. There is no synthetic seed data.

The [SiliconFit project](https://github.com/DissidentAI/SiliconFit) maintains a reviewed JSON array in Git. Its offline export contains this card, a UTF-8 newline-delimited file called `benchmarks.jsonl` and the structural schema `benchmark-v1.schema.json`. The single `test` split is an organizational convention. It provides no assurance of independent or hidden test data.

## Scope and uses

Use these observations to study inference throughput, investigate bottlenecks and evaluate predictive models. The data cannot establish model quality, whole-system energy use or guaranteed performance on a prospective purchase. Workloads use a fixed English prompt about computer memory. No prompt contents, outputs, fine-tuning data, model weights or user conversations are distributed.

## Collection and protocol

SiliconFit Desktop or CLI runs the local Ollama chat API after an explicit request. The [protocol implementation](https://github.com/DissidentAI/SiliconFit/blob/main/src/native/bench.ts) defines the prompt, varying its initial letter across repetitions to limit prefix reuse. Protocol `sf-ollama-v1` uses temperature 0, seed 42 and an excluded warm-up capped at 8 generated tokens.

| Mode | Maximum output per repetition | Timed repetitions |
| --- | ---: | ---: |
| quick | 32 | 1 |
| standard | 128 | 3 |
| deep | 256 | 5 |
| custom | 1–512 | 1–10 |

Each run must match a public Ollama tag, manifest digest and quantization verified against a reviewed catalogue. Local aliases, unrecognized revisions, third-party benchmark datasets and arbitrary GGUF files are excluded. No result is auto-submitted. The contributor reviews a minimized record, chooses whether to share it and grants CC0 terms. Maintainers review contributions before adding them to the canonical dataset. Automated checks can flag noise or inconsistency. They cannot prove that self-reported measurements are authentic.

## Field dictionary

All fields are required. A JSON null indicates that the value is unavailable or inapplicable. Each array is ordered by timed repetition and has length `repeats`. Memory fields use binary GiB, rounded to whole units. Reported precision of performance readings is capped at four significant digits. This rounding is a storage convention, independent of measurement uncertainty.

| Fields | Meaning |
| --- | --- |
| `schema`, `protocol`, `date` | Integer 1, protocol identifier and UTC day of the run. |
| `model`, `revision`, `quant` | Public registry tag, 64-character digest of its public Ollama manifest and quantization label. |
| `engine`, `version`, `backend` | Ollama and its three-part version. CPU means all observed placements reported zero video memory. Other placements are unknown. An installed driver alone cannot identify the active inference backend. |
| `os`, `arch`, `cpu`, `cores`, `ramGB` | OS family, architecture, normalized processor label, physical core count and reported RAM budget. Container limits may apply. |
| `gpu`, `gpuCount`, `driver` | Normalized adapter label, detected count and matching numeric driver version when available. Mixed means multiple labels. Unknown means the device could not be normalized. A null GPU means none was detected. |
| `memory`, `unified`, `vramGB` | GPU memory class, whether all detected adapters have unified memory, and total dedicated capacity only when known for every adapter. This sum says nothing about pooling or actual placement. Unified memory is counted once in RAM. |
| `context`, `mode`, `threads`, `batch`, `gpuLayers` | Requested context ceiling in tokens, run plan and optional inference settings. Null settings use engine defaults. Context is a capacity setting and does not measure filled cache depth. |
| `tokens`, `repeats`, `generated`, `promptTokens` | Output ceiling, timed repetitions, actual decoded counts and reported uncached prompt counts per repetition. A zero prompt count can indicate caching or missing counters. |
| `samples`, `tps`, `spread` | Server decode rates in tokens/s, their median and their unscaled median absolute deviation. One repetition yields zero dispersion by construction and cannot establish stability. |
| `promptTps`, `ttftMs`, `wallMs` | Median prompt processing rate in tokens/s, median client time to the first streamed text or thinking token in ms, and per-request client durations in ms. A median is omitted when a required sample is missing. |
| `gpuWatts`, `energyJ` | Mean sampled NVIDIA board power in watts per request, and median approximate board joules per generated token. Confirmed CPU-only runs and mixed or unrecognized adapters omit board power. |

For each timed request, decode rate is the engine evaluation count divided by evaluation time in seconds. Board power uses periodic readings across detected NVIDIA adapters when available. The approximate energy ratio for repetition i is `gpuWatts[i] × wallMs[i] / (1000 × generated[i])`. It includes request loading, prompt processing and unrelated board activity. It excludes CPU, display and the rest of the system. Missing or insufficient samples leave energy unknown. Differences in power polling and system load limit comparisons.

## Valid comparisons and uncertainty

Apply [groupKey](https://github.com/DissidentAI/SiliconFit/blob/main/src/data/validation.ts) before any ranking. Hold schema, protocol, public model revision and tag, quantization, engine version, requested settings, mode, repetition count, token ceiling, actual generated lengths and prompt counts constant. Differences in hardware and backend are what this comparison aims to explore. Treat unknown placement separately when estimating backend effects. Account for shared prefixes, early stopping, thermal throttling, scheduler variability and concurrent activity. Evaluate energy only among complete board observations.

Voluntary submissions overrepresent available hardware, enthusiasts and successful runs. Rare hardware, unsupported runtimes, missing sensors and moderation thresholds introduce coverage and selection bias. Repetitions within a run are correlated. There is no persistent device ID, so independent machines cannot be counted or separated with certainty. For predictive experiments, hold out whole hardware families and revisions, report residuals and coverage, and compare against simple baselines. No calibration accuracy is asserted here.

## Privacy and governance

Export is optional. Hardware strings pass through constrained product identifiers, unknown values are generalized, and timestamps are reduced to days. There are no public fields for IP address, hardware serials, user or host names, paths, private prompts, secrets or tracking identifiers. A distinctive hardware combination and date may still be recognizable. GitHub contribution history can reveal the submitting account separately. Consider this risk before sharing. A public copy may persist in forks or prior revisions after a correction.

Request corrections through the project's [issue tracker](https://github.com/DissidentAI/SiliconFit/issues) using a reference to the public row. Avoid posting sensitive details. Follow the project's [security policy](https://github.com/DissidentAI/SiliconFit/blob/main/SECURITY.md) for confidential disclosures.

## Reuse and citation

Contributors dedicate rights they hold in the measurement records under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). This applies to the benchmark records. Software and third-party models retain their respective licenses. Do not attempt to reidentify contributors. Cite SiliconFit Open Data, the source commit or release, retrieval date, filters and protocol version to support reproducibility. No warranty is offered.
