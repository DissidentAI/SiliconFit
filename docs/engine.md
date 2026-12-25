# SiliconFit Engine

This portable TypeScript module runs without a server, model download or provider key. Native scan and benchmark adapters provide optional inputs. The browser, CLI and Desktop import [one implementation](../src/engine/index.ts).

```ts
import { models, predict, recommend, makeCalibration } from './src/engine/index.ts'
import { example } from './src/profile.ts'

const choices = recommend(example, 'coding', 4096)
const variant = models.find(m => m.id === 'qwen3:8b')!
const placement = predict(variant, example, 4096)
// 512 tokens already present and 128 generated, with a 4096-token reservation
const decode = predict(variant, example, 4096, [], 512 + 64)
```

At trust boundaries validate hardware through the [profile schema](../src/profile.ts). Pass a reviewed catalogue entry. The API returns an explicit null when a quantity cannot be inferred. Scalar outputs retain arithmetic precision for further calculations. Round display values to about two significant figures. All projected performance ranges describe scenarios. None has a statistical coverage guarantee.

## Provenance and refresh

The [reviewed mapping](../scripts/catalog-seeds.ts) pairs exact local [Ollama tags](https://ollama.com/library) with publisher repositories on the [Hugging Face Hub](https://huggingface.co/docs/hub/en/api). The reviewed catalogue covers text-generation models and their quantized variants. It targets GGUF text inference, including text from vision-capable models. Image prefill, projector activations, embeddings, transcription, diffusion, AWQ, GPTQ and hybrid recurrent cache layouts need separate adapters.

- `digest` is the SHA-256 of the raw Ollama manifest. `weightsDigest` identifies the main model layer. `sizeGB` sums all layer and config bytes in decimal GB, before any cache reuse. `weightBytes` includes the projector if supplied. File type comes from the verified config blob. A listing does not prove a file has been downloaded.
- `revision` identifies the upstream card. `configRevision` identifies the exact configuration in `configSource`. The latter can be a public Unsloth geometry reference for gated cards. The catalogue records both repositories. Their commits do not attest to the conversion chain. `created` and `updated` refer to Hub repository dates. `publisher` is the Hub organization.
- Total parameters come from Hub Safetensors metadata, rounded to four significant digits. Active expert counts for [Qwen3 30B A3B](https://huggingface.co/Qwen/Qwen3-30B-A3B-Instruct-2507) and [GPT-OSS](https://huggingface.co/openai/gpt-oss-20b) follow their publishers. Head dimensions, KV head counts, layer counts and architectural context caps come from the pinned text configs. Model labels need not equal the exact parameter total.
- `quality` contains selected publisher results from the linked cards, with their own protocol and metric. They describe upstream models. They do not rate these particular quantizations. Example sources include [Phi-4 Mini](https://huggingface.co/microsoft/Phi-4-mini-instruct) and [DeepSeek R1 Distill](https://huggingface.co/deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B). No cross-protocol averages or score comparisons are made. Goals are editorial tags. Tool support is nullable and depends on the runtime template. A projector layer signals vision support. An empty language list means missing metadata.
- License identifiers refer to publisher terms. Review those terms, any underlying model terms and runtime restrictions before installing, redistributing or using a model commercially. Open weights alone establish no software licensing status.

Run `npx tsx scripts/catalog.ts` to fetch metadata. The script reads no weights and imports no remote code. It caps payloads, pins configuration requests to repository commits, verifies config hashes and sizes, validates exact JSON structure and rejects missing tags or material changes to geometry, license, size, quantization or modality. The full candidate is written to a temporary sibling before atomic replacement. Inspect the diff, including all changed digests and upstream license terms. To add a family, review its architecture and sources, extend the mapping and schema, then run the engine tests. For an intentional migration, adjust the relevant guard for that reviewed change in a separate PR.

## Memory accounting

All RAM, VRAM and disk fields in the hardware contract use GiB. Bandwidth uses decimal GB/s. Context includes input and generated tokens for one sequence.

1. Weight storage uses the actual model and projector bytes, including inactive experts. A full F16 KV cache needs `2 × 2 × layers × KV heads × head dimension × context` bytes. The factors are K/V and bytes per element. For Llama 3.1 8B at 4096 tokens this is 0.5 GiB. Sliding-window implementations may use less. Nonstandard caches and concurrent requests can materially change the result.
2. Working space starts at 0.38 GiB plus 2.5% of weights on CPU. Each accelerator adds 0.48 GiB plus 3%. These are planning allowances. They do not model every loader, mmap peak or batch workspace.
3. Reserve 12% of RAM, clamped to 1–4 GiB. Reserve 8% of dedicated VRAM with a minimum of 0.4 GiB. If free memory is known, the smaller of the reserved budget and 92% of free memory wins. An occupied machine may recover capacity after another task exits.
4. Each discrete device receives only whole estimated layers, including its share of KV. Remaining layers stay on CPU. Layer sizes are approximated by the mean. Known different GPU vendors are separated for CUDA and ROCm. Multiple cards are experimental. Apple unified memory has one system budget. Shared iGPU memory contributes no extra capacity. CPU mode ignores GPU inventory.
5. Binary search yields the largest architectural context that fits with possible CPU offload. A reported maximum is a memory boundary, not an interactive speed target. Storage is checked separately for new downloads. A shortfall demotes the entry without preventing use of an already installed artifact.

## Throughput and energy

Read traffic per generated token approximates model bytes scaled by active / total parameters plus the occupied KV cache. The optional fifth argument of `predict`, `recommend` and `makeCalibration` sets mean occupied KV tokens during generation. Use an integer between zero and the reserved context inclusive. The default is half capacity rounded down. A generation test at initial depth D producing N tokens can use D + N/2 rounded to an integer. Each prediction returns the assumed `occupiedTokens`. The reservation still determines memory, offload and feasibility. An empty cache cannot rescue an oversized reservation.

For isolated research on a model outside the catalogue, `estimate` accepts a reviewed `ModelGeometry` and returns the same predictions without display metadata. Validate all fields before calling this low-level API. This avoids inventing an Ollama identity for a reference GGUF.

For CPU and GPU separately, estimate the slower of memory transfer and `2 × active parameters` operations, weighted by assigned layer fraction. Add these times and invert. Optimistic and conservative efficiency choices are planning assumptions.

| Quantity | Lower efficiency | Higher efficiency |
| --- | ---: | ---: |
| CPU memory | 20% | 58% |
| GPU memory | 32% | 100% |
| Compute, when supplied | 12% | 55% |

The GPU high endpoint was widened after a small [external pilot](../research/engine-evaluation.md). Cache reuse, kernel choice, thermal throttling, context occupancy and interconnect traffic can move actual rates outside these ranges. Missing bandwidth suppresses theory. Missing compute throughput leaves a bandwidth-only decoding estimate and suppresses prefill. Prompt throughput amortizes reads over a separate 256-token scenario at half capacity. Warm first-token time approximates 256 prompt tokens plus one decode step. It excludes model load, queuing and network overhead.

Supply system watts under load to obtain a generation-only estimate. Joules per token equal watts divided by tokens per second. Divide joules by 3.6 million for kWh, then multiply by the local tariff. Idle time, prompt processing, cooling and hardware depreciation are outside this calculator. GPU sensor readings remain device measurements. No live power value or cloud tariff is inferred.

## Ranking and calibration

Feasibility comes first. A failed context or memory check is incompatible. Unverified backends, incomplete capacity, shared graphics and multi-GPU splits are experimental. Partial offload, pressure above 90% of the usable budget or an upper estimate below 8 tokens/s indicate limited use. Excellent requires at least 15 tokens/s at the low endpoint and at most 75% of budget. Other feasible entries are good on current evidence, including memory-only decisions when speed is unknown.

The preference score combines a logarithmic size proxy using the geometric mean of active and total parameters, a compression penalty, editorial task fit and usable context for long-form work. Balanced ordering also rewards generation speed up to a plateau and penalizes memory. Quality, speed and energy modes reorder feasible choices using the selected proxy when available. With no power input, energy falls back to practical ranking and flags the missing evidence. Pareto membership asks if another eligible entry is at least as good across preference, speed, memory and available energy with a strict gain on one axis. Unknown speed prevents this designation. Quality here is an ordinal heuristic, with no measured accuracy interpretation.

Local calibration is experimental. Desktop and CLI screen Ollama history for catalogue identity, measured occupancy, runtime, tuning parameters, sample count, stability and verified CPU placement. A retrospective comparison may use only earlier eligible runs. The Ollama adapter can confirm CPU residency. GPU residency alone cannot distinguish the active accelerator API, so those runs remain uncalibrated. The standalone engine also accepts externally verified single-device records, as in the isolated research script.

`makeCalibration` maps a finite measured median to an effective traffic rate. It rejects unsupported or split configurations. Hardware matching includes OS, processor, core and thread counts, RAM, accelerator descriptors, driver, backend and placement. The model must share its architecture, quantization, windowing flag and dense or sparse layout. Context must be within a factor of two and traffic within a factor of four. Calibration rejects changes in the KV share of estimated reads above 20 percentage points.

Exact digest measurements take priority. For transfer between different models, each digest contributes one median. When an analytical estimate is available, at least two distinct source digests must bracket the target traffic and the transferred midpoint must fall inside the theoretical range. A single comparable proxy can still supply a wide experimental estimate if bandwidth is unavailable. Inconsistent rates within a source or between sources disable calibration at relative median absolute deviation (MAD) above 25%. The interval half-width is the larger of two MADs and 45% of the center, reduced to a 30% floor only with three or more exact digest records. These thresholds are conservative heuristics. They provide no statistical guarantee and cannot eliminate differences in templates, scheduling, engine versions and kernels.

A measured benchmark stays in local history. A calibrated prediction is always labeled separately. The [pilot](../research/engine-evaluation.md) found cases where calibration worsened error. No learned global model ships with this release.

## Depth sensitivity

In a [three-machine stress test](../research/transfer/README.md), a 1.19 MB fixture produced substantial prediction errors at deeper cache positions with only one prior measurement. The diagnostic follow-up used two measurements of latency per token for the same weights. That isolated method reduced error on six more held-out depths. The released engine keeps its original coefficients. The tiny fixture is outside the installed catalogue and CPU measurements from llama-bench do not enter automatic calibration.

## Verification

```sh
npx tsx --test tests/engine.test.ts
npx tsx research/engine-evaluate.ts
```

The first command uses fixtures and mock failures offline. The second verifies three small public files and computes diagnostic errors on two external studies. Pass a directory containing the three pinned files for offline replay. Neither launches inference.

## Local measurement filters

Automatic calibration requires the exact catalogue tag, manifest and quantization, verified CPU and effective context on every repetition, matching connected Ollama version and matching thread, batch and layer overrides. A retained run must have complete cache accounting, three or more repetitions with at least 32 generated tokens each, a recomputed median and MAD matching the log, MAD at most 15% of the median and every rate within 35% of that median. The last two limits are engineering safeguards. They do not establish statistical confidence. Unknown or unstable results stay visible in history. Older records lacking these counters do not silently acquire eligibility.

Mean occupied KV is estimated per sample as total prompt tokens including cache hits plus half of generated tokens. Use the rounded median of those estimates. The retrospective check excludes all records with equal or later timestamps and uses the current engine on earlier eligible data. See [history](cli.md) for interpretation.

## Mobile scenarios

The app limit is an explicit GiB ceiling, combined with the available system budget by taking the smaller value. On a phone, embedded graphics do not add a second memory budget, even if an imported profile contains a desktop card. The projected footprint includes weights, runtime overhead and the entire reserved KV allocation. No mobile rate, energy, calibration or backend support is inferred. Within the experimental tier, mobile ordering prefers lower memory pressure unless the user selects maximum quality. Actual iOS and Android memory limits vary by application and system conditions.
