"""Aggregate a reviewed public revision. No contributor or URL fields enter the output."""
from collections import defaultdict
from pathlib import Path
from statistics import median
import argparse
import hashlib
import json
import math
import re
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
REV = "2c2c78305f0ca2b94c7a934c8ac1dbf4bc5827c3"
SHA = "b348e6eb1d8f470627b48b48652b51f8ab34511f0f01f9b2e083afe3aada3959"
REPO = "https://huggingface.co/datasets/localai4/localai-hardware-dataset"
META = {
    "credit": "localai.computer (2026), Local AI Hardware Dataset, and llama.cpp forum contributors",
    "license": "https://creativecommons.org/licenses/by/4.0/",
    "citation": REPO + "/tree/" + REV,
    "sources": "https://github.com/ggml-org/llama.cpp/discussions/",
    "changes": "Selected repeated workloads and aggregated per contributor and group. Contributor credits and original source links remain in the cited dataset.",
    "model": "Llama 2 7B", "quant": "Q4_0", "runtime": "llama.cpp", "prompt": 512, "generated": 128,
}
GPUS = {
    "amd-ryzen-ai-max-plus-395": "AMD Ryzen AI Max+ 395",
    "radeon-780m": "Radeon 780M",
    "radeon-890m": "Radeon 890M",
    **{x.lower().replace(" ", "-"): x for x in (
        "RTX 3090", "RTX 4060 Laptop", "RTX 5070 Ti", "RTX 5080", "RTX 5090",
        "RX 5700 XT", "RX 6600", "RX 6600 XT", "RX 6650 XT", "RX 6750 XT", "RX 7600 XT",
        "RX 7800 XT", "RX 7900 XT", "RX 7900 XTX", "RX 9070", "RX 9070 XT",
    )},
}


def grouped(records):
    groups = defaultdict(list)
    for row in records:
        if (row["runtime"] != "llama.cpp" or row["modelSlug"] != "meta-llama-llama-2-7b-hf"
                or row["quant"] != "Q4_0" or row["generatedTokens"] != 128 or row["promptTokens"] != 512
                or not row["author"] or row["backend"] not in ("CUDA", "Vulkan", "ROCm")):
            continue
        key = (row["gpuSlug"], row["backend"], row["flashAttention"] or "unknown", row["sourceId"])
        groups[key].append(row)
    for (slug, backend, flash, thread), rows in sorted(groups.items()):
        contributions = defaultdict(list)
        for row in rows:
            rate = row["tokensPerSec"]
            if not math.isfinite(rate) or not 0 < rate < 50000:
                raise ValueError("Invalid throughput")
            contributions[row["author"].strip().casefold()].append(rate)
        if len(contributions) < 2:
            continue
        if not re.fullmatch(r"llamacpp-discussion-(10879|15013|15021)", thread) or flash not in ("on", "off", "unknown"):
            raise ValueError("Review changed protocol")
        rates = [median(x) for x in contributions.values()]
        center = median(rates)
        mad = median(abs(x-center) for x in rates)
        months = sorted(r["date"][:7] for r in rows)
        if not all(re.fullmatch(r"20\d\d-\d\d", month) for month in months):
            raise ValueError("Invalid date")
        yield dict(gpu=GPUS[slug], backend=backend, flash=flash, thread=int(thread.split("-")[-1]),
                   first=months[0], last=months[-1], reports=len(rows), contributors=len(rates),
                   tps=round(center, 1), mad=round(mad, 1) if len(rates) >= 3 else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.file:
        raw = args.file.read_bytes()
    else:
        with urlopen(REPO + "/raw/" + REV + "/data/measured-benchmarks.json", timeout=25) as r:
            raw = r.read(2_000_000)
    if hashlib.sha256(raw).hexdigest() != SHA:
        raise ValueError("Unexpected source file")
    rows = list(grouped(json.loads(raw)["rows"]))
    if len(rows) != 49 or sum(r["reports"] for r in rows) != 202 or len({r["gpu"] for r in rows}) != 19:
        raise ValueError("Review changes to coverage")
    path = ROOT / "src/data/gpu-groups.json"
    output = {"metadata": META, "rows": rows}
    if args.check:
        if json.loads(path.read_text(encoding="utf8")) != output:
            raise ValueError("Aggregate mismatch")
    else:
        path.write_text(json.dumps(output, indent=2) + "\n", encoding="utf8")


if __name__ == "__main__":
    main()
