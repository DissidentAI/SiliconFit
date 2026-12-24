# Beta evidence · 2026-12-24

This is a public test build for local LLM discovery, CPU inference and cautious planning. It includes no model weights. The largest model used in these direct developer tests had about 135 million parameters. The [outside evaluation](../research/engine-evaluation.md) uses published larger-model observations. Neither source contributes entries to the opt-in community leaderboard.

## Ollama and local calibration

The [seven series](../research/cpu-runs.json) are timing counters and run parameters from actual tests. The [interactive chart](https://dissidentai.github.io/SiliconFit/#benchmark) lets you inspect all 33 measured requests. Each series also had an excluded warm-up. The host was a shared Linux x64 virtual machine with an AMD EPYC CPU, eight visible logical CPUs, about 31 GiB of visible memory and no exposed GPU. The isolated [Ollama 0.40.25](https://github.com/ollama/ollama/releases/tag/v0.40.25) CPU service used one parallel slot, a private test model store and cloud features disabled. We used an extracted [Arch Linux CPU build](https://archlinux.org/packages/extra/x86_64/ollama/) with its matching runtime loader in the test directory. No runtime is distributed with SiliconFit.

The CLI installed [SmolLM2 135M Instruct Q2_K](https://ollama.com/library/smollm2:135m-instruct-q2_K) through Ollama. The download was 88,214,513 bytes including metadata. Both the model blob and the installed manifest SHA-256 matched the [catalogue](../src/engine/catalog.json). The observed prompt contained 77 tokens including 24 cached tokens. The speed metric uses only generated tokens and decode duration. See [benchmark definitions](benchmark.md).

| Setup | Capacity | Output per request | Repeats | Median tok/s | MAD tok/s | Median first token ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Default threads | 512 | 128 | 3 | 65.9 | 25.0 | 55.8 |
| One thread, series 1 | 512 | 48 | 5 | 118.9 | 4.9 | 125.0 |
| One thread, series 2 | 512 | 48 | 5 | 119.4 | 3.3 | 18.7 |
| One thread, series 3 | 512 | 48 | 5 | 119.1 | 4.8 | 16.3 |
| One thread, later check | 1024 | 48 | 5 | 111.2 | 8.5 | 131.4 |

The first series varied from 40.9 to 174.8 tok/s. The [quality screen](engine.md) excluded it. It also used a different generation cap, so this table cannot establish the causal effect of changing threads. Latency varied even when throughput stayed close. Guest scheduling and concurrent load were uncontrolled.

Before the final check, we used only the three one-thread series at 512 and requested a forecast with 1024 reserved and 101 occupied tokens. The calibrated range was **83.4–154.8 tok/s**. Its midpoint was 7.1% above the later observed median. This is one same-model test of changed capacity on the same machine. The prompt and generated count stayed fixed. It tests neither a long prompt nor a new model. A simple baseline that always returns the median of the previous series yields the same midpoint here. No general accuracy gain is established.

### Reproduce in a separate test profile

The installation command downloads a model. Read the source and license and check free space first. Each benchmark command starts real CPU or GPU work. Omit `--yes` to preview. For a comparable CPU experiment, start a CPU-only Ollama service on loopback and check the returned backend and effective context.

```sh
siliconfit install smollm2:135m-instruct-q2_K --yes
# Repeat this command three times.
siliconfit benchmark --model smollm2:135m-instruct-q2_K --mode custom --context 512 --threads 1 --tokens 48 --repeats 5 --yes --json
siliconfit history --threads 1 --json
siliconfit recommend --threads 1 --context 1024 --occupied 101 --json
siliconfit benchmark --model smollm2:135m-instruct-q2_K --mode custom --context 1024 --threads 1 --tokens 48 --repeats 5 --yes --json
```

The final two series use [Stories15M Q4_0 and Q8_0](https://huggingface.co/ggml-org/models/tree/499bc8821c6b12b4e53c5bffcb21ec206f212d81/tinyllamas), imported from GGUF using a single FROM line and `ollama create`. Their SHA-256 digests start with 66967fbece6d and 2eda49203f2f. Ollama clamped the requested 512-token context to 128. SiliconFit refused the mismatched run. We repeated explicitly at 128, with batch 64, one thread, zero GPU layers, 32 tokens and five repetitions. Their medians were 614.3 and 346.0 tok/s and both failed the stability screen. No quantization speed ordering follows from those results.

## Held-out depth check

[Two additional CPU predictions](../research/depth/README.md) were committed before measuring the targets. This separate llama-bench study uses the same verified SmolLM2 weight bytes with a growing cache. The mean absolute percentage error of the two midpoints was 17.1%, compared with 28.4% for a fixed-rate baseline. The error at the deeper target was 30.3%. Small samples and a single machine limit this comparison. Both unfiltered result files and the offline scoring script are available.

## Native matrix

[Five hosted jobs](https://github.com/DissidentAI/SiliconFit/actions/runs/51685356175) passed the unit suite, build, real scan and CPU scenario on the first integrated candidate. Four executed [llama-bench b13705](https://github.com/ggml-org/llama.cpp/releases/tag/b13705) from pinned upstream archives. [Run evidence](../research/native-matrix.json) retains parameters and individual sample durations without host names, paths or serial numbers. The Intel Mac job in this initial matrix had no matching binary. The [next five-platform run](https://github.com/DissidentAI/SiliconFit/actions/runs/51685741173) compiled the verified upstream source on the Intel Mac and passed the real inference check on all five systems.

Each fixture test uses Stories260K GGUF, five repetitions, pp256, tg16, initial depth 256, context 512, one CPU thread, batch 64 and zero requested GPU layers. The scans run in hosted environments. Their purpose is functional verification, without an inference speed ranking or GPU performance claims. To reproduce after building, run `python3 scripts/probe.py --yes`. The script downloads at most 47 MB of pinned fixtures and tools, uses temporary storage and writes build/probe.json. The Intel Mac path also requires CMake and a compiler.

## Interaction checks

The Browser plugin was unavailable. Playwright and Chromium exercised production pages at 320, 390, 768, 1280 and 1536 px. A separate check inspected the French measurement view at 390 and 1360 px, changed the selected series, applied KV occupancy and verified the result sheet. The offline file made no external requests. In the real local app we cancelled a single-thread Ollama job during its second timed repetition. The server reported cancellation and the number of saved runs stayed unchanged. No personal conversation, private report or automatic contribution entered the test data.

We also confirmed a streaming Playground response on the real SmolLM2 service. The measurements file remained byte-for-byte unchanged after chat. The local contribution preview opened without uploading, and the CLI exported a validated technical record in the isolated test environment. No contribution was made.

In a separate empty model store, we interrupted a real SmolLM2 registry transfer with SIGINT at the first layer progress event. The beta CLI exited with code 130 without reporting success. Ollama retained two partial files. The tag stayed absent from the inventory until a successful retry. The installed manifest and model blob matched the two catalogue digests after retry. This checks recovery, without estimating the amount of traffic saved.

Remaining work includes physical GPU measurements, wider OS and browser coverage, interrupted transfers on other operating systems, validation across unseen models, independent electrical measurements, Windows signing and macOS notarization. The [alpha record](validation.md) remains available for historical comparison.

## Released artifacts

The [v0.2.0-beta.1 release](https://github.com/DissidentAI/SiliconFit/releases/tag/v0.2.0-beta.1) points at [d1386e3](https://github.com/DissidentAI/SiliconFit/commit/d1386e3853e02093601d8c29fcec30eac31962b2). The [release pipeline](https://github.com/DissidentAI/SiliconFit/actions/runs/51686335822) passed 77 Node tests and 10 Chromium scenarios. All five jobs built the native executable, ran hardware detection and simulation and measured five timed generations with llama-bench through that executable. Results below are functional checks on hosted machines. The Intel Mac used a source build. Do not compare these numbers as platform rankings.

| Job | Protocol | Median tok/s | MAD tok/s |
| --- | --- | ---: | ---: |
| [Linux x64](https://github.com/DissidentAI/SiliconFit/releases/download/v0.2.0-beta.1/probe-ubuntu-24.04.json) | pp256 / tg16 | 3888.2 | 42.6 |
| [Linux ARM64](https://github.com/DissidentAI/SiliconFit/releases/download/v0.2.0-beta.1/probe-ubuntu-24.04-arm.json) | pp256 / tg16 | 2938.0 | 0.9 |
| [Windows x64](https://github.com/DissidentAI/SiliconFit/releases/download/v0.2.0-beta.1/probe-windows-2025.json) | pp256 / tg16 | 3100.4 | 11.7 |
| [macOS Apple Silicon](https://github.com/DissidentAI/SiliconFit/releases/download/v0.2.0-beta.1/probe-macos-26.json) | pp256 / tg16 | 4450.1 | 124.5 |
| [macOS Intel](https://github.com/DissidentAI/SiliconFit/releases/download/v0.2.0-beta.1/probe-macos-15-intel.json) | pp256 / tg16 | 1708.6 | 193.6 |

After publication, all seven distribution URLs responded successfully and all 17 [SHA-256 entries](https://github.com/DissidentAI/SiliconFit/releases/download/v0.2.0-beta.1/SHA256SUMS) matched GitHub's asset digests. The downloaded Linux x64 DEB was independently hashed and extracted into a temporary directory. Its executable returned the expected version, scanned this host, simulated all 63 variants at 101 occupied tokens, streamed a real Ollama reply and showed the local contribution preview. The published portable HTML matched the locally tested file byte for byte. Physical installations on each client OS remain unverified.
