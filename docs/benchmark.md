# Benchmark protocol v1

A benchmark uses a model already present on the local computer. It may occupy CPU, GPU, RAM and VRAM or raise temperatures. Review model size, thread count, context and device placement first. No benchmark should run at startup. The CLI requires `--yes` to begin. Cancel with Ctrl+C or the desktop stop control. Cancellation closes the local request or signals the child process. The inference runtime can take time to release resources. Interrupted runs are discarded.

## Reproduce a run

Install [Ollama](https://ollama.com/download), start its local service and list available models. Here the first two commands only inspect the machine and preview the operation.

```sh
siliconfit models
siliconfit benchmark --model qwen3:0.6b --mode standard --context 4096
siliconfit benchmark --model qwen3:0.6b --mode standard --context 4096 --threads 4 --yes --json
```

For a local unsharded GGUF, install [llama.cpp](https://github.com/ggml-org/llama.cpp) with `llama-bench` on PATH. A small CPU workload can be requested explicitly.

```sh
siliconfit benchmark --gguf ./model.gguf --mode custom --context 512 --threads 1 --batch 64 --gpu-layers 0 --tokens 16 --repeats 3 --yes --json
```

| Mode | Output cap per repetition | Measured repetitions |
| --- | ---: | ---: |
| quick | 32 | 1 |
| standard | 128 | 3 |
| deep | 256 | 5 |
| custom | 1–512, default 128 | 1–10, default 3 |

Only custom mode takes `--tokens` and `--repeats` into account. All modes accept `--context` from 512 to 131072, `--threads` from 1 to 256, `--batch` from 1 to 2048 and `--gpu-layers` from 0 to 999. An omitted parameter uses the engine default. The context default is 4096. Tiny local Ollama models can also use a custom CLI benchmark with a context of 128–511 and an explicit output cap of at most 32 tokens. This short workload stays outside Open Data v1. The llama.cpp adapter always requires a context of at least 512. Each benchmark has a one-hour deadline, including input hashing for GGUF. Each Ollama chat request also has a 30-minute deadline. These limits do not prevent out-of-memory failures.

## Ollama · sf-ollama-v1

SiliconFit connects to IPv4 loopback port 11434. It checks [local tags](https://docs.ollama.com/api/tags) and [model information](https://docs.ollama.com/api/show) before each request. It rejects cloud tags, reported remote aliases, missing local metadata and HTTP redirects. This assumes a trustworthy Ollama service. For additional isolation, disable cloud features in Ollama or disconnect the network after model installation.

The benchmark records the model tag, manifest SHA-256 digest, reported quantization, service version, date, hardware and requested options. Each repetition uses one independent [streaming chat request](https://docs.ollama.com/api/chat) with temperature 0, seed 42, a five-minute keep-alive and one user message. Template and thinking defaults belong to the engine and model. There is one excluded warm-up capped at eight generated tokens. The first character changes from A for warm-up to B for the first repetition, C for the second and so on.

> A. Explain in detail how a computer stores and retrieves information. Describe the roles of registers, cache, main memory and storage. Give a concrete example for each layer, then trace a file read from disk to a running program.

Changing the prefix reduces prompt cache reuse. It cannot eliminate cached template tokens. Context sets a requested capacity. This fixed prompt does not fill large contexts. The adapter checks the tag digest before warm-up, before each measured request and after the last one. It discards runs with an unexpected model name, a changed revision or service version, an observed switch between CPU and GPU placement, excess generation, or a different positive context reported by [the running model endpoint](https://docs.ollama.com/api/ps). Only runs with the requested context confirmed after **every** measured repetition have `verifiedContext: true`. Missing or ambiguous observations leave the context unverified. Unsupported metadata remains unknown. A positive model size and zero VRAM allocation at every observation indicate CPU placement. Other results remain unclassified because GPU allocation alone does not identify the acceleration API.

- Generation throughput equals `eval_count × 10⁹ / eval_duration`. Actual output can stop before its cap.
- Prompt throughput equals `(prompt_eval_count − prompt_eval_cached_count) × 10⁹ / prompt_eval_duration`. If a runtime omits the cached count, the reported prompt count is used directly. Fully cached and untimed prompts have unknown throughput. Following [Ollama usage metrics](https://docs.ollama.com/api/usage), local records preserve `promptTotalTokens` separately when both counters are present. This includes cached tokens. The public v1 field `promptTokens` retains its previous definition.
- First-token latency starts immediately before the chat request and ends at the first nonempty content or thinking event. Chunk buffering can affect this time. Private thinking text is never displayed or retained.
- Wall time spans the chat request through stream completion. Load time uses the reported `load_duration` per measured request and normally reflects an already warm engine. A load, prompt or generation time exceeding wall time by more than 1% plus 2 ms invalidates the run, as does a first token outside the request window.
- The client samples visible system RAM at the start, end and approximately every 500 ms. CPU utilization is the busy fraction of aggregate OS CPU counter deltas.
- If available, NVIDIA probes sample global VRAM usage, average GPU utilization, highest observed GPU temperature and combined board power about every 500 ms. Power requires at least two complete readings. Other applications and idle boards contribute to these values. Short peaks may be missed and monitoring can perturb timing.
- Approximate GPU joules per generated token equal mean board watts × request seconds / generated tokens, including prompt and load work. This excludes non-GPU system energy. No wall-power reading is inferred.

## llama.cpp · sf-llama-bench-v1

The CLI hashes the selected local file, checks the GGUF header and invokes [llama-bench](https://github.com/ggml-org/llama.cpp/blob/master/tools/llama-bench/README.md) directly. Keep the file unchanged. Standard split filenames are refused. This adapter uses the built-in warm-up, the JSON output format and two synthetic workloads.

- Prompt processing measures 256 tokens.
- Generation measures the selected output count.
- Both request a starting cache depth of `context − max(256, output count)`. A large requested context adds real work before measurement.
- Each rate is the relevant token count divided by the corresponding duration from `samples_ns`. Samples pair the two separate tests by index. The stored duration covers generation only. Tokenization, sampling, chat latency, load time and board power have no equivalent observation.
- Run metadata includes the file digest, build number and revision, reported batch and thread counts, and explicit quantization suffixes. A label marked as guessed remains unknown. File paths stay out of the run record. CPU placement describes zero requested GPU layers or a CPU-only backend. It cannot exclude auxiliary GPU work in a GPU-capable build.

Use a recent build with [b13705-compatible JSON fields](https://github.com/ggml-org/llama.cpp/blob/b13705/tools/llama-bench/llama-bench.cpp). The parser verifies the requested depth, repetition counts, output length, explicit device-layer count, batch and thread settings. The two rows must agree on the model, build, backend, cache type and workload settings. Both use F16 keys and values. SiliconFit checks the filename against the selected GGUF and compares filesystem identity, size and modification metadata around hashing and execution. These checks help catch accidental changes. Only run trusted local files and executables.

## Comparing results

The median is the middle sorted generation rate, averaging the two middle values for even runs. MAD is the median absolute deviation from that median in tokens per second. One repetition cannot establish stability even when its MAD is zero.

Repeat under similar load and thermal conditions. Hold model revision, engine version, protocol, options, token counts and cache behavior constant. Change one factor at a time. Treat a quantization or context change as a new workload. The two protocol families measure different operations and must never share a ranking. Only reviewed Ollama revisions can enter [Open Data](dataset.md). No local benchmark triggers an upload.

## Model installation and checks

Preview a catalogue download with `siliconfit install qwen3:0.6b`. Review the displayed size, publisher's terms and storage before appending `--yes`. The client checks available disk space and sends the exact library tag to [Ollama pull](https://docs.ollama.com/api/pull). Progress reports layer bytes when the service supplies them. Ollama handles transfer, partial-layer reuse and blob verification. Retry after interruption to use any retained layers. The client requires a success event, checks local availability and compares the installed manifest digest against the catalogue pin. If a tag changed, it reports an error and leaves the files in Ollama's own store for inspection. It never executes repository code or deletes user models.
