# Model directory and compatibility catalogue

SiliconFit keeps two sets of model metadata. The directory answers which model names, tasks and formats exist. The engine catalogue answers which specific files can be evaluated with the current memory model. A public listing alone establishes neither local compatibility nor permission for commercial use.

## Offline directory

[Snapshot manifest](../src/data/indexes/sources.json) • [Typed API](../src/data/models.ts) • [Source parser](../scripts/model-source.ts)

| Source, collected 2026-12-25 UTC | Included | Method |
| --- | ---: | --- |
| [Ollama library](https://ollama.com/library) | 267 families, 7,762 tags | Scanned all 286 listed families and reconciled all 7,797 tags against the family counts. Excluded 35 hosted tags and 19 exclusively hosted families. |
| [Hugging Face Hub](https://huggingface.co/docs/hub/api) | 1,787 repositories | Combined 13 download-sorted public metadata queries by exact repository ID. Each link points to a pinned revision. |

These units overlap across sources. The 2,054 searchable entries include variants, conversions and fine-tunes of related models. Ollama aliases also share files. The snapshot contains 6,733 distinct manifest prefixes. A 12-character prefix is a display hint and can collide. Integrity checks require full hashes.

Each Ollama record retains family-level size and capability badges, a UTC update day and tag rows in the order `[tag, size, context, input, digestPrefix]`. Size labels and ranges are rounded upstream and refer to files. They cannot supply a RAM requirement. A dash in the source context becomes undefined in the API. Capabilities can differ between sizes of the same family. For example, a vision badge for a family does not establish that all its tags support images. The source link opens the live tag page. Tags can move after capture.

Hub queries select up to 500 GGUF repositories, 125 MLX repositories and 100–400 repositories per task for text generation, image and text understanding, feature extraction, sentence similarity, speech recognition and synthesis, image generation, classification, translation and image captioning. Additional tasks can enter through format queries. Popularity biases the selection toward established projects. The queries do not enumerate all Hub repositories, private projects or future releases.

The Hub record includes the repository ID, revision, update day, reported task, selected format tags, reported license identifiers, gating flag and total Safetensors parameter count when published. The total can span several components. Treat it as repository metadata. Missing fields stay absent or empty. Some models require acceptance of terms or access approval from their publisher.

The directory consists of factual identifiers and metadata derived from the two linked providers. It includes no weights, model-card prose, prompts, remote code or access credentials. Model and brand rights remain with the respective holders. Review the current model card, base model terms and license before reuse. A listed license can be custom, incomplete or missing. A repository can be listed without an independent safety review. Opening a source link contacts the external provider.

## Refresh and validation

Run from the project root with dependencies installed.

```sh
npm exec -- tsx scripts/model-index.ts
node --import tsx --test tests/model-index.test.ts
npm run check
```

The updater checks the family list against the [Ollama sitemap](https://ollama.com/sitemap.xml) and reads public metadata over HTTPS, one request at a time, with a pause between requests. It rejects redirects, large responses, unexpected markup, malformed names, duplicate Ollama tags, incomplete results, significant drops in coverage and mismatches against pinned manifest prefixes. A provider rate limit stops the run. Only validated candidate files are staged. The manifest contains the exact Hub query URLs and SHA-256 checksums of the UTF-8, LF-normalized JSON shards. The tests recheck hashes, source domains, access labels, missing values, tags and engine pins. Review all changes before merging.

## Verified engine variants

The [reviewed mapping](../scripts/catalog-seeds.ts) and [predictor catalogue](../src/engine/catalog.json) remain the authority for prediction, installation and benchmark identity. The directory alone cannot authorize an installation. See the [engine methodology](engine.md) for memory, uncertainty and the registry verification steps.

The 2026-12-25 catalogue has **369 distinct Ollama manifests from 73 upstream cards across eight families**. The larger snapshot adds 242 variants and preserves all 127 previous model and weight digests. The directory remains broader, with aliases and unverified entries. Download sizes include every manifest layer plus config bytes. A small download can require substantially more RAM after allocating the cache and runtime workspace.

| Subset | Variants |
| --- | ---: |
| Fewer than one billion total parameters | 58 |
| Download below one decimal GB | 75 |
| At least 70 billion total parameters | 64 |

These counts overlap. Verification checks the metadata, full manifest hashes and small config blobs. It does not require downloading model weights. A verified variant can still lack measurements or be unsupported by a particular runtime.

### Small models and limited memory

The snapshot distinguishes [SmolLM v0.2](https://huggingface.co/HuggingFaceTB/SmolLM-135M-Instruct) with 2,048 tokens of context from [SmolLM2](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) with 8,192 at equal nominal scale. Other small options include [Gemma 3 270M](https://huggingface.co/google/gemma-3-270m-it), [Qwen2.5 0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and [Qwen2.5 Coder 0.5B](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct). See the [public Gemma geometry reference](https://huggingface.co/unsloth/gemma-3-270m-it/blob/main/config.json) for the gated model. Smartphone results remain planning scenarios.

### Large and sparse models

All experts count toward memory. The throughput model uses approximate active parameter counts per generated token, with no guarantee that the target runtime achieves the corresponding speed. The source for each estimate is the upstream model description.

| Architecture | Active parameters, billions |
| --- | ---: |
| [Qwen3 30B A3B](https://huggingface.co/Qwen/Qwen3-30B-A3B) and [Coder 30B](https://huggingface.co/Qwen/Qwen3-Coder-30B-A3B-Instruct) | 3.3 |
| [Qwen3 235B A22B](https://huggingface.co/Qwen/Qwen3-235B-A22B) and [2507](https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507) | 22 |
| [Qwen3 Coder 480B](https://huggingface.co/Qwen/Qwen3-Coder-480B-A35B-Instruct) | 35 |
| [Mixtral 8×7B](https://mistral.ai/news/mixtral-of-experts/) | 12.9 |
| [Mixtral 8×22B](https://mistral.ai/news/mixtral-8x22b/) | 39 |

The original Qwen3 235B tags and July 2025 revisions carry separate geometry records. Their configured contexts are 40,960 and 262,144 tokens respectively. The gated [Llama 3.1 405B](https://huggingface.co/meta-llama/Llama-3.1-405B-Instruct) uses [Red Hat’s public configuration](https://huggingface.co/RedHatAI/Meta-Llama-3.1-405B-Instruct-FP8/blob/main/config.json) for geometry. Its eight KV heads agree with [Meta’s architecture table](https://arxiv.org/pdf/2407.21783#page=7). Actual quantization and weight bytes come from each Ollama manifest and config.

### Review exceptions

- The [Phi-4 Mini tag listing](https://ollama.com/library/phi4-mini/tags) reports a 4K window for `phi4-mini:3.8b-q8_0`. The [publisher configuration](https://huggingface.co/microsoft/Phi-4-mini-instruct/blob/main/config.json) permits 128K. The engine caps this specific conversion at 4,096 tokens and retains 131,072 for `phi4-mini:3.8b`. This conservative planning change leaves the model digests intact.
- Two Gemma 3 conversion names suggest FP16 while their config blobs declare BF16. The explicit BF16 tags are included. Future refreshes reject quantization suffixes that disagree with the verified config and reject duplicate manifest digests.
- At capture, [qwen3-coder:30b](https://ollama.com/library/qwen3-coder:30b) declared a 539-byte config in its [Ollama manifest](https://registry.ollama.ai/v2/library/qwen3-coder/manifests/30b). The registry returned 542 bytes. Its digest matched, but the size check failed. SiliconFit keeps that tag searchable. The separately verified Q8 and FP16 variants remain available for prediction.
