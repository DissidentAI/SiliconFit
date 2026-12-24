# Throughput validation · 2026-12-24

**Keep the ranges visible.** On one short-context task the analytical midpoint missed measured device medians by 17–49% on average across the multi-device groups below. Large positive errors on several data-center GPUs warrant particular caution. Single-model calibration also worsened one of the earlier pilot comparisons. This release guards against that transfer when an analytical estimate is available.

## Reproduce

Run `npx tsx research/engine-evaluate.ts`. The [evaluation](engine-evaluate.ts) checks the SHA-256 of three files on pinned Hugging Face revisions. An offline run can pass a directory containing `measurements.csv`, `gpus.json` and `measured-benchmarks.json`. The analysis uses published observations. It runs no inference, adds no records to SiliconFit Open Data and never contacts a dataset from the product.

All error figures use the midpoint of the predicted generation interval. Absolute percentage error is 100 × |prediction − observation| / observation. MAPE averages those percentages. Bias includes the sign, so positive bias means overprediction. “Inside” counts observations between the two endpoints. These wide scenario ranges have no nominal confidence level.

## Independent device check

Data adapted from [LocalAI's hardware dataset](https://huggingface.co/datasets/localai4/localai-hardware-dataset/tree/2c2c78305f0ca2b94c7a934c8ac1dbf4bc5827c3/data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), using its device specifications and measured results only. The original reports and contributor credits are in the llama.cpp [CUDA](https://github.com/ggml-org/llama.cpp/discussions/15013), [ROCm](https://github.com/ggml-org/llama.cpp/discussions/15021) and [Apple Silicon](https://github.com/ggml-org/llama.cpp/discussions/4167) discussions. The source JSON retains per-report attribution and links. SiliconFit publishes aggregate diagnostics only.

The engine used the existing analytical coefficients unchanged. Exclude the two GPU labels from the earlier pilot. Select Llama 2 7B Q4_0 with pp512 and tg128 from the corresponding backend discussions. Separate flash attention (FA) settings. Of 908 source rows, 224 meet these filters. Of those, 150 have usable hardware metadata and supported placement across 48 distinct GPU labels. Missing inventory and shared AMD memory paths are excluded. CUDA and ROCm rows assume one discrete accelerator, 32 GiB nonbinding host RAM and a Linux scenario. Apple uses one unified pool. The reference geometry uses [32 layers, 32 KV heads and head dimension 128](https://huggingface.co/NousResearch/Llama-2-7b-hf/blob/8efe6c9b93655b934e27bd9981e3ec13e55aee9d/config.json) and the [3,825,807,040-byte reference file](https://huggingface.co/TheBloke/Llama-2-7B-GGUF/blob/b4e04e128f421c93a5f1e34ac4d7ca9b0af47b80/llama-2-7b.Q4_0.gguf). This model is outside the shipping catalogue.

Each GPU label contributes one median per group. The ideal baseline divides nominal bandwidth by file GB. The transfer baseline holds out all observations for the target GPU label, then multiplies its bandwidth by the median throughput per unit bandwidth of the remaining labels in that group. The engine uses no local measurements. The three methods score the same targets where a cross-device baseline is possible.

| Backend and FA | Reports used / selected | GPU labels scored / selected | Ideal MAPE | Transfer MAPE | Engine MAPE | Engine bias | Median absolute error | Inside |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CUDA off | 35 / 58 | 26 / 46 | 66.8% | 26.3% | 25.4% | +9.1% | 13.2% | 25 / 26 |
| CUDA on | 35 / 59 | 26 / 46 | 61.7% | 24.3% | 24.6% | +5.8% | 14.0% | 25 / 26 |
| ROCm off | 34 / 47 | 12 / 18 | 115.0% | 38.5% | 43.2% | +40.7% | 10.4% | 10 / 12 |
| ROCm on | 33 / 47 | 11 / 17 | 123.8% | 42.8% | 49.4% | +46.5% | 14.6% | 10 / 11 |
| Metal unspecified | 10 / 10 | 10 / 10 | 45.9% | 19.9% | 17.4% | −4.5% | 14.5% | 9 / 10 |
| Metal on | 3 / 3 | 1 / 1 | 91.1% | — | 25.0% | +25.0% | 25.0% | 1 / 1 |

The last row has one GPU label. Some labels appear across settings. The same physical host may have submitted multiple observations. Community selection, mixed build revisions and bandwidth variants create bias. The aggregation assumes the standard separate generation test starting at zero depth, 64 tokens of mean occupancy and a 512-token reservation. Actual depths, weight hashes and placement are incompletely reported. No vendor ranking or general-purpose accuracy follows from these observations. The transfer baseline beats the engine in both ROCm groups. High-bandwidth accelerators such as the MI300X and H200 show particularly large overestimates. A future compute and kernel overhead model needs independent validation before changing the coefficients.

## Calibration pilot revisited

Data adapted from [khadim-hussain's consumer llama-bench results](https://huggingface.co/datasets/khadim-hussain/llama-bench-consumer-gpus/tree/2d8973a712df9f9f06fdddeb2041dde94e581c8a), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Select Llama 3.1 8B and 3.2 3B Q4_K_M, CUDA, 99 requested GPU layers, no CPU expert split, one sequence, pp512/tg128 and three repetitions. The two cards are a 60 W [RTX 4050 Laptop at nominal 192 GB/s](https://www.notebookcheck.net/NVIDIA-GeForce-RTX-4050-Laptop-GPU-Benchmarks-and-Specs.675695.0.html) and a virtualized [RTX 5090 at nominal 1792 GB/s](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/). They use different llama.cpp builds. Host RAM is a nonbinding 32 GiB scenario. Catalogue weights proxy same-name external GGUFs whose digests are unconfirmed.

At initial depth D, reserve D + 512 tokens and use D + 64 occupied tokens. The alpha workaround reserved 2D + 128 to force that occupancy. Even after correcting the reservation, planning allowances still indicate partial offload for 8B at depth 4096 on the smaller card. With CPU bandwidth unknown the engine abstains. Its 3B estimate remains available but lacks a comparable transfer source.

Unguarded transfer uses only the other model on the same card at the same depth to derive effective bandwidth. The new guard retains theory on every one-proxy case. The table compares matched targets only.

| Initial depth | Analytical coverage | Paired targets | Analytical MAPE | Unguarded MAPE | Guarded MAPE |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0 | 4 / 4 | 4 | 21.8% | 20.1% | 21.8% |
| 4096 | 3 / 4 | 2 | 10.8% | 21.9% | 10.8% |

At depth 4096 the analytical MAPE over all three available targets is 15.8%. At depth zero the guard loses a small observed improvement. These cases influenced the guard and the earlier GPU upper endpoint. They cannot validate a general gain. Independent same-runtime, multi-model measurements are still needed to evaluate interpolation and the missing-bandwidth fallback.

## Regression checks

`node --import tsx research/engine-evaluate.ts --check --json` compares the current engine with [the beta reference](beta-reference.json). You can pass the offline directory before or after the flags. Input bytes are verified against pinned SHA-256 values. The JSON contains aggregates and a digest of each sorted list of eligible GPU labels with their report counts. No raw benchmark reports or downloaded weights enter the repository. The aggregates are derived from the two attributed CC BY 4.0 sources above and shared under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

For each group the Actions check flags changed sample membership, higher midpoint MAPE, fewer observed device medians inside the scenario range, or a wider mean relative interval. Relative width is 100 × (high − low) / observed median. Percentages are compared at the reported precision of 0.1 percentage point. It also flags changes in counts or worse aggregate and paired errors in the small Llama 3 pilot. A failed check calls for investigating the trade-off. Review any baseline revision and document why it is justified. Automated checks cannot turn this fixed dataset into a fresh independent test. Further model selection requires additional unseen cases.
