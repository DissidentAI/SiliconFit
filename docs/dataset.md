# Contributing measurements

Participation is off by default. Running a benchmark only creates a local result. To share one, preview its dedicated Open Data export. Never send a hardware report, application log, conversation or the local measurement store. The [Data Card](../data/README.md) describes exactly which readings appear, the privacy limitations and the reuse terms.

Only publish a reviewed record if you own the right to share it, accept [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) for that record and are comfortable revealing your GitHub contribution identity. The project collects no payment or access credentials for this process. You can keep any export entirely local.

## Volunteer workflow

1. Run a supported local Ollama model from the catalogue. Use Standard for repeat measurements. Close competing workloads and record only a completed test.
2. Preview the export in the application or run `siliconfit export-benchmark --index 0` for the most recent measurement. Verify every value, including the UTC date, hardware labels and public model revision. If a label is wrong, keep the result private and report a detection bug without posting system details.
3. For public contribution, submit a pull request adding just the reviewed entry to [data/benchmarks.json](../data/benchmarks.json). Include the statement “I measured this run, reviewed the exported fields and release this record under CC0 1.0.” Avoid personal details, raw logs and screenshots. GitHub is public from submission time, even before review.
4. Maintainers validate and review the proposed row. There is no automatic merge, upload endpoint or background transmission.

## Offline tooling

After `npm ci`, run from the repository root. Use the locked, local TypeScript runner.

```sh
npx --no-install tsx scripts/data.ts check
npx --no-install tsx scripts/data.ts review /path/to/reviewed-entry.json
npx --no-install tsx scripts/data.ts export build/open-data-v1
```

The review command accepts a regular JSON file up to 16 KiB. It prints only a validated, normalized object and leaves the dataset untouched. Export requires an existing parent and a new destination directory. It creates a [Hugging Face dataset card](https://huggingface.co/docs/hub/datasets-cards), [split configuration](https://huggingface.co/docs/hub/datasets-manual-configuration), JSONL and schema. Do not publish an empty export. Dataset hosting and publication require separate maintainer action. No Hub token is used by these tools.

To produce a local Parquet derivative of a **nonempty** export with [DuckDB](https://duckdb.org/docs/stable/data/parquet/overview), run the following SQL inside the export directory. Confirm that types were inferred correctly, particularly columns containing only null values. The canonical formats remain JSON and JSONL.

```sql
COPY (
  SELECT * FROM read_json_auto('benchmarks.jsonl', format='newline_delimited', sample_size=-1)
) TO 'benchmarks.parquet' (FORMAT PARQUET);
```

## Review checklist

- Review the diff as data. A measurement contribution must never change scripts, workflows, catalogue, archive or validator. Use trusted code from the base branch to inspect any candidate file.
- Verify explicit contributor consent and CC0 dedication. Do not merge private labels, unverifiable sources, invented records, aliases or raw traces.
- Validate syntax with [JSON Schema 2020-12](../schemas/benchmark-v1.schema.json) and enforce the stronger [runtime checks](../src/data/validation.ts). The schema alone cannot enforce catalogue membership, normalized labels, sample alignment, summary statistics, time consistency or duplicate detection.
- A complete record must match a known public tag, quantization and manifest digest. If a catalogue revision changes, preserve affected old pins only after confirming their provenance in a previously reviewed version. Maintain `data/archive.json` as a separate array of objects with exactly `id`, `digest` and `quant`. The catalogue and archive are privileged allowlists. Do not accept changes to either in data-only contributions.
- Recompute median, median absolute deviation and approximate board energy from the rounded arrays. Check token bounds, duration consistency, storage precision, date and coherence of memory labels. A median above 3,000 tokens/s, dispersion above half the median or any sample outside a factor of five of the median blocks ingestion. These conservative thresholds may exclude valid measurements. Investigate and rerun rather than altering the measurements.
- Exact duplicates use the workload group, hardware description, backend, decode samples and wall times. Changing date or aggregate fields cannot turn a duplicate into a new run. Also check for suspicious near duplicates, implausible readings and inconsistent sample counts. Automatic checks cannot establish authenticity.
- Persist only canonical, two-space-indented JSON with a trailing newline. Require a green validation run and a maintainer review. Re-examine comparable groups after merging. Correct inaccurate rows through a reviewed change linked to their source.
- Keep incompatible protocols in separate groups. Bump the protocol when the timed workload or sampling semantics change. For structural changes, create a new schema version, migration notes and tests. The current schema can be regenerated with `npx --no-install tsx scripts/data.ts schema` after review.
