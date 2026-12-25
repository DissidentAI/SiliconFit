# Offline hardware reference

The Hardware Lab uses the same records as the SQLite hardware table. It can look up components without sending a search query, a hardware fingerprint or a model name to a server. A user who follows a source link leaves SiliconFit. The reference contains product configurations. No readings from user devices enter it.

For multiword searches containing digits, a phrase such as `iPhone 16` is matched against a product name or a CPU or GPU label first. This avoids pulling in an earlier phone just because its processor name contains A16. If no phrase matches the chosen category and manufacturer, all words can match across different fields. For example, try `iPhone A16` to find a device by chip or `Apple 2024` to select a vendor and year.

## Snapshot and scope

[Data from TechAPI](https://github.com/GetTechAPI/TechAPI), [release data-2026.12.20](https://github.com/GetTechAPI/TechAPI/tree/f0e2f7b929b072947b2dbc60798a2178ab6bba63/data), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). SiliconFit filters, normalizes, joins, deduplicates and corrects these data. The adapted hardware data remain under [the same license](../src/data/techapi/LICENSE.md), including when exported in SQLite. Preserve attribution and license information, indicate changes and use the same license for distributed adaptations of these data. The application code is Apache-2.0.

This snapshot contains **21,350 reference records**. The counts include variants and legacy products. The upstream API can change after this snapshot. A record's source URL opens its live TechAPI JSON, which contains the upstream citations.

| Collection | Included | Distinct vendors | Checked by TechAPI | Useful coverage |
| --- | ---: | ---: | ---: | --- |
| CPUs | 6,437 | 20 | 6,130 | 5,186 core counts, 4,918 thread counts |
| GPUs | 2,864 | 11 | 2,150 | 1,320 dedicated memory sizes, 1,262 bandwidths |
| SoCs | 1,449 | 19 | 724 | 672 core counts, 1,108 GPU names |
| Smartphones | 8,308 | 86 | 3,675 | 8,308 SoC and RAM pairs, 6,785 core counts |
| Laptops | 1,843 | 25 | 177 | 1,843 CPU and RAM pairs, 1,788 GPU names |
| Tablets | 449 | 39 | 56 | 449 SoC and RAM pairs, 439 GPU names |

TechAPI marks a record as checked when two or more fields agree with its cited source and none conflicts. The `verified` flag in [the typed directory](../src/data/systems.ts) retains this upstream signal. It does not establish that every specification, regional variant or joined SoC was checked. The directory includes unchecked records. Confirm memory size, chip variant and capabilities on the target device before making a purchasing or installation decision.

The source's entire CPU, GPU and SoC collections are included. Coverage has gaps, particularly in mobile variants, older chips, integrated graphics, boards with several memory options, desktop systems sold as a unit, and region-specific laptops. CPU, GPU and SoC names may overlap with products sold under several names. An unlisted machine can still be simulated by editing the components and budgets manually.

## Technical interpretation

- **Memory.** The upstream capacity label in GB is interpreted as nominal GiB for RAM and VRAM simulation. Actual available memory can be smaller. No free-memory value, driver, API, backend, system power or thermal limit comes from the directory. A model fitting in nominal RAM may exceed a phone's per-app memory limit.
- **GPU memory.** Imported dedicated capacities require integer sizes of at least one GiB with a GDDR or HBM label. Suppress contradictory label sizes, known shared-memory configurations such as MI300A and Jetson, and ambiguous aggregate configurations such as Superchips. Other layouts remain unknown. No SoC, phone or tablet receives a second VRAM budget. The memory technology string alone cannot establish whether memory is dedicated.
- **Performance.** Bandwidth is the nominal peak in decimal GB/s. GPU compute, where present, is peak FP32 TFLOPS. These are specifications for hypothetical configurations. Effective bandwidth, thermals, kernel support, OS memory pressure and transfer overhead can change the result substantially. No throughput claim is derived from CPU name, vendor or core count alone.
- **CPU and SoC.** Physical cores and threads stay distinct. SoC core counts come from an explicit count or the sum of reported performance and efficiency core counts when both exist. Mobile records join to SoCs using exact upstream identifiers. A SoC name can cover multiple enabled core counts. Apple A-series GPU labels omit ambiguous core counts.
- **Portables.** Laptop rows need a CPU and at least 2 GiB RAM. Tablet and phone rows require a 2015 or later release, 2–64 GiB RAM, an explicit SoC reference and a recognized Android, iOS or iPadOS family. OS labels reflect source listings and may differ from a current installation. The importer skips long carrier descriptions, contradictory release years and selected misclassifications. It collapses storage-only differences where recognizable, prioritizes checked records and retains distinct RAM and SoC options. Cross-source errors and near duplicates can remain.

## Phone memory variants

A checked record can cover just one RAM option. The importer also retains **622 additional variants across 616 product names and 31 vendors**. Each matches a checked Android record by normalized product name and exact upstream SoC ID, with release dates at most one year apart. Distinct source listings must agree on the additional RAM size unless the manufacturer documents it. Each extra variant keeps its upstream unchecked flag.

The [variant evidence](../src/data/techapi/variants.json) is keyed by the selected TechAPI smartphone slug. Its `anchor` is the corresponding checked configuration. The `records` array identifies one upstream listing per named source dataset for that variant. To inspect a record, substitute its slug in `https://gettechapi.github.io/TechAPI/v1/smartphones/<slug>/index.json` and check the `variant.source_dataset` field. Named datasets can draw from the same original publication. Multiple listings improve coverage but cannot prove accuracy.

Of these additional profiles, 619 have at least two named datasets and four have manufacturer references, with one profile meeting both conditions. See [OnePlus 12](https://www.oneplus.com/ca_en/12/specs), [OnePlus 13](https://www.oneplus.com/global/13/specs), [OnePlus 15](https://www.oneplus.com/us/15/specs) and [ASUS ROG Phone 9 Pro](https://rog.asus.com/phones/rog-phone-9-pro/spec/). The chosen profile represents a memory option. Availability can vary by country, carrier and storage tier.

## Supplemental manufacturer references

The importer uses the following manufacturer specifications for selected bandwidth fields. Rates on boards with the same base name can differ. Check the form factor.

- [AMD Instinct MI250 and MI250X](https://instinct.docs.amd.com/projects/system-acceptance/en/latest/gpus/mi250.html) expose two graphics compute dies (GCDs) through ROCm. Each entry marked `(1 GCD)` models a single visible device, 64 GiB and 1,600 GB/s. The full module has two devices. Configure them separately. The importer omits the module-wide FP32 rate.
- [Intel Arc Pro B65](https://www.intel.com/content/www/us/en/products/sku/245796/intel-arc-pro-b65-graphics/specifications.html) and [B70](https://www.intel.com/content/www/us/en/products/sku/245797/intel-arc-pro-b70-graphics/specifications.html) use 32 GB GDDR6 with 608 GB/s. Intel also specifies peak bandwidth for [Data Center GPU Max 1100](https://www.intel.com/content/www/us/en/products/sku/232876/intel-data-center-gpu-max-1100/specifications.html) and [1550](https://www.intel.com/content/www/us/en/products/sku/232873/intel-data-center-gpu-max-1550/specifications.html).
- [NVIDIA professional laptop GPUs](https://www.nvidia.com/en-us/products/workstations/professional-laptops/compare/) document the mobile RTX 500 through 5000 Ada memory configurations and RTX PRO 500 and 1000 Blackwell peak bandwidths. Desktop and server editions can have different specifications.
- [RTX PRO 5000 Blackwell](https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-5000/) comes in 48 and 72 GB configurations. The directory currently lists the 72 GB configuration. [RTX PRO 6000 Workstation](https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-6000/) and [Max-Q](https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-6000-max-q/) have 1,792 GB/s, while the [Server Edition](https://www.nvidia.com/en-us/data-center/rtx-pro-6000-blackwell-server-edition/) specifies 1,597 GB/s.
- Other bandwidth sources include the [NVIDIA V100S datasheet](https://images.nvidia.com/content/technologies/volta/pdf/volta-v100-datasheet.pdf), [AMD Radeon Pro VII guide](https://www.amd.com/content/dam/amd/en/documents/partner-hub/radeon-pro/amd-radeon-pro-w6000-series-sales-guide.pdf) and [AMD Instinct MI100](https://www.amd.com/en/products/accelerators/instinct/mi100.html).
- [NVIDIA GeForce RTX 50 series](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/) lists the desktop RTX 5080 at 960 GB/s. The laptop entry stays separate.
- [AMD Radeon specifications](https://www.amd.com/en/products/specifications/graphics.html) and the [RX 9000 guide](https://www.amd.com/content/dam/amd/en/documents/partner-hub/radeon/radeon-rx-9000-series-quick-reference-guide-non-competitive.pdf) give 640 GB/s for the desktop RX 9070 and 9070 XT, and 320 GB/s for the RX 9060 XT 16 GB.
- [A100 datasheet](https://www.nvidia.com/content/dam/en-zz/Solutions/Data-Center/a100/pdf/nvidia-a100-datasheet-us-nvidia-1758950-r4-web.pdf), [H100 specifications](https://www.nvidia.com/en-au/data-center/h100/) and [H200 specifications](https://www.nvidia.com/en-us/data-center/h200/) supply variant-specific rates. The generic H100 entries omit ambiguous bandwidth.
- Apple publishes unified-memory rates for [M1 Pro and Max](https://www.apple.com/newsroom/2021/10/introducing-m1-pro-and-m1-max-the-most-powerful-chips-apple-has-ever-built/), [M1 Ultra](https://support.apple.com/en-us/111900), [M2 and M3](https://www.apple.com/mac/compare/?modelList=MacBook-Air-M2%2CMacBook-Pro-14-M3%2CMacBook-Air-M3-15), [M2 Pro and Max](https://www.apple.com/newsroom/2023/01/apple-unveils-m2-pro-and-m2-max-next-generation-chips-for-next-level-workflows/), [M2 Ultra](https://www.apple.com/uk/newsroom/2023/06/apple-introduces-m2-ultra/), [M3 Pro and Max](https://support.apple.com/en-us/117736) and [M3 Ultra](https://support.apple.com/en-gb/122211).
- Further Apple rates come from [M4 and M5](https://www.apple.com/mac/compare/?modelList=MacBook-Air-M4%2CMacBook-Air-M4-15%2CMacBook-Pro-14-M5), [M4 Pro and Max](https://support.apple.com/en-us/121553), [M5 Pro and Max](https://support.apple.com/en-us/148301) and [M5 Ultra and M6](https://www.apple.com/newsroom/2026/08/apple-introduces-m6-and-m5-ultra-for-a-big-leap-in-performance-and-ai-compute/). The standalone SoC rows describe the peak configuration. The importer leaves bandwidth blank for laptops whose M3 Max, M4 Max or M5 Max GPU bin is ambiguous.

## Reproduction and updates

The application reads the committed tables locally. Only the maintainer's import commands contact [the bulk API](https://gettechapi.github.io/TechAPI/v1/index.json). These requests are for public specifications and use no credentials. Allow roughly 200 MB of uncompressed input across the collections. No weights are downloaded.

```sh
# Reproduce the current snapshot against the live API without writing files.
python3 scripts/systems.py --check

# To prepare a candidate update in a clean checkout, run the following.
python3 scripts/systems.py --refresh
node --import tsx --test tests/systems.test.ts
npm run check
```

The [source manifest](../src/data/techapi/sources.json) records SHA-256 for the uncompressed inputs relative to the v1 root. The static API follows the latest release, so a later release can make `--check` report a difference. A maintainer with archived bulk files can add `--cache PATH` to either command. Save each uncompressed API response as a gzip file under its manifest key, replacing each slash with a hyphen and appending `.gz`.

The generator uses only Python 3.10+ standard libraries. It validates bulk counts, identifiers, sizes, schema, version stability and minimum coverage before replacing generated files. Review the diff, vendor overrides, duplicates, quality counts and attribution before committing. A failed import should never be deployed. Generated JSON contains arrays of pipe-delimited strings with a shared prefix of collection, slug, vendor, display name, year and upstream check flag. The remaining fields depend on category. Use the typed loader or the SQLite export for analysis.
