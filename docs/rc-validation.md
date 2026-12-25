# Release candidate validation · 2026-12-25

## Third candidate

[Release and checksums](https://github.com/DissidentAI/SiliconFit/releases/tag/v1.0.0-rc.3) · [Exact source](https://github.com/DissidentAI/SiliconFit/tree/40872727223a2de34830a3db257ca6f33b838fa5) · [Packaging and validation](https://github.com/DissidentAI/SiliconFit/actions/runs/51702298058)

All five hosted build jobs passed package inspection and real CPU inference. Release validation included 117 Node tests, four Python checks, 26 Chromium scenarios, 16 WebKit and 16 Firefox scenarios, offline browser inference with the digest-checked fixture, and the GPU holdout replay. The browser test uses JavaScript by default. A separate Linux check of the WebGPU kernel used a software fallback. Do not count that as a hardware GPU run or phone validation.

The release tag resolves to the tested source commit. All 18 SHA256SUMS entries matched the corresponding GitHub asset digests. The seven executable URLs returned HTTP 200 after redirects. The published Linux x64 DEB was downloaded, verified, extracted and launched in a Linux VM. Tests exercised the CLI scan, French Desktop, iPhone simulation, Q2_K inspection and local filtering without outbound Desktop requests. SQLite integrity and foreign-key checks passed, and all ten release tables matched an independent build.

The following are Stories260K CPU smoke tests only. The protocol matches the second candidate below. Each link contains five timed runs. Prompt and decode figures are medians in tokens per second. MAD is the median absolute deviation of the decode rate in the same units. The hosted Apple Silicon result exceeds the 15% variability threshold. These very short workloads should not guide hardware purchases.

| Hosted runner | CPU family | Logical CPUs | RAM GiB | Prompt median | Generation median | Generation MAD |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Linux arm64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.3/probe-ubuntu-24.04-arm.json) | — | 4 | 16 | 4582.8 | 2949.4 | 6.4 |
| [Linux x64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.3/probe-ubuntu-24.04.json) | Intel Xeon | 4 | 16 | 8998.4 | 2389.4 | 306.3 |
| [Windows x64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.3/probe-windows-2025.json) | AMD EPYC | 4 | 16 | 14549.0 | 3678.9 | 37.1 |
| [macOS arm64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.3/probe-macos-15.json) | Apple M | 3 | 7 | 10713.8 | 3607.1 | 611.4 |
| [macOS x64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.3/probe-macos-15-intel.json) | Intel Core | 4 | 14 | 11917.0 | 2624.6 | 62.3 |

The release contains 46 QA series plus the separate phone and CUDA collections. The rolling web registry adds these five new QA series and the [cross-model study](../research/gpu/transfer.md). There are no bundled weights. Windows packages are unsigned. macOS packages use ad hoc signatures without notarization. Physical Android and iOS runs, clean consumer installations and larger independent calibration cohorts remain open.

## Second candidate

[Release and checksums](https://github.com/DissidentAI/SiliconFit/releases/tag/v1.0.0-rc.2) · [Source](https://github.com/DissidentAI/SiliconFit/tree/ab08a50d68d899dda94c2ca62b59c062e9f80751) · [Release run](https://github.com/DissidentAI/SiliconFit/actions/runs/51695751050) · [Additional native checks](https://github.com/DissidentAI/SiliconFit/actions/runs/51695751109)

## Distribution

The first candidate failed its macOS packaging gate. Signing a bundle updates its internal executable. Comparing the mounted copy with an earlier standalone binary gave a mismatch. The second candidate verifies the signatures of the staged and mounted applications, compares their executable digests and invokes the mounted executable for simulation and model lookup. The inference step uses that signed staging copy. Windows runs the final EXE. Linux checks the extracted DEB and launches the AppImage with extract-and-run. Each hosted job also checks a Pixel 9 memory scenario and searches the offline model directory.

The release validation passed 98 Node tests and four Python tests. Playwright passed 20 Chromium, 10 WebKit and 10 Firefox scenarios. These include real browser code and mocked device APIs, small screens and offline execution. A responsive viewport does not exercise the memory limits or GPU drivers of a physical phone. The second native matrix also checked Apple Silicon on macOS 26. Its measurements do not enter the release table.

## Timed generation through the packaged executables

Each link points to one public probe including all five timed samples. The test uses a pinned 1,185,376-byte Stories260K GGUF under llama-bench b13705. The Intel Mac builds the same pinned version from source. The two workloads process 256 prompt tokens or generate 16 tokens, with initial KV depth 256, one thread, batch 64 and no GPU layers. Rates and unscaled median absolute deviations are in tok/s. These short measurements on hosted machines check the inference path. Do not use them to rank platforms or forecast ordinary LLM performance.

| Hosted runner | CPU family | Logical CPUs | RAM GiB | Prompt median | Generation median | Generation MAD |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Linux arm64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.2/probe-ubuntu-24.04-arm.json) | — | 4 | 16 | 4564.7 | 2897.2 | 10.7 |
| [Linux x64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.2/probe-ubuntu-24.04.json) | AMD EPYC | 4 | 16 | 16180.1 | 3274.5 | 9.5 |
| [Windows x64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.2/probe-windows-2025.json) | AMD EPYC | 4 | 16 | 25944.8 | 4290.8 | 20.6 |
| [macOS arm64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.2/probe-macos-15.json) | Apple M | 3 | 7 | 15374.6 | 2939.5 | 852.3 |
| [macOS x64](https://github.com/DissidentAI/SiliconFit/releases/download/v1.0.0-rc.2/probe-macos-15-intel.json) | Intel Core | 4 | 14 | 8811.1 | 1887.4 | 40.1 |

A missing family label means that the probe could not identify a family from its allowlist. No machine names, raw CPU descriptions or local paths are required. The [registry](records.md) keeps measurement series separate from predictions and participant submissions.

## Publication checks and remaining risks

The first release request received an HTTP 403 after all five builds succeeded. A release branch was then created at the exact tested commit. Retrying the publication job succeeded with the original five artifacts. The public Git tag resolves to the tested commit. All 18 file digests in SHA256SUMS match the GitHub release metadata. The seven executable download links responded successfully. Independent downloads verified the Linux x64 DEB, offline HTML, web archive, database, notices and five probe files against the manifest. The other binaries were checked inside the release jobs.

An additional Linux x64 VM check extracted the downloaded DEB to a temporary directory. The CLI reported the expected version and executed a hardware scan, the Pixel 9 simulation and actual llama-bench CPU inference on the same tiny file (five samples, median 2,899.8 tok/s, MAD 117.8). The private loopback desktop launcher opened an iPhone profile, a SmolLM2 Q2_K detail sheet and a filtered measurement directory. The standalone HTML passed the same directory and device navigation checks offline without network requests. Database integrity, foreign keys, supported manifest prefixes, mobile memory semantics and GPU group counts passed independent SQLite checks.

The hosted Apple Silicon rate has an unscaled MAD of 29% of the median. This exceeds the 15% descriptive warning threshold. The latest web directory flags it. None of the fixture measurements enters automatic calibration.

The public SQLite file and web registry evolve independently of frozen release artifacts. The release contains 20 earlier SiliconFit series and 219 external measurements. The updated website adds the five package probes above and 21 [CPU depth series](../research/transfer/README.md). The separate GPU summaries cover 202 public reports across 49 groups. Keep the sources, licenses and aggregation rules in [the data documentation](records.md) with any reuse.

Physical GPU drivers, multi-GPU offload, sustained phone inference, independently measured power, clean installations on consumer Windows and macOS systems and generalization across unseen models remain open. The Windows binary lacks an Authenticode signature. Mac bundles have ad hoc signatures and no notarization. Keep operating-system protections enabled. No stable version or accuracy guarantee is implied.
