# Held-out CPU cache depths

The primary evaluation includes the first complete three-runner matrix (Linux x64, Linux ARM64, Windows x64). Each runner uses one inference thread, no GPU layers, batch 64, separate pp256 and tg32, and five timed repetitions of each workload. Use the pinned Stories260K GGUF and llama.cpp b13705 in [the test harness](run.py). The production llama-bench adapter and the low-level prediction engine use the same commit. No local history is imported or stored.

For each hosted machine, measure only the 512-token setting before logging forecasts for both unseen depths. Depth starts at the requested context minus 256 tokens. Use that depth plus 16 to approximate the occupied cache during generation. Confirm abstention at 1,536 before running the targets at 768 and 1,024 in that order. Compare the interval midpoint against carrying forward the anchor median. Report unweighted mean absolute percentage error over all six target medians and the number inside the heuristic range. Keep each machine separate. No tuning or removal of outliers.

A development run on a separate shared Linux VM exposed overprediction. It is excluded from the three preselected hosted jobs. Tiny weights fit into CPU caches and are unusually sensitive to attention and fixed costs. The six observations share three anchors and a single miniature model. This tests the method under a limit case and cannot validate performance on a new model, a real phone or a GPU. The method here is separate from automatic Ollama calibration.

To repeat the study locally after `npm ci`, use `python3 -B research/transfer/run.py --yes`. This retrieves verified small test assets, executes three short CPU tests and prints the forecasts and timed rates in tok/s. Local output omits machine metadata. The hosted evaluation logs OS, architecture, visible logical CPU count and rounded RAM with the timing data.

## One-anchor results

[First hosted run](https://github.com/DissidentAI/SiliconFit/actions/runs/51696222063) · [Test code](https://github.com/DissidentAI/SiliconFit/tree/b7b1f0d97d20fc0884dbd7f14ef0ddba5d58f31c/research/transfer) · [Recorded observations](results.json)

All six midpoints overpredicted. The difference from the constant baseline does not establish reliable transfer. The three deeper measurements all fell below the low estimate. This 1.19 MB test file sits outside the verified predictor catalogue. The apparent slowdown is much stronger than the traffic approximation suggests. Several mechanisms, including CPU cache behavior and the cost of attention, could contribute. The test cannot identify the cause. Recalculate with `python3 research/transfer/score.py` on Python 3.10+.

| Hosted system | Context | Anchor tok/s | Actual tok/s | MAD | Predicted tok/s | Midpoint error | Constant error |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| linux arm64 | 768 | 3959.7 | 2344.5 | 7.1 | 1943.6–5124.0 | 50.7% | 68.9% |
| linux arm64 | 1024 | 3959.7 | 1623.8 | 2.4 | 1754.8–4626.4 | 96.5% | 143.8% |
| linux x64 | 768 | 3098.0 | 1831.0 | 37.0 | 1520.6–4009.0 | 51.0% | 69.2% |
| linux x64 | 1024 | 3098.0 | 1174.2 | 26.8 | 1373.0–3619.7 | 112.6% | 163.8% |
| win32 x64 | 768 | 1756.1 | 1005.7 | 4.9 | 862.0–2272.5 | 55.8% | 74.6% |
| win32 x64 | 1024 | 1756.1 | 682.2 | 1.6 | 778.3–2051.8 | 107.4% | 157.4% |

Mean absolute percentage errors were 79.0% for calibration and 113.0% for the constant baseline. Three of six medians were inside the scenario ranges.

## Prespecified two-anchor follow-up

Run the same hosted matrix with `python3 -B research/transfer/run.py --yes --pair`. Fit one line to **time per token** against occupied cache using fresh 512 and 768 anchors, clamping a negative slope to zero. Decline if either anchor has MAD above 15% of the median or a sample more than 35% from the median. Log both forecasts before measuring. Use new contexts 640 (interpolation) and 896 (extrapolation by half the anchor spacing), in that order. Both have the same generation length as the anchors. Retain all five observations per setting.

Compare with carrying forward the nearest anchor rate (earlier one on a tie) and the existing engine using both anchors. Report abstentions and unweighted mean absolute percentage error on the common supported cases. Report every result of the first complete matrix. This follow-up responds to the original misses and uses the same tiny weights. A different model and workload would be required for external validation. The experimental calculation stays outside product predictions.

## Two-anchor results

[Run](https://github.com/DissidentAI/SiliconFit/actions/runs/51696573338) · [Frozen method](https://github.com/DissidentAI/SiliconFit/tree/4c171322827b0d252e7998bf06a68a1147d1d180/research/transfer) · [Timed samples and forecasts](paired.json)

Use `python3 -B research/transfer/pair_score.py` for offline scoring. The rate columns and MAD use tok/s. The three percentage columns use absolute error relative to the observed median.

| Hosted system | Context | Measured | MAD | Two-anchor rate | Two-anchor error | Engine error | Nearest error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| linux arm64 | 640 | 2139.9 | 4.5 | 2120.4 | 0.9% | 4.4% | 32.8% |
| linux arm64 | 896 | 1402.4 | 0.8 | 1405.9 | 0.3% | 43.0% | 20.6% |
| linux x64 | 640 | 2215.0 | 17.4 | 2306.8 | 4.1% | 10.6% | 42.8% |
| linux x64 | 896 | 1476.9 | 26.1 | 1496.9 | 1.4% | 49.0% | 22.9% |
| win32 x64 | 640 | 1934.5 | 288.7 | 2227.9 | 15.2% | 21.7% | 55.5% |
| win32 x64 | 896 | 1444.5 | 27.4 | 1466.9 | 1.6% | 46.3% | 22.5% |

Neither method abstained. Over the same six new targets, mean absolute percentage error was **3.9%** for the two-point latency line, **29.2%** for the released engine using both anchors and **32.8%** for the nearest anchor. The largest miss of the latency line occurred in the Windows 640 test, which also had the highest relative MAD. This is descriptive. Do not subtract errors across the two experiments because the contexts and machines differed.

Before deploying, evaluate with ordinary model sizes on machines absent from development. Vary prompt depth, quantization and runtime. Include workstation and mobile processors, continuous batching and warmed caches. Maintain strict identity checks, require enough depth separation to control slope noise and test abstention when estimates would exceed the validated span. Neither the original study nor this follow-up estimates the speed of an unseen set of weights.
