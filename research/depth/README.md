# Pre-recorded CPU forecasts for a growing cache

Question: does the one-source, same-weight calibration beat reusing the previous speed when generation starts deeper in the cache?

Use the Linux x64 test VM and the [SmolLM2 Q2_K bytes](../cpu-runs.json) from the validated installation. The weight SHA-256 in [512.json](512.json) matches the catalogue weightsDigest. These are independent llama.cpp workloads with explicit depth. No Ollama timings enter the forecast. No other local user data is read.

Before measuring at 768 and 1024, run `npx tsx research/depth/forecast.ts`. The [frozen forecasts](forecast.json) use the median of three tg32 timings at 512 reserved tokens. Compare each predicted midpoint to the held-out median by absolute percentage error and report whether the median fell inside the range. Also report the same errors for a constant prediction equal to the initial median. At 1536 the engine should abstain because the reserved context differs by more than a factor of two. Skip that workload.

Use llama-bench b13705 on one thread, batch 64 and zero requested GPU layers. The protocol starts generation at depth equal to reserved context minus 256. Each test generates 32 tokens after warm-up, so mean occupancy is estimated as depth plus 16. Memory capacity is rounded to 31 GiB and nonbinding for these small weights. Hold all other workload settings fixed. Collect every timed sample, including outliers, in a single series per depth. No retries to select a better outcome.

```sh
siliconfit benchmark --gguf ./smollm.gguf --context 768 --threads 1 --batch 64 --gpu-layers 0 --mode custom --tokens 32 --repeats 3 --yes --json
```

The study checks two depths on one shared CPU and one tiny model. Scheduling, caches, noise and a sample of three per depth limit interpretation. These diagnostic results stay separate from community data.
