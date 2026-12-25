# Roadmap

## Before a stable release

The [CUDA holdout](research/gpu/README.md) covers a new cache depth within known configurations. The [mobile directory](docs/mobile-results.md) covers published benchmarks. Neither establishes performance on a new physical device. Prioritize verified hardware execution, including matched CPU and GPU traces and sustained thermal tests on Android and iOS.

1. Extend the verified Linux Ollama install and cancellation checks to physical Windows, Apple Silicon and multiple GPU systems. Test restart and interrupted transfers. Verify backend identity and model versions before admitting additional calibration groups. Validate calibration on new machines, unseen models and long prompts. Address large ROCm midpoint errors with an independent evaluation after any tuning.
2. Improve onboarding for machines with unknown bandwidth, make energy and quality uncertainty easier to compare, add measured prompt-depth sweeps and monitor actual memory pressure.
3. Publish a first moderated Open Data snapshot only when reviewed measurements exist. Add Parquet verification and stronger privacy review. Validate installers on clean hosts, then plan certificates and notarization subject to funding.

## Opportunity assessment

| Direction | User value | Feasibility and maintenance | Decision |
| --- | --- | --- | --- |
| Bottleneck diagnosis, automatic offload and tuning | High for tight memory budgets | Medium. Repeated load tests need consent, safety limits and rollback | Prioritize constrained, reversible tuning |
| MLX, llama.cpp installs and verified NPU paths | High on supported clients | Medium to high per backend. Dedicated format and hardware tests | Add one proven adapter at a time |
| New hardware forecasts and upgrade value | High differentiation | Sparse comparable measurements. High drift | Require dated assumptions, abstain beyond support |
| Private multi-model routing and agents | Useful for advanced users | High security and evaluation burden | Keep CLI as integration surface first |
| Embeddings, audio, vision and image generation | Valuable but distinct throughput units | Separate task protocols and memory models required | Extend after LLM validation |
| Local and hosted price comparison | Useful when prices are current | High price, quality and regional drift | Wait for dated public quotes and comparable tasks |
| Shareable reports, model-card badges and public API | Useful discovery and research | Static artifacts are inexpensive. Service APIs require abuse controls | Start with redacted offline reports and a versioned engine API |
| Statistical calibration and learning | Potentially high | Requires protocol-aligned independent samples | Compare to simple baselines before shipping |
| Signed installers and native shell | Easier setup | Signing costs and platform-specific testing | Evaluate with stable release criteria |

No release dates or accuracy guarantees are implied. The initial catalogue covers verified Ollama LLM variants. AWQ, GPTQ, alternate cache precisions, custom runtimes, cloud prices and performance-per-price leaderboards require dedicated evidence.
