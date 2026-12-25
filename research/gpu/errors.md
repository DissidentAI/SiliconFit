# Errors on previously published CUDA measurements

Data: [Local LLM Advisor](https://localllmadvisor.com) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Selected and grouped source data](https://huggingface.co/datasets/LocalLLMAdvisor/local-llm-advisor-benchmarks/tree/5344bd2819acb1fccb43814895a54f14c4e61955) · [Protocol](protocol.md)

Figures are absolute percentage errors. Mean, median and maximum refer to the two-anchor latency line. Nearest and linear-rate baselines show mean error. The rate line can become nonpositive when extrapolated. The last columns compare means on the cases where all methods have positive estimates. Groups overlap.

## Interpolation at 4,096

| Profile | Cases | Mean | Median | Maximum | Nearest | Common cases | Common latency | Common nearest | Common linear rate |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ≥20B | 93 | 2.80 | 2.05 | 9.20 | 5.55 | 93 | 2.80 | 5.55 | 3.10 |
| <20B | 89 | 1.08 | 0.65 | 4.10 | 4.98 | 89 | 1.08 | 4.98 | 1.63 |
| ≥20B · 2 GPUs | 7 | 0.81 | 0.32 | 2.55 | 3.41 | 7 | 0.81 | 3.41 | 1.09 |
| ≥20B · CPU experts | 28 | 2.90 | 2.06 | 7.93 | 4.52 | 28 | 2.90 | 4.52 | 3.03 |
| ≥20B · 1 GPU, no CPU experts | 58 | 2.99 | 2.69 | 9.20 | 6.30 | 58 | 2.99 | 6.30 | 3.38 |
| GLM-4.5-Air | 1 | 8.50 | 8.50 | 8.50 | 17.28 | 1 | 8.50 | 17.28 | 10.11 |
| Gemma 4 12B | 19 | 2.88 | 2.70 | 4.10 | 4.51 | 19 | 2.88 | 4.51 | 2.96 |
| Gemma 4 26B-A4B | 15 | 3.09 | 2.86 | 5.60 | 5.04 | 15 | 3.09 | 5.04 | 3.20 |
| Gemma 4 31B | 6 | 2.88 | 3.09 | 3.45 | 5.17 | 6 | 2.88 | 5.17 | 3.03 |
| Llama 3.3 70B | 1 | 0.12 | 0.12 | 0.12 | 2.98 | 1 | 0.12 | 2.98 | 0.34 |
| Mistral Small 3.2 24B | 7 | 0.32 | 0.31 | 0.64 | 4.00 | 7 | 0.32 | 4.00 | 0.69 |
| Qwen3-Coder 30B-A3B | 14 | 4.32 | 5.46 | 9.20 | 10.89 | 14 | 4.32 | 10.89 | 5.53 |
| Qwen3-VL 8B | 23 | 0.46 | 0.29 | 1.47 | 9.67 | 23 | 0.46 | 9.67 | 2.37 |
| Qwen3.5 4B | 24 | 0.77 | 0.68 | 2.42 | 3.47 | 24 | 0.77 | 3.47 | 0.89 |
| Qwen3.5 9B | 23 | 0.52 | 0.42 | 1.90 | 2.27 | 23 | 0.52 | 2.27 | 0.57 |
| Qwen3.6 27B | 7 | 0.74 | 0.96 | 1.54 | 1.77 | 7 | 0.74 | 1.77 | 0.76 |
| Qwen3.6 35B-A3B | 14 | 2.66 | 1.60 | 7.93 | 2.69 | 14 | 2.66 | 2.69 | 2.57 |
| Qwen3.8 27B | 6 | 0.14 | 0.15 | 0.23 | 1.13 | 6 | 0.14 | 1.13 | 0.11 |
| gpt-oss 120B | 2 | 6.82 | 6.82 | 7.04 | 10.42 | 2 | 6.82 | 10.42 | 7.15 |
| gpt-oss 20B | 20 | 3.42 | 3.65 | 7.07 | 6.55 | 20 | 3.42 | 6.55 | 3.67 |

## Stress test at 16,384

| Profile | Cases | Mean | Median | Maximum | Nearest | Common cases | Common latency | Common nearest | Common linear rate |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ≥20B | 93 | 8.24 | 6.23 | 27.21 | 6.53 | 93 | 8.24 | 6.53 | 13.35 |
| <20B | 89 | 3.70 | 2.33 | 13.48 | 10.06 | 89 | 3.70 | 10.06 | 7.31 |
| ≥20B · 2 GPUs | 7 | 2.85 | 1.04 | 8.73 | 7.28 | 7 | 2.85 | 7.28 | 4.69 |
| ≥20B · CPU experts | 28 | 7.81 | 5.94 | 27.21 | 6.94 | 28 | 7.81 | 6.94 | 13.13 |
| ≥20B · 1 GPU, no CPU experts | 58 | 9.10 | 9.08 | 22.32 | 6.24 | 58 | 9.10 | 6.24 | 14.50 |
| GLM-4.5-Air | 1 | 21.73 | 21.73 | 21.73 | 12.85 | 1 | 21.73 | 12.85 | 45.64 |
| Gemma 4 12B | 19 | 9.86 | 9.44 | 13.48 | 1.73 | 19 | 9.86 | 1.73 | 12.05 |
| Gemma 4 26B-A4B | 15 | 9.55 | 8.74 | 16.88 | 3.48 | 15 | 9.55 | 3.48 | 13.18 |
| Gemma 4 31B | 6 | 9.72 | 10.28 | 11.41 | 3.51 | 6 | 9.72 | 3.51 | 12.56 |
| Llama 3.3 70B | 1 | 0.43 | 0.43 | 0.43 | 8.22 | 1 | 0.43 | 8.22 | 1.47 |
| Mistral Small 3.2 24B | 7 | 1.15 | 1.13 | 2.22 | 10.23 | 7 | 1.15 | 10.23 | 3.06 |
| Qwen3-Coder 30B-A3B | 14 | 11.42 | 10.97 | 22.32 | 14.11 | 14 | 11.42 | 14.11 | 25.29 |
| Qwen3-VL 8B | 23 | 1.43 | 0.88 | 4.44 | 24.51 | 23 | 1.43 | 24.51 | 11.98 |
| Qwen3.5 4B | 24 | 2.74 | 2.49 | 8.22 | 7.79 | 24 | 2.74 | 7.79 | 3.82 |
| Qwen3.5 9B | 23 | 1.89 | 1.57 | 6.71 | 4.89 | 23 | 1.89 | 4.89 | 2.38 |
| Qwen3.6 27B | 7 | 2.74 | 3.62 | 5.61 | 2.52 | 7 | 2.74 | 2.52 | 3.08 |
| Qwen3.6 35B-A3B | 14 | 7.27 | 3.60 | 27.21 | 6.60 | 14 | 7.27 | 6.60 | 11.19 |
| Qwen3.8 27B | 6 | 0.54 | 0.57 | 0.91 | 3.67 | 6 | 0.54 | 3.67 | 0.48 |
| gpt-oss 120B | 2 | 19.91 | 19.91 | 20.33 | 2.75 | 2 | 19.91 | 2.75 | 29.37 |
| gpt-oss 20B | 20 | 10.54 | 11.75 | 20.70 | 5.31 | 20 | 10.54 | 5.31 | 15.28 |
