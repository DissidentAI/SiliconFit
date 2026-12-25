# CLI reference

Use the launcher binary, or replace `siliconfit` below with `node build/siliconfit.cjs`. A command with no arguments opens Desktop. Help and version are available via `--help` and `--version`. Use exact Ollama tags, including their size or quantization suffix.

| Invocation | Behavior |
| --- | --- |
| `siliconfit desktop --no-open` | Print a loopback URL, without launching the browser |
| `siliconfit scan` | Probe the current host. Add `--json` for the full report |
| `siliconfit report --format json` | Print a reusable private hardware report |
| `siliconfit models` | List local Ollama tags. `--catalog` reads the offline snapshot instead |
| `siliconfit recommend --use-case coding --context 4096` | Rank all variants including constrained alternatives |
| `siliconfit simulate --hardware profile.json` | Simulate an imported scan. Without a file, start from the illustrative 4070 preset |
| `siliconfit compare qwen3:8b qwen3:8b-q8_0` | Compare two or more tags under identical assumptions |
| `siliconfit install qwen3:0.6b` | Preview download and license. Add `--yes` only after review |
| `siliconfit benchmark --model qwen3:0.6b --mode quick` | Preview a local Ollama benchmark. Add `--yes` to run |
| `siliconfit benchmark --gguf ./model.gguf --threads 2` | Preview a local llama-bench workload. Add `--yes` to run |
| `siliconfit export-benchmark --index 0` | Print a validated public candidate for manual review. Index zero is newest. No upload |

The prediction commands accept `--hardware`, `--ram` and `--vram` in GiB, `--backend`, `--bandwidth` and `--gpu-bandwidth` in decimal GB/s, and `--watts` for the system. VRAM replacement defines a generic card and clears its prior bandwidth. Use `--backend CPU --vram 0` for CPU-only simulation. Context ranges from 512 to 131072. Use a hardware report to describe multiple GPUs. For full options and workload limits see [benchmark protocol](benchmark.md).

Goals are `general`, `coding`, `reasoning`, `science`, `agents`, `documents`, `rag`, `writing`, `translation`, `multimodal`, `speed`, `quality`, `energy` and `balanced`. Ranking uses practical proxies. The JSON results include hardware, scenario flag, goal, context and results. Each result contains a model, fit, speed range or null, basis, memory estimates, risk, reasons and Pareto membership. Script against keys, never table formatting.

```sh
siliconfit recommend --use-case coding --json | jq '.results[] | select(.fit == "excellent") | [.model.id,.speed,.basis]'
```

Exit status 0 means success, 2 means usage, validation or confirmation required, 1 indicates a runtime, model or file error, and 130 is interruption. With `--json`, data goes to stdout and errors to stderr as JSON. Private reports and local history can contain model names. Only the moderated export path is intended for public sharing.

## Checking predictions locally

`siliconfit simulate --context 8192 --occupied 512` reserves capacity for 8192 tokens and models decode with 512 tokens already in the cache on average. Omit `--occupied` for half the context. The option accepts an integer between zero and the context size. It applies to recommendation, comparison and simulation. Real benchmarks use their own protocol and observed counters.

`siliconfit history --threads 1 --json` reviews the last 100 local runs for this tuning. Match thread, batch and layer overrides in `history`, `recommend` and `compare` to those used in the benchmark. Omitting an option means runtime default. Personal hardware records remain local. The history check requests only the current Ollama version from loopback and abstains if the server is unavailable.

`status` explains whether calibration can use each run. `replay` is null without an earlier comparable calibration. Otherwise it contains the earlier range evaluated at this run's observed mean occupancy, the inclusion flag and the signed midpoint error as a percentage of observed speed. Positive errors indicate overprediction. This is a retrospective diagnostic, conditional on the measured workload. It does not establish cross-model accuracy.

For very short Ollama models the CLI can use a custom 128–511 token context with an explicit cap of at most 32 output tokens. The standard prediction interface and llama-bench require at least 512. These short diagnostics stay outside the community protocol.

## Offline directory

```sh
siliconfit hardware --kind gpu --search "RTX 4090" --json
siliconfit hardware --kind phone --search "Galaxy S25" --json
siliconfit library --registry Ollama --search "qwen3:8b-q8_0" --json
siliconfit library --registry "Hugging Face" --search whisper
siliconfit simulate --device "Google Pixel 9" --app-limit 3 --context 2048 --json
```

Use `cpu`, `gpu`, `phone`, `system` or `soc` for hardware search. Text shows the first 40 hits. JSON returns every match. Pass one exact device name or its unique source URL to the simulator for a phone, tablet, laptop or SoC. An ambiguous name exits with code 2. The URL is a local lookup key. No link is fetched. `--ram` overrides nominal GiB and `--app-limit` supplies an independent RAM ceiling in GiB. Mobile results are memory scenarios with unknown speed.

The [model directory](models.md) covers discovery. Only the smaller `models --catalog` selection has the geometry and cryptographic pins required for prediction and installation.
