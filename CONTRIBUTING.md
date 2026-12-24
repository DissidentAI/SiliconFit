# Contributing

Use a small branch from main. Start with an issue for changes to stored reports, the scientific method or distribution. Include the goal, trade-offs, local checks and a concise reproduction. Use English for code and docs. Add matching English and French strings for every user-facing feature.

1. Install Node.js 22.13+ and run `npm ci`.
2. Keep predictors pure and platform probes behind local adapters. Add fixtures for missing fields and error conditions.
3. Run `npm test`, `npm run build`, `npx tsx scripts/data.ts check`, then install Chromium with `npx playwright install --only-shell chromium` and run `npm run e2e`. Check narrow and wide layouts for visual changes.
4. Run formatting on changed files. Submit a focused PR, including source, license, version and retrieval details for any new metadata. Don't include weights, private scans, generated packages or machine identifiers.

Propose new catalogue entries through scripts/catalog-seeds.ts. Regenerate with `npx tsx scripts/catalog.ts` and inspect every revision, context, size and license change. Never relax validation to keep an outdated record.

Benchmarks follow the [manual review process](docs/dataset.md). No raw hardware reports, screenshots of private machines or personal prompts. Sharing reviewed technical JSON under CC0 is optional. Submitting code indicates that you can provide it under Apache-2.0.

Do not run heavy workloads in CI. Document untested hardware and distinguish physical runs from fixtures.
