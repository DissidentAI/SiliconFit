# SiliconFit

[![Buy me a coffee](https://img.shields.io/badge/Buy_me_a_coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://gist.github.com/DissidentAI/13586888094ffe224583055533c2e876)

**Your hardware. Your models. Your intelligence.**

Find local language models that fit your machine, compare actual weight variants and measure the ones you install. Runs without a SiliconFit account, API key or subscription. English and French, light and dark themes.

[Open the simulator](https://dissidentai.github.io/SiliconFit/) · [Desktop releases](https://github.com/DissidentAI/SiliconFit/releases) · [Guide en français](docs/fr.md) · [CLI](docs/cli.md) · [Method](docs/engine.md)

![SiliconFit Overview showing an explicitly simulated RTX 4070 configuration and calculated ranges](docs/images/overview.png)

## Offline databases

- [Find a CPU, GPU or whole device](https://dissidentai.github.io/SiliconFit/#lab). The [hardware reference](docs/systems.md) includes 21,350 entries across six categories, with 8,308 [smartphone profiles](https://dissidentai.github.io/SiliconFit/#phones). Select a memory variant and edit the RAM available to one app. Phones use a single system pool. Only a memory scenario is offered.
- [Search the model directory](https://dissidentai.github.io/SiliconFit/#library). The [source inventory](docs/models.md) includes 7,762 file-backed Ollama tags and 1,787 public Hugging Face repositories. Only the pinned subset of 369 variants has verified geometry and an install path. These collections include aliases and have gaps.
- [Inspect anonymous measurements](https://dissidentai.github.io/SiliconFit/#leaderboard). Expand a result to see its hardware and workload. [SiliconFit QA and the external study](docs/records.md) are separate from opt-in community data. No user benchmark is uploaded automatically.
- [Inspect a hosted Metal run](research/gpu/README.md#hosted-metal-smoke-test) on the pinned Stories260K fixture. The five prompt and five generation durations include evidence of layer offload.
- [Explore 634 CUDA measurements](https://dissidentai.github.io/SiliconFit/#leaderboard/cuda) from [Local LLM Advisor](research/gpu/README.md). Select a configuration with three cache depths and check the two-anchor estimate against the hidden middle value. The slider stays within the measured interval. The [separate transfer study](research/gpu/transfer.md) withholds all large-model rates on each GPU product in turn.
- [Browse 290 phone measurements](https://dissidentai.github.io/SiliconFit/#leaderboard/mobile) from [four credited sources](docs/mobile-results.md), including Android and iOS. Both new collections are adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The requested backend can differ from actual execution.
- [Build the SQLite snapshot](docs/database.md) with `npm run database` or get `SiliconFit.sqlite` from the release. The [latest public export](https://dissidentai.github.io/SiliconFit/data/SiliconFit.sqlite) also includes grouped GPU measurements from [localai.computer](https://huggingface.co/datasets/localai4/localai-hardware-dataset) under CC BY 4.0. Code is Apache-2.0. The separate hardware data are adapted from [TechAPI](https://github.com/GetTechAPI/TechAPI) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The external study by [Khadim Hussain](https://huggingface.co/datasets/khadim-hussain/llama-bench-consumer-gpus) is adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## First run

1. **Choose your machine.** On the [web](https://dissidentai.github.io/SiliconFit/#lab), choose **Detect device**, edit a simulated profile or import a private hardware report. Desktop scans the computer when it starts.
2. **Choose your goal.** Pick programming, translation or another task. Open a result to inspect its sources, fit, memory budget, assumptions and quantization options. Check multiple rows to compare. Overview highlights one leading variant per family for variety. Discover lists all variants.
3. **Measure locally.** Start [Ollama](https://ollama.com/download). In Desktop, check the model terms and download size, then confirm installation. Open My Models to chat or Benchmark to time a local run. A local GGUF can also be tested from the CLI with [llama-bench](docs/benchmark.md).

**On a phone?** [Run a short browser test](https://dissidentai.github.io/SiliconFit/#benchmark) on CPU or WebGPU using a [digest-checked 1.19 MB model](docs/browser-bench.md). Each run must reproduce 16 reference tokens. Download the weights once yourself to use the file picker offline.

### Desktop and CLI

The [v1.0.0-rc.3 release candidate](https://github.com/DissidentAI/SiliconFit/releases/tag/v1.0.0-rc.3) includes binaries for five OS and processor combinations. Read the [package checks and remaining risks](docs/rc-validation.md). Select the package for your platform and architecture from [Releases](https://github.com/DissidentAI/SiliconFit/releases). Check the file against SHA256SUMS with a trusted copy of the release manifest. On Linux, make the AppImage executable or install the Debian package. Windows uses an EXE. On macOS, open the DMG and copy the app to Applications. Run the launcher with no arguments for Desktop. It opens the system browser on a private loopback port. Keep the launcher running. End it with Ctrl+C in the terminal or quit the process using your system monitor.

Windows builds lack an Authenticode signature. The Mac app uses an ad hoc signature and has no Apple notarization. Some systems will block these files. Keep OS protections enabled and use the source build below if necessary. Linux AppImages may require FUSE. The source tree and desktop executable contain no model weights.

### Build from source

Install Git and Node.js 22.13+ with npm. The standalone executable build uses Node 26.15.1.

```sh
git clone https://github.com/DissidentAI/SiliconFit.git
cd SiliconFit
npm ci
npm run build
npm run desktop
```

For the web-only simulator, run `npm run dev`. The production static files are in `dist/`. Serve them over HTTP. For a portable offline simulator, run `node scripts/offline.mjs` after the build and open `build/SiliconFit-offline.html` directly. The same application is embedded into `build/siliconfit.cjs`.

```sh
node build/siliconfit.cjs scan
node build/siliconfit.cjs recommend --use-case coding --json
node build/siliconfit.cjs compare qwen3:8b qwen3:8b-q8_0
node build/siliconfit.cjs simulate --ram 32 --vram 12 --gpu-bandwidth 500
node build/siliconfit.cjs report --format json > my-private-report.json
```

## What we measure

[Explore the measured CPU runs](https://dissidentai.github.io/SiliconFit/#benchmark) or [reproduce the validation](docs/beta-validation.md). Benchmark history explains which local measurements were excluded, then replays earlier eligible runs against later observations. The simulator and CLI distinguish the context reserved in memory from the tokens actually present during generation.

```sh
node build/siliconfit.cjs simulate --context 8192 --occupied 512
node build/siliconfit.cjs history --threads 1 --json
```

A [pre-recorded test of growing cache depth](research/depth/README.md) includes the individual CPU timings, two held-out targets and a constant-speed baseline.

The [three-runner depth study](research/transfer/README.md) reports large errors on a miniature CPU fixture and tests a two-measurement correction on new cache depths. Both studies include raw timed samples and offline scoring scripts. The correction remains experimental.

The [independent check](research/engine-evaluation.md) used 150 published observations across 48 GPU labels. The midpoint error averaged 17–49% across multi-device groups on one short Llama 2 workload. Use the ranges cautiously, especially for ROCm. No general-purpose accuracy guarantee or GPU certification is implied.

## Reading the numbers

- The current prediction snapshot contains 369 verified Ollama variants from 73 cards across eight families. Weight bytes come from pinned manifests. [Model metadata and context assumptions](docs/engine.md) are documented. Consult each model's own license for commercial terms.
- The planner distinguishes dedicated VRAM, shared graphics and unified memory. Capacity is in GiB. Download size is in decimal GB. Missing readings remain unknown. System counters, runtime availability and physical accelerator support vary by OS.
- A rate range describes a theoretical scenario or a labeled experimental local calibration. Only a completed benchmark is a measurement. If bandwidth is unknown, enter an assumption in Hardware Lab or run eligible CPU benchmarks. Very short smoke tests do not predict production throughput.
- Quality ranking uses transparent task and capacity heuristics. Publisher scores retain their own protocols. Energy estimates require assumed whole-system watts. Board telemetry measures a narrower scope.
- The web [browser scan](docs/hardware.md#optional-web-detection) is opt-in and never contacts local Ollama. The desktop app stores technical results locally. No automatic community uploads. [Open Data](data/README.md) starts empty and requires [moderation](docs/dataset.md).

## Engineering

| Area | Implementation and evidence |
| --- | --- |
| Product | [Architecture](docs/architecture.md) · [Mobile screenshot](docs/images/mobile.png) · [Roadmap](ROADMAP.md) |
| Shared engine | [Portable TypeScript API](src/engine/index.ts) · [Prediction method](docs/engine.md) · [External pilot](research/engine-evaluation.md) |
| Native integration | [Hardware probes](docs/hardware.md) · [Benchmark protocol](docs/benchmark.md) · [Candidate checks](docs/rc-validation.md) · [Beta evidence](docs/beta-validation.md) |
| Community | [Data card](data/README.md) · [JSON Schema](schemas/benchmark-v1.schema.json) · [Contributor guide](CONTRIBUTING.md) |
| Operations | [Distribution](docs/release.md) · [Security](SECURITY.md) · [Research and alternatives](research/landscape.md) |

```sh
npm test
npm run build
npx tsx scripts/data.ts check
npx playwright install --only-shell chromium
npm run e2e
```

SiliconFit code is [Apache-2.0](LICENSE). Reviewed community measurements are CC0. [Third-party notices](public/THIRD_PARTY.txt) cover bundled libraries, fonts and icons. Node.js has separate runtime terms. Model names and logos belong to their owners. This is an independent project with no affiliation to the software services company using the Siliconfit name.
