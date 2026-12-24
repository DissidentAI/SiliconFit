# Changelog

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
