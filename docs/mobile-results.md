# Mobile inference measurements

The [snapshot](../src/data/mobile-results.json) contains **290 published measurements** across 45 phone labels. There are 281 Android rows and nine iOS rows. A label may cover several sessions or a specific chip variant. These are third-party measurements. SiliconFit has not repeated them on physical phones.

Use these records to look up a measured workload. A higher rate on a shorter workload cannot establish a faster phone. Compare only matching protocols, models, quantizations, builds, context depths and execution settings. A configuration request alone does not prove every operator ran on the requested device. CPU fallback, temperature, operating system, other activity and manufacturing variation can all affect throughput. This snapshot is separate from voluntary SiliconFit Open Data.

## Sources and changes

The four sources below release these measurements under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the source links, author credit, license and changes when redistributing the results. The importer normalizes labels, selects technical counters and excludes raw prompts, outputs, app logs, device fingerprints, account names and run identifiers. The attributions apply to the source datasets.

| Protocol | Rows | Source and interpretation |
| --- | ---: | --- |
| `fleet-10min` | 43 | edgemodels, [Same Model, Different Phone](https://huggingface.co/datasets/edgemodels/same-model-different-phone/tree/8807a6383204e94002e3b1719996c63a8816b909/dataset/devices) (2026). On 28 original and 15 prospective Android targets in Firebase Test Lab, Qwen3-1.7B Q4_K_M sustained CPU decoding is measured over the last five minutes of the ten-minute test. Prefill is the first long-prompt measurement. |
| `config-randomized` | 146 | edgemodels, [configuration study](https://huggingface.co/datasets/edgemodels/same-model-different-phone/blob/8807a6383204e94002e3b1719996c63a8816b909/dataset/config_study/e2_summary.csv). Four-minute settings in randomized order, with 60 seconds to cool between configurations. Each row is one session and setting. Overall decode rate uses the measured token count and elapsed decode time. |
| `config-fixed` | 85 | edgemodels, [earlier fixed-order trials](https://huggingface.co/datasets/edgemodels/same-model-different-phone/blob/8807a6383204e94002e3b1719996c63a8816b909/dataset/config_round2/summary.csv). Used successful round-two rows only, excluding the copied first round. Same overall decode metric, different order and protocol. |
| `pipelinedbench-warm` | 9 | Daisuke Majima, [DeviceMark](https://huggingface.co/datasets/devicemark/results/tree/dc6f3d88b7f2e1c3288c2721027224d6f2b24975) (2026). Joined the [published JSONL tables](https://github.com/devicemark/devicemark.github.io/tree/72d38267697df038c6c13d605026b449cfb7ce82/data/leaderboard) by artifact, retaining measured iPhone 17 Pro rates for eight Core AI models and one LiteRT-LM model. The [warm protocol](https://devicemark.github.io/methodology.html) specifies 128 prompt and 256 generation tokens with two trials. No estimated system-model speed, cloud API, Mac speed or transferred quality scores are included. |
| `llm-quant-v1` | 5 | TinyEdge, [Edge inference benchmarks](https://huggingface.co/datasets/TinyEdge/edge-inference-benchmarks/blob/2d1078b0e69ff8404f38ec75eda841a566b42702/llm-benchmarks.csv) (2026). Measured prefill and decoding of five Qwen2.5-0.5B Instruct quantizations on an OPPO A74 with four CPU threads. Image-classification rows are outside this dataset. |
| `a05s-pp128-tg64` | 2 | Team Neykosa, [Phone llama.cpp bench](https://huggingface.co/datasets/neykosa/phone-llamacpp-bench/tree/ad319afa33ad701e17d2a48156102fe2b3ea4bb8) (2026). Joined pp128 and tg64 at the same depth on a Galaxy A05s, Qwen3-0.6B v18 Q6_K, F16 cache, flash attention and repacking disabled. Rates are means of three repetitions. Spread is the published decode standard deviation. |

The [edgemodels study notes](https://huggingface.co/datasets/edgemodels/same-model-different-phone/blob/8807a6383204e94002e3b1719996c63a8816b909/dataset/README.md) describe selection effects and anomalies. The importer retains the slow Galaxy A16 5G, Pixel 10 Pro and TECNO Pop 7 sustained results. The failed short probe on the Pop 7 is outside the sustained series. Both configuration protocols require status `ok`. This excludes crashes, incomplete and flagged runs, which can bias results toward successful configurations. Four additional TECNO Spark 10C GPU attempts are omitted because the authors question GPU execution. The remaining Android rows include 48 Vulkan requests, 30 OpenCL requests and 203 CPU results.

## Schema 1

Each row references one object in `sources`. A null value marks an unknown or inapplicable field. Rows have no persistent device key.

- `device`, `os`, `cpu`, `gpu` identify the product label, OS family, reported SoC and GPU model. None of these extracts records a verified GPU model. Proprietary runtime names do not establish processor placement.
- `ram` and `unit` preserve reported system memory. The edgemodels collectors divide memory in KiB by 1,048,576 and round to tenths of a GiB. Neykosa gives nominal GB. Memory from one session is never assigned to another.
- `engine`, `version`, `model`, `quant`, `backend`, `threads`, `gpuLayers` describe the selected setting. A 99-layer request is a runtime flag. It does not reveal how many layers actually ran on a GPU.
- `prompt` and `generated` count workload tokens. The configuration protocols report the 64-token prefill separately from time-bounded decode. `depth` is the initial occupied cache length in tokens.
- `tps`, `promptTps` and `spread` are generation throughput, prompt throughput and decode dispersion, in tokens/second. `statistic` distinguishes sustained, overall, mean and other published rates. `trial` is an ordinal within a study, distinct from the number of repetitions underlying a rate (`repeats`).
- `date` is the UTC day where a source supplied a run timestamp. Publication dates and file names do not determine measurement dates.

## Reproduction

From the repository root, run `python3 scripts/mobile-results.py --check`. The standard-library importer reads eight small, pinned CSV and JSONL tables, checks SHA-256, validates source-specific inclusion rules and compares the regenerated data with the checked-in snapshot. Omit `--check` to write the file after reviewing a source change. Run `node --import tsx --test tests/mobile-results.test.ts` to check it offline. No model files or device access are needed.

## Same-session comparison

For randomized Qwen3-1.7B tests, expanding a Vulkan or OpenCL row shows the matching CPU rate when unambiguous. This comparison matches the device label, SoC, build, model, quantization, thread count, prompt length, session and date. It uses a different layer placement request. The ratio divides the requested-backend result by the CPU result. Filtering the view does not alter the matched reference. JSON exports still include only the rows selected by the filters.

The [prespecified analysis](../research/gpu/transfer-protocol.md) required unique settings and retained only nine pairs. Repeated sessions made most settings ambiguous. In a [follow-up analysis](../research/gpu/transfer.md#post-hoc-sensitivity-analysis-by-session) with explicit session and date matching, only 19 of 54 requests beat their CPU reference. Individual devices differ markedly. These pairs overlap with the first nine and repeated observations are dependent. The source does not prove actual GPU residency. No mobile acceleration recommendation is inferred.
