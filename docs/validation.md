# Alpha validation record · 2026-12-24

## Direct observations

Linux x64, virtualized AMD EPYC host, eight visible cores, about 31.3 GiB of accessible RAM, no exposed GPU. The native launcher and scan ran here. The AppImage was smoke-tested with extraction mode, the DEB was unpacked into an isolated directory and its executable run without installing globally. Both used the Node 26.15.1 single executable build.

The [small GGUF fixture](https://huggingface.co/ggml-org/models/tree/main/tinyllamas) and [llama.cpp b13705](https://github.com/ggml-org/llama.cpp/releases/tag/b13705) were checked against the published digests. We used one CPU thread, zero offloaded layers, a 512-token context, a depth of 256, pp256 and tg16. The [raw launcher result](../research/llama-smoke.json) has no chat text, device identifiers or file paths. Run it with the same engine on PATH and the fixture already present.

```sh
siliconfit benchmark --gguf stories260K.gguf --mode custom --context 512 --threads 1 --batch 64 --gpu-layers 0 --tokens 16 --repeats 3 --yes --json
```

| Run | Generation median | MAD | Notes |
| --- | ---: | ---: | --- |
| Development CLI | 2,212 tok/s | 1.9 tok/s | Runtime default batch |
| Packaged launcher | 2,442 tok/s | 112 tok/s | Batch 64 |

Generation took only a few milliseconds per sample. This checks the measurement path, parser and units on a 1.2 MB toy model. It cannot validate predictions for general-purpose models. The tests use different batch settings. Neither is a community entry. A further single eight-token smoke checked the revised parser.

## Test coverage

50 Node tests cover formulas, model metadata, memory pressure, missing data, loaders, outliers, contribution hygiene, cancellation, stream failures, CLI consent and loopback checks. Ollama tests use local HTTP fixtures. Hardware other than the live Linux scanner is represented by fixtures. A production Ollama download, real GPU telemetry, Apple unified memory and Windows driver detection still need physical validation.

Eight Playwright tests cover Chromium at widths 320, 390, 768, 1280 and 1536. The suite checks the title and initial render, model details, task switching, comparison, sidebar navigation, overflow, console errors, filters, import rejection, simulation, French and dark theme, real loopback startup and parity with the CLI. The optional single-file export was also opened offline with all 62 variants, with no outbound requests. The public site also passed a live switch from the simulated PC to an Apple M2 and direct navigation to all 62 catalogue variants.

## Visual review

The 1536 × 1024 target and actual browser capture were inspected together. The sidebar, spacing, type scale, copper chip, action buttons, table and segmented memory meters match the intended composition. The chip was reduced to restore the upper margin, rows tightened and the mobile profile rebalanced. Titles, actions and navigation labels match. Real rankings, model names, quantizations, GiB units, ranges and the additional backend/context note intentionally follow the engine. At narrow widths the navigation moves into a drawer and memory stays in the details view. [Desktop](images/overview.png) · [Mobile](images/mobile.png)

## Remaining gates

Before a stable release, collect independent held-out hardware results, physically test signed distributions on each supported OS, verify Ollama pulls under changing manifests and interruption, and validate energy sensors against reference meters. See the [external calibration pilot](../research/engine-evaluation.md).

An additional manual Playwright check of the Linux single executable used an isolated synthetic Ollama service. It verified the two confirmation boundaries, pull completion, chat response, warm-up, timing, preview of the contribution JSON, and absence of the private test text from local history. No simulated sample was added to Open Data. The public French dark theme was also checked on a 360-pixel-wide viewport.
