# Public SQLite snapshot

Run `npm ci` and `npm run database` on Node 22.13 or newer to create `build/SiliconFit.sqlite`. The generator uses Node's bundled SQLite module. Some Node versions label this module experimental. It reads the same public files as the offline HTML and CLI. It never scans the host, network or private benchmark history. SQLite 3.37 or newer supports STRICT tables. The second release candidate uses schema 2. The third uses schema 3. The [current Pages export](https://dissidentai.github.io/SiliconFit/data/SiliconFit.sqlite) uses schema 3. Check `PRAGMA user_version` and the [matching SHA-256](https://dissidentai.github.io/SiliconFit/data/SHA256SUMS).

| Table | Contents |
| --- | --- |
| hardware | [Product records](systems.md) with nominal capacities, source link and upstream check flag. `upstream_checked` can refer to just a subset of fields. |
| models | [Registry records](models.md), source, revision where known, access flag and JSON lists of licenses and capabilities |
| variants | File-backed Ollama tags with their size and context labels, including aliases |
| predictions | Full digest, configuration and geometry for supported variants. These are inputs to the engine. |
| measurements | [Anonymized measurements](records.md) separated by collection and protocol. Full technical information in JSON details |
| gpu_summaries | Added in version 2. [Grouped external GPU reports](records.md#accelerator-groups) with median tok/s and optional MAD. Model, quantization and workload are in the matching provenance row. |
| phone_runs | Version 3. [Phone measurements by protocol](mobile-results.md) with requested backend. See JSON details for reporting window and settings. |
| cuda_profiles | Version 3. [Local LLM Advisor configurations](../research/gpu/README.md). Details include the GGUF filename, driver and thread count. |
| cuda_depths | Version 3. Mean throughput and standard deviation for prompt and decode at a measured cache depth. No estimates stored. |
| provenance | Collection sources, attribution, dates or revisions and reuse terms |

```sql
SELECT model, gpu, gpu_count, depth, decode_tps, decode_sd
FROM cuda_profiles JOIN cuda_depths ON id=profile_id
WHERE model='Llama 3.3 70B' ORDER BY depth;
SELECT protocol, os, requested_backend, count(*) FROM phone_runs
GROUP BY protocol, os, requested_backend;
SELECT kind, count(*) FROM hardware GROUP BY kind;
SELECT name, cpu, gpu, ram_gib, upstream_checked, source
FROM hardware WHERE kind='phone' AND name LIKE '%Pixel 9%';
SELECT m.name, v.tag, v.size_label, p.quant, p.weights_bytes
FROM variants v JOIN models m ON m.id=v.model_id
LEFT JOIN predictions p USING(tag) WHERE m.name='qwen3';
SELECT collection, protocol, model, cpu, gpu, backend, context, tokens_per_second, details
FROM measurements WHERE gpu IS NOT NULL;
```

NULL denotes an unknown value. Comparisons require matching model revision, workload, cache depth, runtime, backend and reporting statistic. Do not pool source studies. IDs are internal to a snapshot. Hardware labels do not identify people and cannot justify automatic joins to a particular SKU. Rare combinations may be recognizable. No raw client reports or personal prompts belong here. Community records require voluntary review under the [contribution policy](dataset.md).

The software license covers the generator. Retain [hardware attribution and CC BY-SA 4.0](systems.md), [external study CC BY 4.0](records.md), registry and model-specific terms, and the separate [Open Data terms](../data/README.md) when redistributing. The builder checks relational integrity, every count and the correspondence of all predictor pins to their directory prefixes before replacing its output. Use full digests for installation.
