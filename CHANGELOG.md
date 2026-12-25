# Changelog

## Additional web research · 2026-12-25

- Add a separate hosted Metal smoke test with raw timing and placement evidence. Archive JSON schema 3 adds the Metal series.
- Flag browser trials with outlying rates even if the median absolute deviation is small.
- Match Android CPU results within each randomized session. Expose both primary and follow-up comparisons.
- Withhold all large-model timings on each GPU product and audit transfer from two small Qwen runs. Publish errors, baselines and abstentions for both depths.

## 1.0.0-rc.3 · 2026-12-25

- Run voluntary browser inference on an exact local or downloaded Stories260K fixture, check all generated IDs against llama.cpp, distinguish fallback adapters and export timings locally.
- Expand to 369 pinned model variants and 21,350 hardware profiles, including 8,308 phone configurations.
- Publish SQLite schema 3 with separate tables for 290 phone measurements and 634 CUDA measurements. Add source attribution and filters to the bilingual offline interface.
- Replay [a held-out cache depth](research/gpu/README.md) using two observed endpoints on the same model and machine. Avoid extrapolation after a failed long-depth stress test.

## Web and open research · 2026-12-25

- Add all five [verified release probes](docs/rc-validation.md) with the available anonymous hardware fields. Flag high variability in CPU measurements and handle missing browser bit width conservatively.
- Index all 21 series from two hosted CPU cache-depth studies, including missed forecasts in the separate research reports.
- Add filters for platform architecture, release, logical CPU count, inference threads and generated tokens. Preserve unknown prefill speeds in the v2 study export.

## 1.0.0-rc.2 · 2026-12-25

- Offer local GPU lookup from a browser renderer label with explicit product selection.
- Add privacy-filtered GPU summaries and the latest SQLite v2 snapshot to Pages.
- Validate the mounted DMG against the signed staged application. Run inference on the same signed bytes.

## 1.0.0-rc.1 · internal, unpublished

The first candidate was withheld after the mounted Mac application failed a digest comparison against the pre-bundle executable.

- Add opt-in browser signals with manual confirmation of memory and simulator limits for phones.
- Include 20,728 hardware records, the Ollama and selected Hub directories, and 127 pinned variants.
- Provide a public SQLite export with provenance and separate sources for QA, third-party and voluntary measurements.
- Search hardware and model catalogs from the CLI and filter anonymous configurations offline.
- Check Chromium, WebKit, Firefox and the packaged desktop artifacts. Physical GPU and calibration validation remain open.

## 0.2.0-beta.1 · 2026-12-24

- Added the pinned 88 MB SmolLM2 135M Q2_K variant. Published a reproducible seven-series CPU study in the web app with JSON download, a forecast and sample timings.
- Validate actual Ollama model identity, context, timing and device placement. Check llama-bench settings across both workloads and guard against a changing file.
- Separate reserved context from mean KV occupancy with Hardware Lab and `--occupied`. Add `history`, runtime and tuning filters, stability screening and chronological replay.
- Respect nested Linux cgroup memory limits and CPU affinity, Windows ARM emulation, graphics visibility and Metal profiler fields.
- Added hosted native tests and a release gate that runs pinned llama.cpp inference through the packaged launchers. Added a portable offline HTML file and per-platform evidence.
- See [beta scope](docs/beta-validation.md) and [external evaluation](research/engine-evaluation.md) before interpreting rates. GPU inference remains unverified on physical systems. Windows is unsigned and macOS is ad hoc signed without notarization.

## 0.1.0-alpha.1 · 2026-12-24

- Initial public alpha of the TypeScript engine, bilingual simulator, Desktop launcher and CLI.
- Added curated Ollama manifests, context and KV budgets, task ranking, comparison and energy scenarios.
- Added local Ollama installs and chat, Ollama and llama-bench measurements, experimental CPU calibration and private history.
- Added versioned opt-in contribution previews, manual review tools and a protocol-separated leaderboard.
- No global accuracy guarantee or signed stable binaries. See [validation](docs/validation.md) and [roadmap](ROADMAP.md).
