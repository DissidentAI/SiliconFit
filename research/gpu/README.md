# Cache-depth validation on CUDA

[Protocol fixed before scoring](https://github.com/DissidentAI/SiliconFit/tree/39201d7dd5bca1877ef36e9f80bb46659b3ce61a/research/gpu) · [All errors](errors.md) · [Source](https://huggingface.co/datasets/LocalLLMAdvisor/local-llm-advisor-benchmarks/tree/5344bd2819acb1fccb43814895a54f14c4e61955)

Data: [Local LLM Advisor](https://localllmadvisor.com), adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep this credit, source revision, terms and change notice with any redistribution. Of 645 source rows in the two llama-bench CSVs, 634 had the selected workload and three repetitions. This adaptation retains means and standard deviations and groups matched configurations across cache depths. It omits free text and the separate Strata dataset. It is independent of the CPU fixtures and earlier GPU evaluations.

## Findings

182 of 235 configurations had complete triples. For the 93 profiles of models with at least 20B total parameters, the latency line had 2.80% mean absolute percentage error estimating 4,096 from 0 and 16,384. A throughput line had 3.10% and nearest-anchor reuse had 5.55%. The median error was 2.05% and the maximum was 9.20%. The seven dual-card and 28 CPU-expert profiles are included in the 93. Only one profile covered Llama 3.3 70B and two covered gpt-oss 120B.

Extrapolation to 16,384 from 0 and 4,096 was worse than nearest-anchor reuse on the same 93 configurations (8.24% versus 6.53%). It missed by up to 27.21%. The interactive tool therefore stays between anchors. A line through latency measurements assumes seconds per token grow linearly with cache depth. Negative slopes are clipped to zero, so a faster second anchor can produce a constant estimate. The retrospective test uses only the two anchor rates and target depth to predict. The target rate enters scoring only.

The analysis tests one equation on observed means from a single publisher and build. It cannot validate a prediction for different weights, another device, a new backend or an untested phone. The profiles share machines and models. An external filename does not establish digest identity. Requested GPU layers do not prove exclusive GPU residency. The normalized quantization labels follow the CSV, including some UD conversions. Inspect the included GGUF reference. No results enter automatic calibration. No inference was run by SiliconFit to collect these public measurements.

## Replay

Run from the project root after `npm ci`. The first two checks work offline. The third retrieves only the two digest-pinned CSVs. Its `--offline DIRECTORY` alternative reads the same two files from disk.

```sh
node --import tsx research/gpu/score.ts --check
node --import tsx --test tests/depth.test.ts
python3 -B scripts/cuda-results.py --check
```

## Can a small-model test predict a different model?

A [second design](transfer-protocol.md) uses Qwen3.5 4B and 9B as calibration inputs on the target GPU. It withholds **every** large-model rate on that GPU product. It rescales the same large workload from three or more other GPU products and takes the median. The [results](transfer.md) show all 44 predictions and 18 exclusions per depth across eight GPU labels. At depth zero the two-anchor mean absolute percentage error was 4.71%, against 5.39% with the 9B measurement alone and 46.57% without scaling. Worst error was higher with both anchors (17.33% versus 16.08%). At depth 4,096 the mean errors were 5.91%, 6.78% and 44.89%, respectively.

Coverage is selective. The evaluated models span approximately 20B to 35B total parameters. No matching cohort supported 120B. The 70B case required two GPUs and is outside this design. This study does not validate extrapolating to different engines or weights unseen by all peers. The web directory shows these estimates only next to the archived measurements. They do not affect the simulator.

Run `python3 -B research/gpu/transfer.py --check` to verify both published tables. The independent test `python3 -B -m unittest discover -s tests -p 'test_transfer.py'` changes every large-model rate on the target GPU product by a factor of 100 and requires every prediction on that product to stay identical.
