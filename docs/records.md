# Benchmark directory

[Open the directory](https://dissidentai.github.io/SiliconFit/#leaderboard). Choose a source, search for a CPU, GPU or model, narrow the filters and expand a row to inspect the configuration. The JSON button exports every matching row from that source, including rows outside the visible page. Search, filtering and export work offline. Opening an attribution or documentation link connects to the linked site.

## Sources and interpretation

| Collection | Scope | Measurement |
| --- | --- | --- |
| SiliconFit tests | Public QA on a shared Linux VM and hosted CI machines | Median generation rate and unscaled median absolute deviation (MAD) in tok/s |
| External study | A separate published benchmark on four CPU and GPU targets | llama-bench mean generation rate and reported standard deviation when available. Ollama rate as published |
| [CUDA depths](../research/gpu/README.md) | Local LLM Advisor, 235 profiles | Means and standard deviations over three runs. The interactive estimate uses two observed endpoints for that profile alone. |
| [Phones](mobile-results.md) | 45 device labels across six protocols | Reported or computed decode rate, retaining workload, reporting window and backend request where available |
| Community | [Voluntary Open Data](../data/README.md) after review | Median and MAD within the exact [protocol and workload group](dataset.md) |

A row describes one series. A machine can account for many series. Results from separate protocols, engines, model revisions and cache depths may differ substantially. Only the community view applies a ranking and only within its matching groups. Neither study supplies calibration or automatic ranking input. Each source retains its own terms.

The latest web directory flags SiliconFit rows whose unscaled MAD exceeds 15% of the measured median. This descriptive warning uses the published rounded rates. A lower ratio alone does not establish stability. The complete calibration screen also checks individual measurements and protocol identity. Do not apply this rule to standard deviations or to variability across devices.

The second release candidate contains **20 series and 90 timed generations** in its frozen snapshot. Seven [Ollama series](../research/cpu-runs.json) and three [cache-depth tests](../research/depth/README.md) cover SmolLM2 and Stories15M. The Stories260K fixture contributed an [alpha smoke test](../research/llama-smoke.json), four completed [native matrix runs](../research/native-matrix.json) and the five public [beta package probes](https://github.com/DissidentAI/SiliconFit/releases/tag/v0.2.0-beta.1). The missing initial Intel Mac run contributes no result. The fixture exercises the measurement path, with no claim of general model throughput. OS and architecture are available for the historical hosted jobs. CPU and total memory are absent there. See the [beta evidence](beta-validation.md) for the source machine and the [protocol](benchmark.md) for the two workloads.

The external data is adapted from Khadim Hussain, [llama-bench results on consumer GPUs and laptops (2026)](https://huggingface.co/datasets/khadim-hussain/llama-bench-consumer-gpus/tree/2d8973a712df9f9f06fdddeb2041dde94e581c8a), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This snapshot includes all **219 measured rows** at that revision, covering 16 model names and 17 quantization labels. It omits free-text notes, filenames and raw device strings. Device, OS and nominal memory labels follow the source card. Integrated graphics share system RAM. The study covers one unit per target. Offloaded settings depend on the CPU and memory. No independent reproduction or model hash verification is implied. Keep the credit, license, revision link and adaptation notice with redistributed rows.

## Public research updates

The rolling [Pages database](database.md) includes **52 SiliconFit series and 250 timed generations**. It adds the [hosted Metal test](../research/gpu/README.md#hosted-metal-smoke-test), the ten published [release candidate probes](rc-validation.md) and all 21 series (105 timed generations) from [two hosted prediction checks](../research/transfer/README.md) in addition to the earlier studies. Use the series keys `single` and `paired` in the search box. The first nine series have no retained prompt rate. Their UTC day comes from the corresponding public workflow log. The twelve follow-up series include prompt rates. All are measured on the Stories260K fixture on Linux x64, Linux arm64 and Windows x64. Each study has its own runners. The test code did not record a CPU family. No family was inferred from a different job. Forecasts, including unsuccessful ones, live in separate research files. The measurement table retains observed medians only.

The latest archive export uses JSON schema 3 and adds the independent `metal` series with protocol `sf-metal-smoke-v1`. Filter [SiliconFit tests](https://dissidentai.github.io/SiliconFit/#leaderboard/siliconfit) by backend Metal to inspect the configuration. Schema 2 introduced the two CPU study series keys and allows a null `promptTps` for `single` only. The voluntary contribution schema is unchanged. SQLite still uses the same table layout as in the release candidate. Check the embedded details for the series. Each release is frozen at build time. Use Pages for the latest verified directory.

## Fields

[The study snapshot](../src/data/records.json) and [runtime validator](../src/data/records.ts) use a separate schema from the [community export](../schemas/benchmark-v1.schema.json). Fields absent from the source or inapplicable to the workload are null or omitted. A dash in the UI has that meaning.

| Fields | Meaning |
| --- | --- |
| `series`, `tag`, `date` | Study group, package release tag where applicable, measurement day. Append the tag to `sources.package` for a package URL. |
| `protocol`, `engine`, `version`, `backend` | SiliconFit protocol or local study label (`kh-llama-bench`, `kh-ollama`), runtime, build, execution backend. |
| `model`, `quant`, `revision` | Model name, quantization label, SHA-256 of public benchmark GGUF or Ollama manifest where available. Historical guessed Stories260K quantization is left unknown. |
| `os`, `arch`, `cpu`, `logicalCPUs`, `gpu` | Platform, architecture, CPU family or normalized label, visible logical CPU count, and graphics label. QEMU describes a virtual CPU. |
| `ram`, `vram`, `unit` | Visible RAM and dedicated graphics capacity. QA uses rounded GiB. External rows retain nominal GB. |
| `context`, `depth`, `cache`, `flash` | Requested token capacity and starting cache depth in tokens, cache precision and flash attention setting. Zero depth is distinct from unknown. |
| `threads`, `batch`, `gpuLayers`, `cpuExperts`, `split` | Inference threads, batch size, requested GPU layers, layers with experts on CPU, reported Ollama placement. A request for 99 layers is a runtime setting. |
| `prompt`, `generated`, `repeats` | Input and output token counts and timed repetitions. The SiliconFit Ollama input is uncached tokens. llama-bench uses separate prompt and generation tests. |
| `promptTps`, `tps`, `spread` | Prompt and generation rates, and dispersion in tok/s as defined per source above. A single repetition leaves dispersion unknown. |

## Privacy and reuse

The directory reads only checked-in public sources. It never enumerates user history, sends telemetry or joins a session to a public result. No account handles, IP addresses, computer names, serial numbers, unique device identifiers, private prompts, file paths or secrets are fields of the measurement schema. Dataset author credits belong to the license metadata. Dates and rare configurations can still be recognizable. The [optional contribution process](dataset.md) explains the public GitHub account trail and review step. Do not upload private reports or submit study rows as community contributions.

For package probes since the first release candidate, [the script](../scripts/probe.py) adds a small hardware object only on the project's main-branch GitHub-hosted release jobs. It checks the [runner environment](https://docs.github.com/en/actions/reference/workflows-and-actions/variables) and emits a fixed CPU family label, visible logical CPU count and rounded visible RAM in GiB. Unknown values stay null. No volatile free-memory readings enter the record. Local and self-hosted probes omit this object.

## Rebuild and review

Run from the repository root. The online check fetches small metadata and probe files, validates published SHA-256 pins, reproduces QA medians and MAD, and compares the result to the snapshot. No model download or workload is involved.

```sh
python3 scripts/records.py --check
python3 -B research/transfer/score.py
python3 -B research/transfer/pair_score.py
python3 -B -m unittest discover -s tests -p 'test_probe.py'
node --import tsx --test tests/records.test.ts
```

Use `--offline DIRECTORY` for a local copy containing `measurements.csv` and a subdirectory per release tag with its five public `probe-*.json` files. Omitting `--check` writes the reviewed snapshot.

To extend coverage, verify a released set of five probe files against the release checksums and GitHub asset digests. Inspect each technical field, confirm the benchmark protocol and ensure the source build and configuration match the release jobs. Add a release tag and its filename-to-SHA-256 mapping to `RELEASES` in [records.py](../scripts/records.py). Preserve earlier pins. Regenerate, review the diff, update counts and rerun unit, browser and database checks. A changed protocol or metric requires separate semantics before inclusion. There is no automatic ingestion.

## Accelerator groups

The web directory and SQLite v2 add a separate summary of [localai.computer's Local AI Hardware Dataset (2026)](https://huggingface.co/datasets/localai4/localai-hardware-dataset/tree/2c2c78305f0ca2b94c7a934c8ac1dbf4bc5827c3), adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original [measurement file](https://huggingface.co/datasets/localai4/localai-hardware-dataset/blob/2c2c78305f0ca2b94c7a934c8ac1dbf4bc5827c3/data/measured-benchmarks.json) contains per-report credits and links for the contributors to llama.cpp discussions [#10879](https://github.com/ggml-org/llama.cpp/discussions/10879), [#15013](https://github.com/ggml-org/llama.cpp/discussions/15013) and [#15021](https://github.com/ggml-org/llama.cpp/discussions/15021).

Run `python3 scripts/gpu-groups.py --check` to reproduce the aggregate from the digest-pinned revision. Of 908 source rows, retain only identified contributors to a common Llama 2 7B Q4_0 workload with 512 prompt tokens and 128 generated tokens on CUDA, ROCm or Vulkan. Keep each graphics label, backend, flash attention setting and discussion thread separate. Require at least two distinct contributor labels per group. The resulting 49 groups describe 19 device labels and 202 reports. These overlap the historical performance evaluation. They cannot be added to it as additional independent evidence.

Calculate one median per contributor within a group and then take the group median. Withhold MAD below three contributors, round to 0.1 tok/s and show date ranges by month. Neither contributor labels nor individual comment links enter the snapshot. A contributor can submit from multiple machines, or different contributors may share a machine. Builds, context, placement, CPU and memory are incompletely known. Show descriptive summaries in alphabetical order and exclude these data from rankings and calibration. Do not infer a complete host configuration by joining a GPU name to the reference database.
