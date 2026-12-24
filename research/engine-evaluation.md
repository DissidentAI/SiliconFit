# External throughput pilot · 2026-12-24

**Calibration sometimes increased error.** The current sample cannot establish a general accuracy claim. No hardware was benchmarked by this analysis, and no rows are included in SiliconFit Open Data.

## Reproduction and attribution

Run `npx tsx research/engine-evaluate.ts`. It verifies the downloaded CSV digest, selects paired measurements and calculates absolute percentage errors against the observed generation rate. This analysis adapts [khadim-hussain's llama-bench results on consumer GPUs and laptops](https://huggingface.co/datasets/khadim-hussain/llama-bench-consumer-gpus/tree/2d8973a712df9f9f06fdddeb2041dde94e581c8a), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The script reports derived errors only. The app does not contact this dataset.

The source has 219 heterogeneous rows. Select Llama 3.1 8B and 3.2 3B Q4_K_M, CUDA, 99 requested GPU layers, no CPU expert split, one sequence, 512 prompt and 128 generation tokens, three repetitions, depth zero or 4096. The two cards are a 60 W RTX 4050 Laptop and a virtualized RTX 5090 host with different llama.cpp builds. No cross-build ranking is implied. Reference bandwidths are [192 GB/s for 4050 Laptop](https://www.notebookcheck.net/NVIDIA-GeForce-RTX-4050-Laptop-GPU-Benchmarks-and-Specs.675695.0.html) and [1792 GB/s for 5090](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/). They are nominal assumptions. Host RAM is fixed to a nonbinding 32 GiB scenario. The catalogue's Ollama weights are proxies for same-name external GGUFs, without verified identical digests.

## Methods and findings

The idealized baseline divides nominal bandwidth by file GB. The cross-device baseline holds out one GPU and scales the same model's rate from the other by bandwidth ratio. The analytical predictor needs no measured local input. Calibration holds out one model and uses only the other model on that device at the same depth. It does **not** hold out the device. All interval scores below use midpoints. MAPE is the mean absolute percentage error, equally weighted across eligible rows.

The first analytical range used 32–72% GPU bandwidth. At depth zero it contained one of four observations, with 31.6% MAPE. That underprediction prompted a change to a nominal peak upper scenario of 100%. The following shallow figures are in-sample. The deeper check uses the same GPUs and models at another depth. It provides a sensitivity check only.

| Initial depth | Ideal | Cross-device | Analytical | Local calibration |
| --- | ---: | ---: | ---: | ---: |
| 0 | 31.9% (4) | 37.1% (4) | 21.8% (4) | 20.1% (4) |
| 4096 | 64.7% (3) | 35.6% (3) | 15.8% (3) | 21.9% (2) |

To match the engine's midpoint assumption, the script sets the planning context to twice the initial depth plus 128. At depth 4096 this over-reserves memory for the 8B model on the 4050 Laptop. The planner expects partial offload and cannot give a rate with unknown CPU bandwidth. This also deprives the 3B model on that card of a matching calibration. On the two remaining matched 5090 cases, analytical MAPE was 10.8% and calibrated MAPE was 21.9%. It would be misleading to compare rows of unequal coverage without that qualification.

Future analysis should separate occupied cache depth from reserved context, require pinned weight identity, stratify by runtime build, test held-out hardware families and report signed bias, error distribution and abstention rates. Regression or interpolation should ship only if they improve over simple baselines on independent machines.
