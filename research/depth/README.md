# Pre-recorded CPU forecasts for a growing cache

Question: does the one-source, same-weight calibration beat reusing the previous speed when generation starts deeper in the cache?

Use the Linux x64 test VM and the [SmolLM2 Q2_K bytes](../cpu-runs.json) from the validated installation. The weight SHA-256 in [512.json](512.json) matches the catalogue weightsDigest. These are independent llama.cpp workloads with explicit depth. No Ollama timings enter the forecast. No other local user data is read.

Before measuring at 768 and 1024, run `npx tsx research/depth/forecast.ts`. The [frozen forecasts](forecast.json) use the median of three tg32 timings at 512 reserved tokens. Compare each predicted midpoint to the held-out median by absolute percentage error and report whether the median fell inside the range. Also report the same errors for a constant prediction equal to the initial median. At 1536 the engine should abstain because the reserved context differs by more than a factor of two. Skip that workload.

Use llama-bench b13705 on one thread, batch 64 and zero requested GPU layers. The protocol starts generation at depth equal to reserved context minus 256. Each test generates 32 tokens after warm-up, so mean occupancy is estimated as depth plus 16. Memory capacity is rounded to 31 GiB and nonbinding for these small weights. Hold all other workload settings fixed. Collect every timed sample, including outliers, in a single series per depth. No retries to select a better outcome.

```sh
siliconfit benchmark --gguf ./smollm.gguf --context 768 --threads 1 --batch 64 --gpu-layers 0 --mode custom --tokens 32 --repeats 3 --yes --json
```

The study checks two depths on one shared CPU and one tiny model. Scheduling, caches, noise and a sample of three per depth limit interpretation. These diagnostic results stay separate from community data.

## Observations

The [public prediction commit](https://github.com/DissidentAI/SiliconFit/commit/8a3cd298a2efec43d63f74c317578bb2eb6043b4) is timestamped 23:32:51 UTC on 2026-12-24. The two new runs started at 23:33:02 and 23:33:08 UTC. The scores use the original, unrounded values. Run `node --import tsx research/depth/score.ts` offline to check the records and reproduce this table.

| Reserved | Mean occupied | Measured tok/s | MAD | Predicted range | Midpoint | Absolute error | Constant error |
| ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| [512](512.json) | 272 | 96.9 | 1.8 | Calibration source | — | — | — |
| [768](768.json) | 528 | 87.8 | 2.8 | 50.2–132.2 | 91.2 | 3.9% | 10.3% |
| [1024](1024.json) | 784 | 66.1 | 3.5 | 47.4–124.9 | 86.1 | 30.3% | 46.5% |

Both measured medians fell inside the wide scenario ranges. Both midpoint predictions were high. The two-case mean absolute percentage error was 17.1% versus 28.4% for the constant baseline. A larger effect of attention at depth, runtime overhead or changing host load could explain the second miss. This design cannot isolate those factors. Keep the beta coefficients fixed until more models and machines can be tested.
