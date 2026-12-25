# Architecture and release gates

The static app and local UI share React, Vite and a portable TypeScript core. A native Node executable opens a loopback-only UI in the default browser and doubles as the CLI. The web build never probes localhost. The compiled app embeds that same build, so it can start offline without a JS runtime installed. Native measurements and user confirmations are separate from the browser simulator.

[Node single executables](https://nodejs.org/api/single-executable-applications.html) allow the same numeric code on every client. We use Node 26 for packaging and esbuild for the single entry. [Tauri](https://tauri.app/start/prerequisites/) offers valuable OS integration but adds a Rust toolchain and platform webview dependencies. No additional process or WASM ABI is needed here. Versioned JSON files are easy to inspect at this volume. The indexed SQLite export serves offline research and data joins. The app keeps public registries separate from the private history and reads its embedded copies directly. The [Pages build](https://vite.dev/guide/static-deploy) uses relative assets and fragment routes.

Implementation order and gates

1. Audit sources, permissions, privacy boundaries and existing repository. Lock the client contracts.
2. Probe devices and validate a curated registry. Unknown readings stay nullable.
3. Budget memory, bound rates, rank by goal and compare scenarios using the same code.
4. Gate downloads and workloads in local clients, preserve raw technical counters.
5. Calibrate locally, never substitute static samples for real runs.
6. Ship responsive English and French views, CLI, docs and immutable build artifacts.
7. Review voluntary data offline and index comparable measurements only.
8. Test synthetic edge cases, real scans, browser parity and release smoke tests. Physical backend coverage and independent calibration validation remain stable-release gates.

## UI system

Near-white paper, black Inter headings, tabular readings, warm gray rules, vermilion for actions and segmented meters. A persistent rail becomes a drawer. The Overview pairs one technical copper illustration with the configuration and one selectable recommendation table. Details expose assumptions, expert controls and provenance on demand. The calculator starts with an explicitly simulated machine on the web. Desktop starts from a scan. No measurements are seeded in user history or Open Data. The web benchmark view separately presents measured developer fixtures with reproduction notes.
