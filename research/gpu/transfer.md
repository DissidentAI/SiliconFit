# Cross-model transfer to a held-out GPU product

[Frozen specification](https://github.com/DissidentAI/SiliconFit/blob/40872727223a2de34830a3db257ca6f33b838fa5/research/gpu/transfer-protocol.md) · [Source data and limitations](README.md)

Derived from [Local LLM Advisor](https://localllmadvisor.com) CUDA benchmarks under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each prediction uses measurements of the same large workload on at least three other GPU products. The held-out card contributes only its small Qwen anchors. A target without sufficiently matched peers or anchors gets no prediction.

All errors are absolute percentages. Macro means give equal weight to each evaluated GPU product. Tables below include every eligible product and every prediction. Do not apply this retrospective result to new models, arbitrary devices or unmatched settings.

## Depth 0

44 of 62 candidate profiles. 8 of 8 GPU labels.

| Method | Mean | Median | Worst | Macro mean |
|---|---:|---:|---:|---:|
| 4B and 9B | 4.71 | 3.47 | 17.33 | 4.43 |
| 9B only | 5.39 | 4.36 | 16.08 | 5.18 |
| Peer median | 46.57 | 36.20 | 207.34 | 53.93 |

Evaluated / available by GPU product. RTX 3090 8/10, RTX 4060 Ti 3/3, RTX 4090 8/10, RTX 5060 Ti 3/3, RTX 5070 Ti 3/3, RTX 5080 3/3, RTX 5090 8/13, RTX PRO 6000 Blackwell Workstation Edition 8/17.

| Target GPU | Large model | Quant | Peers | Measured tok/s | Both | 9B only | Unscaled | Both error |
|---|---|---|---:|---:|---:|---:|---:|---:|
| RTX 3090 | Gemma 4 26B-A4B | Q4_K_M | 3 | 140.26 | 130.12 | 128.14 | 229.63 | 7.23 |
| RTX 3090 | Gemma 4 31B | Q4_K_M | 3 | 38.78 | 39.01 | 38.57 | 69.38 | 0.60 |
| RTX 3090 | Mistral Small 3.2 24B | Q4_K_M | 7 | 53.15 | 51.56 | 52.58 | 58.64 | 2.99 |
| RTX 3090 | Qwen3-Coder 30B-A3B | Q4_K_M | 3 | 206.29 | 194.71 | 192.50 | 346.25 | 5.61 |
| RTX 3090 | Qwen3.6 27B | Q4_K_M | 3 | 42.18 | 42.80 | 42.31 | 76.11 | 1.46 |
| RTX 3090 | Qwen3.6 35B-A3B | Q4_K_M | 3 | 158.97 | 146.24 | 144.58 | 256.87 | 8.01 |
| RTX 3090 | gpt-oss 20B | Q4_K_M | 7 | 214.34 | 227.79 | 229.47 | 253.49 | 6.27 |
| RTX 3090 | gpt-oss 20B | Q8_0 | 7 | 204.22 | 213.77 | 216.81 | 238.83 | 4.67 |
| RTX 4060 Ti | Mistral Small 3.2 24B | Q4_K_M | 7 | 19.08 | 22.39 | 21.01 | 58.64 | 17.33 |
| RTX 4060 Ti | gpt-oss 20B | Q4_K_M | 7 | 103.72 | 96.77 | 89.93 | 253.49 | 6.70 |
| RTX 4060 Ti | gpt-oss 20B | Q8_0 | 7 | 94.43 | 91.03 | 84.73 | 238.83 | 3.60 |
| RTX 4090 | Gemma 4 26B-A4B | Q4_K_M | 3 | 169.27 | 155.36 | 148.58 | 229.63 | 8.22 |
| RTX 4090 | Gemma 4 31B | Q4_K_M | 3 | 44.42 | 46.58 | 44.96 | 69.38 | 4.86 |
| RTX 4090 | Mistral Small 3.2 24B | Q4_K_M | 7 | 61.56 | 62.67 | 60.97 | 53.15 | 1.80 |
| RTX 4090 | Qwen3-Coder 30B-A3B | Q4_K_M | 3 | 265.96 | 232.48 | 223.20 | 346.25 | 12.59 |
| RTX 4090 | Qwen3.6 27B | Q4_K_M | 3 | 48.38 | 51.10 | 49.06 | 76.11 | 5.62 |
| RTX 4090 | Qwen3.6 35B-A3B | Q4_K_M | 3 | 190.49 | 174.60 | 167.64 | 256.87 | 8.34 |
| RTX 4090 | gpt-oss 20B | Q4_K_M | 7 | 277.95 | 270.89 | 263.56 | 236.89 | 2.54 |
| RTX 4090 | gpt-oss 20B | Q8_0 | 7 | 258.40 | 254.82 | 248.32 | 223.82 | 1.39 |
| RTX 5060 Ti | Mistral Small 3.2 24B | Q4_K_M | 7 | 27.88 | 30.82 | 30.45 | 58.64 | 10.53 |
| RTX 5060 Ti | gpt-oss 20B | Q4_K_M | 7 | 134.09 | 133.21 | 130.38 | 253.49 | 0.65 |
| RTX 5060 Ti | gpt-oss 20B | Q8_0 | 7 | 125.31 | 125.51 | 122.84 | 238.83 | 0.16 |
| RTX 5070 Ti | Mistral Small 3.2 24B | Q4_K_M | 7 | 52.85 | 54.58 | 54.81 | 58.64 | 3.28 |
| RTX 5070 Ti | gpt-oss 20B | Q4_K_M | 7 | 236.89 | 235.96 | 234.67 | 253.49 | 0.39 |
| RTX 5070 Ti | gpt-oss 20B | Q8_0 | 7 | 223.82 | 221.95 | 221.09 | 238.83 | 0.83 |
| RTX 5080 | Mistral Small 3.2 24B | Q4_K_M | 7 | 58.64 | 57.61 | 59.21 | 53.15 | 1.76 |
| RTX 5080 | gpt-oss 20B | Q4_K_M | 7 | 253.49 | 254.49 | 255.89 | 236.89 | 0.40 |
| RTX 5080 | gpt-oss 20B | Q8_0 | 7 | 238.83 | 238.45 | 241.77 | 223.82 | 0.16 |
| RTX 5090 | Gemma 4 26B-A4B | Q4_K_M | 3 | 231.41 | 249.43 | 253.29 | 169.27 | 7.79 |
| RTX 5090 | Gemma 4 31B | Q4_K_M | 3 | 71.30 | 68.97 | 69.65 | 44.42 | 3.27 |
| RTX 5090 | Mistral Small 3.2 24B | Q4_K_M | 7 | 101.14 | 91.69 | 94.96 | 53.15 | 9.34 |
| RTX 5090 | Qwen3-Coder 30B-A3B | Q4_K_M | 3 | 346.27 | 366.86 | 372.53 | 265.96 | 5.95 |
| RTX 5090 | Qwen3.6 27B | Q4_K_M | 3 | 77.61 | 75.01 | 76.17 | 48.38 | 3.35 |
| RTX 5090 | Qwen3.6 35B-A3B | Q4_K_M | 3 | 256.87 | 282.71 | 287.08 | 190.49 | 10.06 |
| RTX 5090 | gpt-oss 20B | Q4_K_M | 7 | 393.30 | 405.09 | 414.38 | 236.89 | 3.00 |
| RTX 5090 | gpt-oss 20B | Q8_0 | 7 | 374.72 | 380.16 | 391.52 | 223.82 | 1.45 |
| RTX PRO 6000 Blackwell Workstation Edition | Gemma 4 26B-A4B | Q4_K_M | 3 | 229.63 | 249.43 | 252.29 | 169.27 | 8.62 |
| RTX PRO 6000 Blackwell Workstation Edition | Gemma 4 31B | Q4_K_M | 3 | 69.38 | 68.96 | 69.76 | 44.42 | 0.60 |
| RTX PRO 6000 Blackwell Workstation Edition | Mistral Small 3.2 24B | Q4_K_M | 7 | 97.84 | 91.69 | 94.58 | 53.15 | 6.28 |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3-Coder 30B-A3B | Q4_K_M | 3 | 346.25 | 366.86 | 371.06 | 265.96 | 5.95 |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3.6 27B | Q4_K_M | 3 | 76.11 | 75.01 | 75.87 | 48.38 | 1.44 |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3.6 35B-A3B | Q4_K_M | 3 | 260.07 | 282.71 | 285.95 | 190.49 | 8.70 |
| RTX PRO 6000 Blackwell Workstation Edition | gpt-oss 20B | Q4_K_M | 7 | 395.98 | 405.09 | 412.75 | 236.89 | 2.30 |
| RTX PRO 6000 Blackwell Workstation Edition | gpt-oss 20B | Q8_0 | 7 | 375.71 | 380.16 | 389.98 | 223.82 | 1.18 |

### Excluded targets at depth 0

| GPU | Model | Quant | Reason |
|---|---|---|---|
| RTX 3090 | Qwen3.8 27B | Q4_K_M | Missing or ambiguous small anchors |
| RTX 3090 | Qwen3.8 27B | Q6_K | Missing or ambiguous small anchors |
| RTX 4090 | Qwen3.8 27B | Q4_K_M | Missing or ambiguous small anchors |
| RTX 4090 | Qwen3.8 27B | Q6_K | Missing or ambiguous small anchors |
| RTX 5090 | Gemma 4 26B-A4B | Q8_0 | Only 1 eligible peer(s) |
| RTX 5090 | Mistral Small 3.2 24B | Q8_0 | Only 1 eligible peer(s) |
| RTX 5090 | Qwen3.6 27B | Q8_0 | Only 1 eligible peer(s) |
| RTX 5090 | Qwen3.8 27B | Q4_K_M | Missing or ambiguous small anchors |
| RTX 5090 | Qwen3.8 27B | Q8_0 | Missing or ambiguous small anchors |
| RTX PRO 6000 Blackwell Workstation Edition | GLM-4.5-Air | Q4_K_M | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Gemma 4 26B-A4B | Q8_0 | Only 1 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Gemma 4 31B | Q8_0 | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Mistral Small 3.2 24B | Q8_0 | Only 1 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3-Coder 30B-A3B | Q8_0 | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3.6 27B | Q8_0 | Only 1 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3.6 35B-A3B | Q8_0 | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | gpt-oss 120B | Q4_K_M | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | gpt-oss 120B | Q8_0 | Only 0 eligible peer(s) |

## Depth 4,096

44 of 62 candidate profiles. 8 of 8 GPU labels.

| Method | Mean | Median | Worst | Macro mean |
|---|---:|---:|---:|---:|
| 4B and 9B | 5.91 | 4.40 | 17.68 | 5.44 |
| 9B only | 6.78 | 5.37 | 18.43 | 6.27 |
| Peer median | 44.89 | 35.86 | 208.25 | 52.46 |

Evaluated / available by GPU product. RTX 3090 8/10, RTX 4060 Ti 3/3, RTX 4090 8/10, RTX 5060 Ti 3/3, RTX 5070 Ti 3/3, RTX 5080 3/3, RTX 5090 8/13, RTX PRO 6000 Blackwell Workstation Edition 8/17.

| Target GPU | Large model | Quant | Peers | Measured tok/s | Both | 9B only | Unscaled | Both error |
|---|---|---|---:|---:|---:|---:|---:|---:|
| RTX 3090 | Gemma 4 26B-A4B | Q4_K_M | 3 | 132.74 | 121.68 | 119.83 | 214.44 | 8.33 |
| RTX 3090 | Gemma 4 31B | Q4_K_M | 3 | 36.80 | 36.85 | 36.43 | 65.53 | 0.13 |
| RTX 3090 | Mistral Small 3.2 24B | Q4_K_M | 7 | 51.07 | 49.20 | 50.25 | 56.04 | 3.67 |
| RTX 3090 | Qwen3-Coder 30B-A3B | Q4_K_M | 3 | 188.55 | 164.82 | 162.95 | 287.50 | 12.59 |
| RTX 3090 | Qwen3.6 27B | Q4_K_M | 3 | 41.69 | 41.62 | 41.15 | 74.02 | 0.16 |
| RTX 3090 | Qwen3.6 35B-A3B | Q4_K_M | 3 | 157.60 | 137.07 | 134.99 | 242.63 | 13.02 |
| RTX 3090 | gpt-oss 20B | Q4_K_M | 7 | 208.37 | 209.53 | 210.82 | 234.10 | 0.56 |
| RTX 3090 | gpt-oss 20B | Q8_0 | 7 | 198.28 | 199.33 | 200.80 | 221.80 | 0.53 |
| RTX 4060 Ti | Mistral Small 3.2 24B | Q4_K_M | 7 | 18.18 | 21.39 | 20.04 | 56.04 | 17.68 |
| RTX 4060 Ti | gpt-oss 20B | Q4_K_M | 7 | 98.32 | 89.26 | 83.05 | 234.10 | 9.21 |
| RTX 4060 Ti | gpt-oss 20B | Q8_0 | 7 | 89.80 | 84.68 | 78.69 | 221.80 | 5.71 |
| RTX 4090 | Gemma 4 26B-A4B | Q4_K_M | 3 | 160.61 | 145.28 | 138.94 | 214.44 | 9.55 |
| RTX 4090 | Gemma 4 31B | Q4_K_M | 3 | 41.83 | 44.00 | 42.67 | 65.53 | 5.18 |
| RTX 4090 | Mistral Small 3.2 24B | Q4_K_M | 7 | 58.74 | 59.89 | 58.27 | 51.07 | 1.95 |
| RTX 4090 | Qwen3-Coder 30B-A3B | Q4_K_M | 3 | 223.50 | 196.79 | 188.94 | 287.50 | 11.95 |
| RTX 4090 | Qwen3.6 27B | Q4_K_M | 3 | 47.71 | 49.78 | 48.34 | 74.02 | 4.33 |
| RTX 4090 | Qwen3.6 35B-A3B | Q4_K_M | 3 | 187.06 | 163.66 | 156.52 | 242.63 | 12.51 |
| RTX 4090 | gpt-oss 20B | Q4_K_M | 7 | 263.10 | 249.87 | 243.40 | 217.64 | 5.03 |
| RTX 4090 | gpt-oss 20B | Q8_0 | 7 | 245.77 | 237.03 | 230.61 | 207.30 | 3.56 |
| RTX 5060 Ti | Mistral Small 3.2 24B | Q4_K_M | 7 | 26.52 | 29.45 | 29.06 | 56.04 | 11.05 |
| RTX 5060 Ti | gpt-oss 20B | Q4_K_M | 7 | 124.98 | 122.87 | 120.40 | 234.10 | 1.69 |
| RTX 5060 Ti | gpt-oss 20B | Q8_0 | 7 | 117.31 | 116.56 | 114.08 | 221.80 | 0.64 |
| RTX 5070 Ti | Mistral Small 3.2 24B | Q4_K_M | 7 | 50.30 | 52.16 | 52.30 | 56.04 | 3.71 |
| RTX 5070 Ti | gpt-oss 20B | Q4_K_M | 7 | 217.64 | 217.91 | 216.72 | 234.10 | 0.12 |
| RTX 5070 Ti | gpt-oss 20B | Q8_0 | 7 | 207.30 | 206.46 | 205.33 | 221.80 | 0.41 |
| RTX 5080 | Mistral Small 3.2 24B | Q4_K_M | 7 | 56.04 | 54.97 | 56.49 | 51.07 | 1.92 |
| RTX 5080 | gpt-oss 20B | Q4_K_M | 7 | 234.10 | 233.81 | 235.10 | 217.64 | 0.12 |
| RTX 5080 | gpt-oss 20B | Q8_0 | 7 | 221.80 | 222.70 | 223.93 | 207.30 | 0.41 |
| RTX 5090 | Gemma 4 26B-A4B | Q4_K_M | 3 | 216.39 | 236.06 | 239.71 | 160.61 | 9.09 |
| RTX 5090 | Gemma 4 31B | Q4_K_M | 3 | 67.18 | 65.44 | 65.79 | 41.83 | 2.58 |
| RTX 5090 | Mistral Small 3.2 24B | Q4_K_M | 7 | 96.20 | 87.49 | 90.75 | 51.07 | 9.05 |
| RTX 5090 | Qwen3-Coder 30B-A3B | Q4_K_M | 3 | 287.50 | 332.90 | 340.50 | 223.50 | 15.79 |
| RTX 5090 | Qwen3.6 27B | Q4_K_M | 3 | 75.78 | 74.02 | 74.31 | 47.71 | 2.32 |
| RTX 5090 | Qwen3.6 35B-A3B | Q4_K_M | 3 | 243.77 | 278.62 | 284.60 | 187.06 | 14.30 |
| RTX 5090 | gpt-oss 20B | Q4_K_M | 7 | 354.98 | 372.63 | 380.71 | 217.64 | 4.97 |
| RTX 5090 | gpt-oss 20B | Q8_0 | 7 | 339.33 | 354.49 | 362.62 | 207.30 | 4.47 |
| RTX PRO 6000 Blackwell Workstation Edition | Gemma 4 26B-A4B | Q4_K_M | 3 | 214.44 | 236.06 | 238.76 | 160.61 | 10.08 |
| RTX PRO 6000 Blackwell Workstation Edition | Gemma 4 31B | Q4_K_M | 3 | 65.53 | 65.44 | 66.19 | 41.83 | 0.13 |
| RTX PRO 6000 Blackwell Workstation Edition | Mistral Small 3.2 24B | Q4_K_M | 7 | 93.28 | 87.49 | 90.39 | 51.07 | 6.20 |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3-Coder 30B-A3B | Q4_K_M | 3 | 293.11 | 332.90 | 339.15 | 223.50 | 13.57 |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3.6 27B | Q4_K_M | 3 | 74.02 | 74.14 | 74.99 | 47.71 | 0.16 |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3.6 35B-A3B | Q4_K_M | 3 | 242.63 | 278.62 | 283.48 | 187.06 | 14.83 |
| RTX PRO 6000 Blackwell Workstation Edition | gpt-oss 20B | Q4_K_M | 7 | 359.91 | 372.63 | 379.21 | 217.64 | 3.53 |
| RTX PRO 6000 Blackwell Workstation Edition | gpt-oss 20B | Q8_0 | 7 | 342.79 | 354.49 | 361.19 | 207.30 | 3.41 |

### Excluded targets at depth 4096

| GPU | Model | Quant | Reason |
|---|---|---|---|
| RTX 3090 | Qwen3.8 27B | Q4_K_M | Missing or ambiguous small anchors |
| RTX 3090 | Qwen3.8 27B | Q6_K | Missing or ambiguous small anchors |
| RTX 4090 | Qwen3.8 27B | Q4_K_M | Missing or ambiguous small anchors |
| RTX 4090 | Qwen3.8 27B | Q6_K | Missing or ambiguous small anchors |
| RTX 5090 | Gemma 4 26B-A4B | Q8_0 | Only 1 eligible peer(s) |
| RTX 5090 | Mistral Small 3.2 24B | Q8_0 | Only 1 eligible peer(s) |
| RTX 5090 | Qwen3.6 27B | Q8_0 | Only 1 eligible peer(s) |
| RTX 5090 | Qwen3.8 27B | Q4_K_M | Missing or ambiguous small anchors |
| RTX 5090 | Qwen3.8 27B | Q8_0 | Missing or ambiguous small anchors |
| RTX PRO 6000 Blackwell Workstation Edition | GLM-4.5-Air | Q4_K_M | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Gemma 4 26B-A4B | Q8_0 | Only 1 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Gemma 4 31B | Q8_0 | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Mistral Small 3.2 24B | Q8_0 | Only 1 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3-Coder 30B-A3B | Q8_0 | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3.6 27B | Q8_0 | Only 1 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | Qwen3.6 35B-A3B | Q8_0 | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | gpt-oss 120B | Q4_K_M | Only 0 eligible peer(s) |
| RTX PRO 6000 Blackwell Workstation Edition | gpt-oss 120B | Q8_0 | Only 0 eligible peer(s) |

The primary analysis excludes any ambiguous repeated setting. After inspecting coverage, a second analysis additionally matches session number and date, allowing repeated settings in different sessions. The same measurements can appear in both analyses.

## Matched Android request settings

Adapted with ratios from [edgemodels](../../docs/mobile-results.md) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Randomized Qwen3-1.7B sessions only. A value over 1 indicates a faster overall decode rate than the same phone configuration with a CPU request. Successful tests only. GPU placement is unconfirmed. Results for one device can appear in several pairs and groups.

| Request | Quant | Pairs | Unmatched | Phone labels | Wins | Median ratio | Median by phone |
|---|---|---:|---:|---:|---:|---:|---:|
| OpenCL | Q4_0 | 3 | 9 | 3 | 0 | 0.78 | 0.78 |
| OpenCL | Q4_K_M | 2 | 6 | 2 | 0 | 0.82 | 0.82 |
| Vulkan | Q4_0 | 2 | 15 | 2 | 0 | 0.64 | 0.64 |
| Vulkan | Q4_K_M | 2 | 15 | 2 | 0 | 0.70 | 0.70 |

| Phone | Session | Request | Quant | Threads | CPU tok/s | Requested tok/s | Ratio |
|---|---:|---|---|---:|---:|---:|---:|
| Samsung Galaxy A36 5G | 1 | OpenCL | Q4_0 | 2 | 9.39 | 7.31 | 0.78 |
| Samsung Galaxy S24 Snapdragon | 1 | OpenCL | Q4_0 | 6 | 14.42 | 8.16 | 0.57 |
| Samsung Galaxy S26 | 1 | OpenCL | Q4_0 | 4 | 17.14 | 14.71 | 0.86 |
| Samsung Galaxy A36 5G | 1 | OpenCL | Q4_K_M | 2 | 9.04 | 6.32 | 0.70 |
| Samsung Galaxy S26 | 1 | OpenCL | Q4_K_M | 4 | 17.99 | 16.86 | 0.94 |
| Samsung Galaxy A56 5G | 1 | Vulkan | Q4_0 | 2 | 10.47 | 7.51 | 0.72 |
| Google Pixel 10 Pro | 1 | Vulkan | Q4_0 | 4 | 4.74 | 2.65 | 0.56 |
| Samsung Galaxy A56 5G | 1 | Vulkan | Q4_K_M | 2 | 9.24 | 7.77 | 0.84 |
| Google Pixel 10 Pro | 1 | Vulkan | Q4_K_M | 4 | 4.92 | 2.80 | 0.57 |

## Post-hoc sensitivity analysis by session

Adapted with ratios from [edgemodels](../../docs/mobile-results.md) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Randomized Qwen3-1.7B sessions only. A value over 1 indicates a faster overall decode rate than the same phone configuration with a CPU request. Successful tests only. GPU placement is unconfirmed. Results for one device can appear in several pairs and groups.

| Request | Quant | Pairs | Unmatched | Phone labels | Wins | Median ratio | Median by phone |
|---|---|---:|---:|---:|---:|---:|---:|
| OpenCL | Q4_0 | 12 | 0 | 6 | 3 | 0.87 | 0.82 |
| OpenCL | Q4_K_M | 8 | 0 | 4 | 3 | 0.90 | 0.88 |
| Vulkan | Q4_0 | 17 | 0 | 7 | 6 | 0.91 | 0.82 |
| Vulkan | Q4_K_M | 17 | 0 | 7 | 7 | 0.96 | 0.93 |

| Phone | Session | Request | Quant | Threads | CPU tok/s | Requested tok/s | Ratio |
|---|---:|---|---|---:|---:|---:|---:|
| Samsung Galaxy A36 5G | 1 | OpenCL | Q4_0 | 2 | 9.39 | 7.31 | 0.78 |
| Samsung Galaxy S24 Snapdragon | 1 | OpenCL | Q4_0 | 6 | 14.42 | 8.16 | 0.57 |
| Samsung Galaxy S25 | 1 | OpenCL | Q4_0 | 4 | 22.40 | 24.95 | 1.11 |
| Samsung Galaxy S25 | 2 | OpenCL | Q4_0 | 4 | 21.64 | 22.61 | 1.05 |
| Samsung Galaxy S25 | 3 | OpenCL | Q4_0 | 4 | 21.67 | 27.89 | 1.29 |
| Samsung Galaxy S26 | 1 | OpenCL | Q4_0 | 4 | 17.14 | 14.71 | 0.86 |
| Nothing Phone 4a | 1 | OpenCL | Q4_0 | 2 | 9.18 | 8.63 | 0.94 |
| Nothing Phone 4a | 2 | OpenCL | Q4_0 | 2 | 9.67 | 8.55 | 0.88 |
| Nothing Phone 4a | 3 | OpenCL | Q4_0 | 2 | 9.71 | 8.61 | 0.89 |
| Xiaomi 14 | 1 | OpenCL | Q4_0 | 4 | 16.26 | 11.03 | 0.68 |
| Xiaomi 14 | 2 | OpenCL | Q4_0 | 4 | 17.25 | 11.44 | 0.66 |
| Xiaomi 14 | 3 | OpenCL | Q4_0 | 4 | 14.72 | 10.84 | 0.74 |
| Samsung Galaxy A36 5G | 1 | OpenCL | Q4_K_M | 2 | 9.04 | 6.32 | 0.70 |
| Samsung Galaxy S25 | 1 | OpenCL | Q4_K_M | 4 | 21.95 | 23.93 | 1.09 |
| Samsung Galaxy S25 | 2 | OpenCL | Q4_K_M | 4 | 20.76 | 26.44 | 1.27 |
| Samsung Galaxy S25 | 3 | OpenCL | Q4_K_M | 4 | 20.40 | 27.60 | 1.35 |
| Samsung Galaxy S26 | 1 | OpenCL | Q4_K_M | 4 | 17.99 | 16.86 | 0.94 |
| Nothing Phone 4a | 1 | OpenCL | Q4_K_M | 2 | 8.72 | 7.50 | 0.86 |
| Nothing Phone 4a | 2 | OpenCL | Q4_K_M | 2 | 9.01 | 7.50 | 0.83 |
| Nothing Phone 4a | 3 | OpenCL | Q4_K_M | 2 | 9.06 | 7.47 | 0.82 |
| Samsung Galaxy A35 5G | 1 | Vulkan | Q4_0 | 2 | 8.67 | 4.98 | 0.57 |
| Samsung Galaxy A35 5G | 2 | Vulkan | Q4_0 | 2 | 8.39 | 4.99 | 0.59 |
| Samsung Galaxy A35 5G | 3 | Vulkan | Q4_0 | 2 | 8.00 | 4.99 | 0.62 |
| Samsung Galaxy A55 | 1 | Vulkan | Q4_0 | 4 | 7.99 | 7.72 | 0.97 |
| Samsung Galaxy A55 | 2 | Vulkan | Q4_0 | 4 | 8.51 | 7.74 | 0.91 |
| Samsung Galaxy A55 | 3 | Vulkan | Q4_0 | 4 | 7.23 | 7.91 | 1.09 |
| Samsung Galaxy A56 5G | 1 | Vulkan | Q4_0 | 2 | 10.47 | 7.51 | 0.72 |
| Samsung Galaxy S24 | 1 | Vulkan | Q4_0 | 4 | 10.72 | 19.32 | 1.80 |
| Samsung Galaxy S24 | 2 | Vulkan | Q4_0 | 4 | 12.60 | 19.71 | 1.56 |
| Samsung Galaxy S24 | 3 | Vulkan | Q4_0 | 4 | 11.10 | 19.89 | 1.79 |
| Google Pixel 10 Pro | 1 | Vulkan | Q4_0 | 4 | 4.74 | 2.65 | 0.56 |
| Google Pixel 8a | 1 | Vulkan | Q4_0 | 5 | 10.41 | 9.45 | 0.91 |
| Google Pixel 8a | 2 | Vulkan | Q4_0 | 5 | 12.66 | 9.29 | 0.73 |
| Google Pixel 8a | 3 | Vulkan | Q4_0 | 5 | 11.24 | 9.19 | 0.82 |
| Google Pixel 9 Pro | 1 | Vulkan | Q4_0 | 2 | 7.38 | 9.57 | 1.30 |
| Google Pixel 9 Pro | 2 | Vulkan | Q4_0 | 2 | 8.78 | 9.50 | 1.08 |
| Google Pixel 9 Pro | 3 | Vulkan | Q4_0 | 2 | 10.32 | 9.54 | 0.92 |
| Samsung Galaxy A35 5G | 1 | Vulkan | Q4_K_M | 2 | 8.44 | 5.49 | 0.65 |
| Samsung Galaxy A35 5G | 2 | Vulkan | Q4_K_M | 2 | 7.96 | 5.56 | 0.70 |
| Samsung Galaxy A35 5G | 3 | Vulkan | Q4_K_M | 2 | 7.75 | 5.47 | 0.70 |
| Samsung Galaxy A55 | 1 | Vulkan | Q4_K_M | 4 | 7.99 | 7.68 | 0.96 |
| Samsung Galaxy A55 | 2 | Vulkan | Q4_K_M | 4 | 8.19 | 7.73 | 0.94 |
| Samsung Galaxy A55 | 3 | Vulkan | Q4_K_M | 4 | 7.80 | 7.64 | 0.98 |
| Samsung Galaxy A56 5G | 1 | Vulkan | Q4_K_M | 2 | 9.24 | 7.77 | 0.84 |
| Samsung Galaxy S24 | 1 | Vulkan | Q4_K_M | 4 | 11.84 | 19.83 | 1.67 |
| Samsung Galaxy S24 | 2 | Vulkan | Q4_K_M | 4 | 12.01 | 18.47 | 1.54 |
| Samsung Galaxy S24 | 3 | Vulkan | Q4_K_M | 4 | 11.43 | 19.71 | 1.72 |
| Google Pixel 10 Pro | 1 | Vulkan | Q4_K_M | 4 | 4.92 | 2.80 | 0.57 |
| Google Pixel 8a | 1 | Vulkan | Q4_K_M | 5 | 11.58 | 10.73 | 0.93 |
| Google Pixel 8a | 2 | Vulkan | Q4_K_M | 5 | 11.14 | 9.59 | 0.86 |
| Google Pixel 8a | 3 | Vulkan | Q4_K_M | 5 | 9.25 | 10.57 | 1.14 |
| Google Pixel 9 Pro | 1 | Vulkan | Q4_K_M | 2 | 6.80 | 10.09 | 1.48 |
| Google Pixel 9 Pro | 2 | Vulkan | Q4_K_M | 2 | 8.73 | 10.06 | 1.15 |
| Google Pixel 9 Pro | 3 | Vulkan | Q4_K_M | 2 | 8.22 | 9.83 | 1.20 |
