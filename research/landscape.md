# Landscape and decisions · 2026-12-24

## Current alternatives

- [Ollama](https://docs.ollama.com/api/generate) provides streamable generation, timing counters and [model pulls](https://docs.ollama.com/api/pull). Use the runtime's own storage and verification, keep cloud models outside the local path.
- [llama.cpp](https://github.com/ggml-org/llama.cpp) spans CPU and accelerators. [llama-bench](https://github.com/ggml-org/llama.cpp/tree/master/tools/llama-bench) emits per-sample JSON and controls context depth. Its synthetic pp/tg tests and prompt-based user latency answer different questions. Keep protocols separate.
- [LM Studio](https://lmstudio.ai/docs/cli/local-models/load) has load estimates and granular runtime controls. [Jan](https://docs.jan.ai/), [GPT4All](https://docs.gpt4all.io/) and [Open WebUI](https://docs.openwebui.com/) cover chat, local documents and/or server workflows. Another general-purpose chat UI has limited incremental value.
- [Hugging Face Hub](https://huggingface.co/docs/hub/en/api) is a good metadata and revision source. File packaging, base model terms and quantizer claims require separate review.
- [llmfit](https://github.com/AlexsJones/llmfit) already targets hardware-aware recommendations. [VRAM calculators](https://www.llmfit.org/vram-calculator) also cover per-file context budgets. A calculator alone would not distinguish SiliconFit. The useful test is whether one can carry a measurement through an offline estimate, a modified hardware scenario and an auditable, protocol-separated comparison without an account.

## Data audit

Snapshot of public cards and viewers, not a redistribution grant for underlying model weights.

| Hub source | Fields and coverage | Terms and decision |
|---|---|---|
| [llama-bench-consumer-gpus](https://huggingface.co/datasets/khadim-hussain/llama-bench-consumer-gpus) | 219 rows, 16 normalized models, four hardware labels. Quant, engine/version, PP/TG, context depth, offload, repeats, partial memory data | CC BY 4.0. Candidate for external sensitivity checks with attribution. Split on device and series, avoid pooling Ollama and llama-bench. Sparse coverage, missing power and inconsistent repetitions. |
| [local-llm-bench-history-2026](https://huggingface.co/datasets/trap5/local-llm-bench-history-2026) | 49 series, two machines. Runtime arguments, artifact identities where available, evidence and caveats | CC BY 4.0. Useful provenance model. Mixed smoke tests, observations and controlled data prevent treating every row as training truth. |
| [Open LLM Leaderboard contents](https://huggingface.co/datasets/open-llm-leaderboard/contents) | About 4.58k evaluation rows. Model, revision, precision, task metrics, architecture | Quality only. Per-model license columns do not establish a blanket reuse license. Exclude pending rights and protocol review. |

No third-party result is a SiliconFit community contribution. No trained global regressor. For future validation, freeze a test partition by physical hardware family, hold out quantized siblings together, compare median absolute log error, signed bias and interval coverage against an uncalibrated baseline and a median residual baseline. Report counts per backend and distribution shift before publishing a claim.

## Naming

The requested GitHub repository existed empty. [Siliconfit](https://www.siliconfit.com/) is also used commercially by an unrelated software services provider. This project is independent. No trademark clearance is implied. Review name and distribution territories before stable branding.
