"""Build SiliconFit's offline CC BY-SA hardware tables from TechAPI v1 bulk files.

Run with --check to reproduce without writes. Use --refresh to review a new snapshot.
Only Python's standard library is needed. See docs/systems.md.
"""

import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import re
import tempfile
import time
import unicodedata
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DESTINATION = ROOT / "src/data/techapi"
API = "https://gettechapi.github.io/TechAPI/v1/"
MAX_SIZE = 48 * 1024 * 1024
# Published memory bandwidth differs from TechAPI or fills a missing field.
# See docs/systems.md for manufacturer references.
CORRECTIONS = {
    "geforce-rtx-5080": 960,
    "radeon-rx-9070": 640,
    "radeon-rx-9070-xt": 640,
    "radeon-rx-9060-xt-16-gb": 320,
    "h100-sxm5-80-gb": 3350, "h100-nvl-94-gb": 3900,
    "h200": 4800, "h200-gpu-accelerator": 4800, "h200-nvl": 4800,
    "h200-sxm-141-gb": 4800, "a100-pcie-40-gb": 1555, "a100-pcie-80-gb": 1935,
    "a100-sxm4-40-gb": 1555, "a100-sxm4-80-gb": 2039,
}
# Peak unified memory bandwidth (GB/s) for the SoC configuration in the record.
# Avoid applying the maximum to laptops that may use a lower-bandwidth bin.
UNIFIED = {
    "apple-m1-pro": 200, "apple-m1-max": 400, "apple-m1-ultra": 800,
    "apple-m2": 100, "apple-m2-pro": 200, "apple-m2-max": 400, "apple-m2-ultra": 800,
    "apple-m3": 100, "apple-m3-pro": 150, "apple-m3-max": 400, "apple-m3-ultra": 819,
    "apple-m4": 120, "apple-m4-pro": 273, "apple-m4-max": 546,
    "apple-m5": 153, "apple-m5-pro": 307, "apple-m5-max": 614, "apple-m5-ultra": 1200,
    "apple-m6": 170,
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def clean(value):
    if value is None:
        return ""
    if isinstance(value, (int, float)):
        require(0 < value <= 100000, "Out of range: " + str(value))
        return str(int(value)) if int(value) == value else str(value)
    value = "".join(c for c in value if unicodedata.category(c) not in {"Cc", "Cf"})
    value = " ".join(value.split()).replace("|", "/")
    require(len(value) <= 200 and not re.search("[<>]", value), "Invalid label: " + value)
    if value.lower() in ("none", "n/a", "unknown", "unknown mobile gpu", "no", "—n/a"):
        return ""
    return value


def brand_name(row):
    vendor = (row.get("brand") or row["manufacturer"])["name"]
    name = row["name"]
    if not name.casefold().startswith(vendor.split()[0].casefold() + " "):
        name = vendor + " " + name
    return vendor, name


def year(row):
    return int(row["release_date"][:4]) if row["release_date"] else None


def make_line(kind, row, name, *details):
    require(re.fullmatch("[a-z0-9-]+", row["slug"]), "Invalid slug")
    vendor, _ = brand_name(row)
    fields = [kind, row["slug"], vendor, name, year(row), "1" if row["verified"] else "0", *details]
    return "|".join(map(clean, fields)).rstrip("|")


def gpu(row):
    vram, tech = row["memory_gb"], row["memory_type"]
    # Unknown layout, shared DRAM, aggregate boards, APUs and inconsistent labels
    # must not grant a dedicated memory budget.
    size = re.search(r"\b(\d+)\s*GB\b", row["name"], re.I)
    uncertain = (
        not tech or not tech.startswith(("GDDR", "HBM"))
        or not vram or vram < 1 or vram != int(vram)
        or (size and int(size[1]) != vram)
        or re.search(r"MI300A|Superchip|Subsystem|Jetson|\bX2\b|\bDuo\b|\bAPU\b", row["name"], re.I)
    )
    bandwidth = CORRECTIONS.get(row["slug"], row["memory_bandwidth_gbps"])
    if row["slug"] in {"h100", "h100-gpu-accelerator"}:
        # Generic entries can describe different board variants.
        bandwidth = None
    return (
        None if uncertain else vram, None if uncertain else bandwidth,
        row["fp32_tflops"] or None, tech, row["architecture"], row["segment"],
    )


def chip(row):
    cpu = row["cpu_config"]
    cores = cpu.get("core_count")
    if not cores and all(type(cpu.get(k)) is int for k in ("performance", "efficiency")):
        cores = cpu["performance"] + cpu["efficiency"]
    gpu_name = row["gpu_name"]
    if gpu_name and row["manufacturer"]["slug"] == "apple":
        # An A-series SoC can ship with different enabled GPU core counts.
        gpu_name = re.sub(r"Apple GPU \(.*?\)", "Apple GPU", gpu_name)
    return cores, gpu_name, cpu.get("architecture"), UNIFIED.get(row["slug"])


def operating_system(row):
    os = row["os"] or ""
    for label, regex in [
        ("Android", r"(Google )?Android\b"), ("iOS", r"(Apple )?iOS\b"),
        ("iPadOS", r"(Apple )?iPadOS\b"), ("macOS", r"Mac(OS| OS)?\b"),
        ("Linux", r"Linux\b"), ("Windows", r"(Microsoft )?Windows\b"),
        ("ChromeOS", r"Chrome( OS)?\b"),
    ]:
        if re.match(regex, os, re.I):
            return label
    return None


def mobile(rows, socs, category):
    # Keep one reference per distinct configuration and prefer the upstream
    # source-checked variants over conflicting unverified alternatives.
    candidates = {}
    for row in rows:
        ram, soc = row["ram_gb"], (row["soc"] or {}).get("slug")
        os = operating_system(row)
        if (not ram or not 2 <= ram <= 64 or not soc or soc not in socs
                or (year(row) or 0) < 2015 or len(row["name"]) > 56
                or os not in {"iOS", "Android", "iPadOS"}
                or re.search(r"TD-LTE|Dual SIM|Single SIM|\bLTE [A-Z]{2}\b", row["name"])):
            continue
        vendor, name = brand_name(row)
        if category == "smartphones" and re.search(r"iPad|Tablet|Galaxy Tab", name):
            continue
        if category == "tablets" and re.search(r"Fold|Razr", name):
            continue
        label_year = re.search(r"\((20[0-9]{2})\)", name)
        if label_year and int(label_year[1]) != year(row):
            continue
        if vendor == "Apple" and not row["verified"]:
            # Suppress inconsistent iPad and iPhone variants with implausible chip dates.
            chip_year = year(socs[soc])
            gap = 2 if f"({socs[soc]['name'].removeprefix('Apple ')})" in name else 1
            if (not chip_year or not 0 <= year(row) - chip_year <= gap
                    or (category == "smartphones" and year(row) != chip_year)):
                continue
        name = re.sub(r"\s*\(\d+\s*[GT]B[^)]*\)$", "", name, flags=re.I)
        name = re.sub(r" (?:[0-9]+[GT]B|UW)$", "", name, flags=re.I)
        if vendor == "Google" and "Pixel" in name:
            if re.search(r"Pixel (?:[789]|1\d|Fold)", name) and soc == "google-tensor":
                continue
            if re.search(r"Pixel (?:[6-9]|1\d)", name):
                name = name.removesuffix(" 5G")
        key = name.casefold()
        if key not in candidates or row["verified"] > candidates[key][0]:
            candidates[key] = (row["verified"], {})
        checked, variants = candidates[key]
        if checked != row["verified"]:
            continue
        profile = (soc, ram)
        if profile not in variants or len(row["slug"]) < len(variants[profile][0]["slug"]):
            variants[profile] = row, name
    for _, group in candidates.values():
        for (soc, ram), (row, name) in group.items():
            yield make_line(category, row, name, ram, operating_system(row), soc)


def laptops(rows, cpus):
    seen = set()
    for row in sorted(rows, key=lambda r: (not r["verified"], len(r["slug"]))):
        if not (row["ram_gb"] and 2 <= row["ram_gb"] <= 1024 and row["cpu_name"]):
            continue
        cpu = cpus.get((row["cpu"] or {}).get("slug"), {})
        processor = cpu.get("name", row["cpu_name"])
        graphics = re.sub(r"<U\+039C>", "M", row["gpu_name"] or "")
        graphics = re.sub(r"\b(Iris Xe|Integrated Graphics|RTX|GTX|UHD|Arc|Radeon) \1\b",
                          r"\1", graphics).replace("Apple Apple GPU Apple ", "Apple ")
        _, name = brand_name(row)
        name = re.sub(r"\b(Max|Pro)\1\b", r"\1", name)
        if " / " in name:
            name = re.sub(r" \([^()]+ / [^()]+\)$", "", name)
        key = (name.casefold(), processor, graphics, row["ram_gb"])
        if key not in seen and len(processor) <= 155:
            seen.add(key)
            yield make_line("laptops", row, name, row["ram_gb"], operating_system(row),
                            processor, graphics, cpu.get("cores"), cpu.get("threads"))


def build(read):
    version = read("index.json")["data_version"]
    require(re.fullmatch(r"data-\d{4}\.\d{2}\.\d{2}", version), "Unexpected release")
    sources = {}
    for kind in ["socs", "cpus", "gpus", "laptops", "tablets"]:
        raw = read(f"{kind}/all.json")
        require(raw["count"] == len(raw["results"]), "Partial " + kind)
        sources[kind] = {row["slug"]: row for row in raw["results"]}
        require(len(sources[kind]) == raw["count"], "Duplicate upstream slug")
    output = []
    for kind in ["socs", "cpus", "gpus"]:
        for row in sources[kind].values():
            if kind == "cpus":
                details = [row[k] for k in [
                    "cores", "threads", "architecture", "socket", "segment", "integrated_graphics"]]
            elif kind == "gpus":
                details = gpu(row)
            else:
                details = chip(row)
            output.append(make_line(kind, row, brand_name(row)[1], *details))
    output.extend(laptops(sources["laptops"].values(), sources["cpus"]))
    output.extend(mobile(sources["tablets"].values(), sources["socs"], "tablets"))
    # The full smartphone data is distributed in one bulk file per brand.
    index = read("smartphones/search.json")
    require(index["fields"][:7] == ["slug", "name", "brand", "year", "base_model_slug", "soc", "ram_gb"],
            "Unexpected smartphone search schema")
    manifest = read("smartphones/all/index.json")
    counts = {item["key"]: item["count"] for item in manifest["parts"]}
    require(sum(counts.values()) == len(index["rows"]) == manifest["count"], "Phone count mismatch")
    brands = {r[2] for r in index["rows"] if r[5] and (r[6] or 0) >= 2
              and len(r[1]) <= 56 and (r[3] or 0) >= 2015}
    for brand in sorted(brands):
        require(re.fullmatch("[a-z0-9-]+", brand), "Invalid brand")
        bulk = read(f"smartphones/all/{brand}.json")
        require(len(bulk["results"]) == counts[brand], "Incomplete phone catalog for " + brand)
        output.extend(mobile(bulk["results"], sources["socs"], "smartphones"))
    totals = Counter(line.partition("|")[0] for line in output)
    for kind, minimum in {"cpus": 6000, "gpus": 2700, "socs": 1400, "smartphones": 4500,
                          "laptops": 1200, "tablets": 200}.items():
        require(totals[kind] >= minimum, "Unexpected drop in " + kind)
    require(len({tuple(line.split("|")[:2]) for line in output}) == len(output), "Duplicate record")
    # Sort consistently, placing chip references before mobile devices.
    def sort_key(line):
        kind, _, vendor, name, year, checked, *_ = line.split("|")
        return (kind != "socs", kind, -int(checked), -int(year or 0), vendor, len(name), name)
    print(version, totals, "total", len(output))
    return version, sorted(output, key=sort_key)


def encode(version, rows):
    blocks = [[]]
    length = 0
    for row in rows:
        encoded = json.dumps(row, ensure_ascii=False)
        size = len(encoded.encode()) + 2
        if size + length > 220000:
            blocks.append([])
            length = 0
        blocks[-1].append(encoded)
        length += size
    chunks = {f"parts-{i:02}.json": "[\n" + ",\n".join(block) + "\n]\n"
              for i, block in enumerate(blocks)}
    imports = [f"import table{i} from './{filename}'" for i, filename in enumerate(chunks)]
    chunks["index.ts"] = "\n".join(imports + [
        "", f"export const systemsVersion = '{version}'",
        "export const tables: string[][] = [",
        *(f"  table{i}," for i in range(len(blocks))), "]", "",
    ])
    return chunks


def fetch(path):
    for attempt in range(3):
        try:
            request = Request(API + path, headers={"Accept-Encoding": "gzip"})
            with urlopen(request, timeout=45) as response:
                require(response.url == API + path, "Unexpected redirect")
                stream = (gzip.GzipFile(fileobj=response) if response.getheader("Content-Encoding") == "gzip"
                          else response)
                data = stream.read(MAX_SIZE + 1)
                require(len(data) <= MAX_SIZE, "Oversize source file")
                return data
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="Rebuild in memory, matching all hashes")
    mode.add_argument("--refresh", action="store_true", help="Generate a candidate for maintainer review")
    parser.add_argument("--cache", type=Path, help="Use an existing local .json.gz bulk snapshot")
    args = parser.parse_args()
    hashes = {}

    def read(path):
        raw = gzip.decompress((args.cache / (path.replace("/", "-") + ".gz")).read_bytes()) if args.cache else fetch(path)
        hashes[path] = hashlib.sha256(raw).hexdigest()
        return json.loads(raw)

    version, rows = build(read)
    if not args.cache:
        require(version == json.loads(fetch("index.json"))["data_version"], "Upstream changed, retry")
    files = encode(version, rows)
    files["sources.json"] = json.dumps(hashes, indent=2, sort_keys=True) + "\n"
    obsolete = {path.name for path in DESTINATION.glob("parts-*.json")} - set(files)
    if args.check:
        require(not obsolete, "Stale parts")
        for name, text in files.items():
            require((DESTINATION / name).read_text(encoding="utf8") == text, "Mismatch in " + name)
        return
    # Complete all downloads, checks and writes before touching the committed files.
    with tempfile.TemporaryDirectory(dir=DESTINATION) as temp:
        for name, text in files.items():
            (Path(temp) / name).write_bytes(text.encode())
        for name in files:
            (Path(temp) / name).replace(DESTINATION / name)
        for name in obsolete:
            (DESTINATION / name).unlink()


if __name__ == "__main__":
    main()
