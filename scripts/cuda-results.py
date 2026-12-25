"""Normalize the two reviewed CC BY 4.0 workload tables. No external code or personal data."""
import argparse
import csv
from hashlib import sha256
from io import StringIO
import json
import math
from pathlib import Path
import re
from urllib.request import urlopen

BASE = "https://huggingface.co/datasets/LocalLLMAdvisor/local-llm-advisor-benchmarks"
REV = "5344bd2819acb1fccb43814895a54f14c4e61955"
FILES = {
    "own_measurements.csv": "1bb9a8c531545ea15fb6211c92d2b5ef8fc8f198c8893296e23968afd8162695",
    "own_measurements_multigpu.csv": "f7790c6a90432e2c543ed5e2f14660542f78c10369984f9e32daa04513245ce8",
}
META = dict(credit="Data: Local LLM Advisor (https://localllmadvisor.com)",
            license="https://creativecommons.org/licenses/by/4.0/", source=BASE + "/tree/" + REV,
            changes="Filtered to pp512/tg128 triplicates. Matched settings, extracted SD and CPU placement, removed free text.",
            backend="CUDA 12.8", engine="llama-bench b11658 (3e4dfa8f3)", flash=True,
            gpuLayers=99, microBatch=512, prompt=512, generated=128, repeats=3, statistic="Mean and SD, tok/s")


def extract(pattern, text):
    match = re.search(pattern, text)
    if not match:
        raise ValueError(pattern)
    return match[1]


def load(directory):
    groups = {}
    for file, digest in FILES.items():
        if directory:
            raw = (directory / file).read_bytes()
        else:
            with urlopen(f"{BASE}/raw/{REV}/{file}", timeout=25) as res:
                raw = res.read(500_000)
        if sha256(raw).hexdigest() != digest:
            raise ValueError("Unexpected CSV version")
        for r in csv.DictReader(StringIO(raw.decode())):
            if (r["pp_n"], r["tg_n"], r["n_samples"]) != ("512", "128", "3"):
                continue
            notes = r["notes"]
            if ([r[k] for k in ("fa", "ngl", "ubatch", "backend", "build", "build_num")]
                    != ["1", "99", "512", "CUDA", "3e4dfa8f3", "11658"]
                    or "CUDA 12.8 build" not in notes or r.get("engine", "llama.cpp") != "llama.cpp"):
                raise ValueError("Unexpected benchmark settings")
            cpu = extract(r"CPU (.+?), RAM", notes)
            cpu = cpu.replace("(TM)", "").replace("(R)", "").split(" @ ")[0]
            if not re.fullmatch(r"(?:AMD |Intel |11th Gen Intel )[a-zA-Z0-9 -]{2,64}", cpu):
                raise ValueError("Unknown CPU")
            experts = int(extract(r"--n-cpu-moe (\d+)", notes)) if "MoE expert offload" in notes else 0
            filename = extract(r"GGUF (unsloth/[\w./-]+\.gguf);", notes)
            group = dict(gpu=r["device_raw"].removeprefix("NVIDIA ").removeprefix("GeForce "),
                         count=int(r["device_count"]), cpu=cpu, ram=int(extract(r"RAM (\d+) GiB", notes)),
                         driver=extract(r"driver ([0-9.]+),", notes), date=r["date"], threads=int(r["threads"]),
                         model=r["model"], quant=r["quant"], paramsB=float(r["params_b"]),
                         sizeGiB=float(r["size_gib"]), cpuExperts=experts, gguf=filename)
            key = tuple(group.values())
            points = groups.setdefault(key, dict(**group, points=[]))["points"]
            point = dict(depth=int(r["depth"]), promptTps=float(r["pp_tps"]), tps=float(r["tg_tps"]),
                         sd=float(extract(r"tg stddev ([0-9.]+)", notes)),
                         promptSD=float(extract(r"pp stddev ([0-9.]+)", notes)))
            if (not all(math.isfinite(x) and x >= 0 for x in point.values())
                    or min(point["tps"], point["promptTps"]) <= 0
                    or any(p["depth"] == point["depth"] for p in points)):
                raise ValueError("Duplicate depth or invalid measurement")
            points.append(point)
    for row in groups.values():
        row["points"].sort(key=lambda p: p["depth"])
    if sum(len(g["points"]) for g in groups.values()) != 634:
        raise ValueError("Unexpected coverage")
    return dict(schema=1, metadata=META, rows=list(groups.values()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    result = load(args.offline)
    output = Path(__file__).resolve().parents[1] / "src/data/cuda.json"
    if args.check:
        if json.loads(output.read_text()) != result:
            raise ValueError("Snapshot mismatch")
    else:
        output.write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print(len(result["rows"]), "profiles")
