"""Build offline benchmark views from published research only. No local scan or history access."""
import argparse
import csv
import hashlib
import io
import json
import re
from pathlib import Path
from statistics import median
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
APP = "https://github.com/DissidentAI/SiliconFit"
STUDY = "https://huggingface.co/datasets/khadim-hussain/llama-bench-consumer-gpus"
REV = "2d8973a712df9f9f06fdddeb2041dde94e581c8a"
CSV_URL = STUDY + "/raw/" + REV + "/data/measurements.csv"
CSV_SHA = "ac2a8ce6f6409edf9a0e9ec29e371cf272f26fb0c91e4d69370c9b32e1f6d487"
BETA = "v0.2.0-beta.1"
PROBES = {
    "probe-macos-15-intel.json": "ba87729f69e2722a8458742b890a5125e1e6f26269e85b60a834e9675ad4fd1d",
    "probe-macos-26.json": "41ccaca331fbb0daadfac8462dfb51caaacfd12ca7bb998d0eafdaaf50616d71",
    "probe-ubuntu-24.04-arm.json": "fc5d1f4e2bfa40340ce8d0d660c193f5ee9667316431bb35d6eab7c8fb5f8a0d",
    "probe-ubuntu-24.04.json": "d0a5e4cecd73a87251d9036ed3e884a82a335c831817a83bdb8f3f928214d5d9",
    "probe-windows-2025.json": "ac2fd07c0c94ecb240e4bcc1d1c2627353279f1489273943409c6258334e2cea",
}
# Add complete, public, reviewed release sets here. Keep all earlier pins.
RELEASES = {
    BETA: PROBES,
    "v1.0.0-rc.2": {
        "probe-macos-15-intel.json": "5c543d2eac83be0effdfc9573d01d707d0e2df3af27dccac46e682fb5031c755",
        "probe-macos-15.json": "11e59876b9d8f1017079e58ac89a9fe6ba56471c795d6df6b391db94bcd7c1c7",
        "probe-ubuntu-24.04-arm.json": "9476fbf59e09e21c1e519d487078ec7db61eb9a655823a4ba9d22ef74a5cedae",
        "probe-ubuntu-24.04.json": "64563d70e5f7c2ddec3a3e16eb14402317b5eedad53e3cb97b38815e2f0dec44",
        "probe-windows-2025.json": "1ee745458da1c5ef7554d3f3956a7bcf865be5e10043a215379b5a1f541d5aa3",
    },
    "v1.0.0-rc.3": {
        "probe-macos-15-intel.json": "c43725eb8048e93abb530749fbc439775a981197d14b829e9704b15b26b36b84",
        "probe-macos-15.json": "c44fa3092e405132b49d493f4f3a572eabad9c71ba2dae86e84d023a2de0ddd6",
        "probe-ubuntu-24.04-arm.json": "03fcd1cde71e4ad94bc40a82f5a2243d7e601050595bd9fbb2e9933f47520d4f",
        "probe-ubuntu-24.04.json": "cc98e7092760bab895691b9bdc11487cdb72cc7680267c8741bb20e0b2ca0461",
        "probe-windows-2025.json": "20a714e136f2470a5354cd9eadddcbf0d0f58f7d69f43b9c3eb16d73d4945c8e",
    },
}
FAMILIES = ("Apple M", "AMD EPYC", "AMD Ryzen", "Intel Xeon", "Intel Core",
            "Arm Neoverse", "Ampere Altra", None)



def pinned(url, sha, directory):
    if directory:
        data = (directory / url.split("/")[-1]).read_bytes()
    else:
        with urlopen(url, timeout=30) as r:
            data = r.read(100_000)
    if hashlib.sha256(data).hexdigest() != sha:
        raise ValueError("Unexpected source bytes at " + url)
    return data


def consumer(row):
    # Hardware and OS labels from the pinned card. GB = nominal, per publisher.
    # vram_gb in this source includes ordinary host/shared RAM for two targets.
    os, cpu, gpu, ram, dedicated = {
        "Core Ultra 9 285H": ("Windows", "Intel Core Ultra 9 285H", "Intel Arc 140T", 32, None),
        "Intel Arc 140T": ("Windows", "Intel Core Ultra 9 285H", "Intel Arc 140T", 32, None),
        "RTX 4050 Laptop": ("Windows", "Intel Core i7-13620H", "RTX 4050 Laptop", 32, 6),
        "RTX 5090": ("Linux", "QEMU", "RTX 5090", None, 32),
    }[row["hardware"]]
    ollama = row["engine"] == "ollama"
    n = int(row["runs"] if ollama else row["repeats"])
    if n < 1 or row["concurrency"] != "1":
        raise ValueError("Unexpected protocol")
    return dict(
        series="consumer", protocol="kh-ollama" if ollama else "kh-llama-bench", date=row["retrieved"], model=row["model"], quant=row["quant"],
        engine=row["engine"], version=row["engine_version"], backend=row["backend"],
        os=os, cpu=cpu, gpu=gpu, ram=ram, vram=dedicated, unit="GB",
        context=int(row["num_ctx"]) if ollama else None, depth=int(row["context_depth"]),
        threads=int(row["threads"]) if row["threads"] else None,
        gpuLayers=int(row["n_gpu_layers"]) if row["n_gpu_layers"] else None,
        cpuExperts=int(row["n_cpu_moe"]) if row["n_cpu_moe"] else None,
        cache=row["kv_cache"] or None, flash={"1": "on", "-1": "auto", "": None}[row["flash_attn"]],
        split=row["ollama_split"] or None,
        prompt=int(row["prompt_tokens"]), generated=int(row["gen_tokens"]),
        repeats=n, tps=float(row["tg_tps"]), promptTps=float(row["pp_tps"]),
        spread=float(row["tg_stddev"]) if n > 1 and row["tg_stddev"] else None,
    )


def host_info(host):
    if not host:
        # See docs/beta-validation.md and docs/validation.md.
        return {"cpu": "AMD EPYC", "ram": 31, "logicalCPUs": 8}
    h = host.get("hardware")
    if h is None:
        return {"cpu": None, "ram": None, "logicalCPUs": None}
    if (set(h) != {"schema", "cpuFamily", "logicalCPUs", "ramGiB"}
            or h["schema"] != 1 or h["cpuFamily"] not in FAMILIES):
        raise ValueError("Unsupported hosted metadata")
    for field, maximum in [("ramGiB", 65536), ("logicalCPUs", 4096)]:
        value = h[field]
        if value is not None and (type(value) is not int or not 1 <= value <= maximum):
            raise ValueError("Invalid hardware counter")
    return {"cpu": h["cpuFamily"], "ram": h["ramGiB"], "logicalCPUs": h["logicalCPUs"]}


def qa(run, series, host=None):
    opts = run["options"]
    samples = run["samples"]
    tps = [s["tps"] for s in samples]
    mad = median(abs(v - median(tps)) for v in tps)
    if (len(tps) != opts["repeats"] or median(tps) != run["median"] or mad != run["mad"]
            or run["backend"] != "CPU" or any(s["tokens"] != opts["tokens"] for s in samples)):
        raise ValueError("Unexpected CPU measurements")
    prompt, = {s["promptTokens"] for s in samples}
    model = {
        "smollm2:135m-instruct-q2_K": "SmolLM2 135M Instruct", "gguf:55aa88ddac43": "SmolLM2 135M Instruct",
        "sf-stories:q4": "Stories15M", "sf-stories:q8": "Stories15M", "gguf:270cba1bd510": "Stories260K",
    }[run["id"]]
    # Explicitly omit historical guesses. The gguf digest is identical across the toy probes.
    llama = run["protocol"] == "sf-llama-bench-v1"
    return dict(
        series=series, protocol=run["protocol"], date=run["date"][:10], model=model,
        quant=None if model == "Stories260K" else run["quant"], revision=run["digest"],
        engine=run["engine"], version=run["version"], backend="CPU",
        os=({"Darwin": "macOS", "Linux": "Linux", "Windows": "Windows"}[host["os"]] if host else "Linux"),
        arch=host["arch"] if host else "x64", **host_info(host),
        gpu=None, vram=None, unit="GiB",
        context=opts["context"], depth=opts["context"] - max(opts["tokens"], 256) if llama else None,
        threads=opts.get("threads"), batch=opts.get("batch"), gpuLayers=opts.get("gpuLayers"),
        cache="f16" if llama else None, prompt=prompt, generated=opts["tokens"], repeats=len(tps),
        tps=round(run["median"], 3), promptTps=round(median(s["promptTps"] for s in samples), 3),
        spread=round(mad, 3),
    )


def read(name):
    return json.loads((ROOT / "research" / (name + ".json")).read_text(encoding="utf8"))


def metal_row():
    run = read("gpu/metal")
    proof = run["evidence"]
    if (run["backend"] != "Metal" or run["build"] != "b13705" or
            run["digest"] != "270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d" or
            not all(proof[k] is True for k in ("selected", "backend", "offloaded")) or
            any(proof["metalBuffersMiB"][k] <= 0 for k in ("compute", "KV")) or
            [run[key] for key in ("ramGiB", "depth", "threads", "batch", "layers")] != [7, 256, 1, 64, 99]):
        raise ValueError("Metal placement or workload mismatch")
    def rates(name, tokens):
        m = run["metrics"][name]
        raw = m["samples_ns"]
        if len(raw) != 5 or any(type(v) is not int or v < 1 for v in raw):
            raise ValueError("Invalid Metal sample")
        values = [tokens * 1e9 / ns for ns in raw]
        center = median(values)
        spread = median(abs(value - center) for value in values)
        if m["median"] != center or m["mad"] != spread:
            raise ValueError("Incorrect Metal summary")
        return round(center, 3), round(spread, 3)
    generation, deviation = rates("tg32", 32)
    prompt, _ = rates("pp256", 256)
    return dict(series="metal", protocol="sf-metal-smoke-v1", date=run["date"], model="Stories260K",
                quant=None, revision=run["digest"], engine="llama-bench", version="b13705", backend="Metal",
                os="macOS", arch="arm64", cpu=None, gpu=None, ram=7, vram=None, unit="GiB", context=None,
                depth=256, threads=1, batch=64, gpuLayers=99, cache=None, prompt=256, generated=32,
                repeats=5, tps=generation, promptTps=prompt, spread=deviation)


def transfer_rows():
    """Small public controlled workloads. First study did not record prefill speed."""
    rows = []
    for source, series in (("results", "single"), ("paired", "paired")):
        paired = series == "paired"
        seen = set()
        for run in read("transfer/" + source):
            h = run["machine"]
            if set(h) != {"os", "arch", "ramGiB", "threads"}:
                raise ValueError("Unexpected machine data")
            seen.add((h["os"], h["arch"]))
            metadata = host_info({"hardware": {"schema": 1, "cpuFamily": None,
                                  "logicalCPUs": h["threads"], "ramGiB": h["ramGiB"]}})
            expected = [512, 768, 640, 896] if paired else [512, 768, 1024]
            records = [run["source"]] + ([run["second"]] if paired else []) + run["observations"]
            if [r["context"] for r in records] != expected:
                raise ValueError("Unexpected depth sequence")
            for r in records:
                tps = r["samples"]
                prompt = r.get("prompt", [])
                if (len(tps) != 5 or len(prompt) != (5 if paired else 0)
                        or not all(type(v) in (float, int) and 0 < v < 1e7 for v in tps + prompt)
                        or r["version"] != "b13705-b3c478156"
                        or r["rate"] != median(tps)
                        or r["mad"] != median(abs(x - r["rate"]) for x in tps)):
                    raise ValueError("Unexpected cache study record")
                # The first series has only the public workflow date (UTC).
                rows.append(dict(series=series, protocol="sf-llama-bench-v1",
                                 date=r["date"] if paired else "2026-12-25", model="Stories260K",
                                 quant=None, revision="270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d",
                                 engine="llama-bench", version=r["version"], backend="CPU",
                                 os={"linux": "Linux", "win32": "Windows"}[h["os"]],
                                 arch=h["arch"], **metadata, gpu=None, vram=None, unit="GiB",
                                 context=r["context"], depth=r["context"] - 256, threads=1,
                                 batch=64, gpuLayers=0, cache="f16", prompt=256, generated=32, repeats=5,
                                 tps=round(r["rate"], 3), promptTps=round(median(prompt), 3) if prompt else None,
                                 spread=round(r["mad"], 3)))
        if seen != {("linux", "x64"), ("linux", "arm64"), ("win32", "x64")}:
            raise ValueError("Incomplete platform matrix")
    if len(rows) != 21:
        raise ValueError("Unexpected hosted sample count")
    return rows


def build(directory):
    tests = [qa(run, "cpu") for run in read("cpu-runs")]
    tests.extend(qa(read("depth/" + str(d)), "depth") for d in [512, 768, 1024])
    tests.append(qa(read("llama-smoke"), "alpha"))
    tests.extend(qa(h["run"], "native", h) for h in read("native-matrix")["rows"] if h["run"])
    for tag, files in RELEASES.items():
        if not re.fullmatch(r"v[0-9]+[.][0-9]+[.][0-9]+(?:-(?:alpha|beta|rc)[.][0-9]+)?", tag):
            raise ValueError("Unexpected release tag")
        targets = set()
        for filename, digest in files.items():
            if not re.fullmatch(r"probe-[a-z0-9.-]+[.]json", filename):
                raise ValueError("Unexpected probe filename")
            url = APP + "/releases/download/" + tag + "/" + filename
            host = json.loads(pinned(url, digest, directory / tag if directory else None))
            row = qa(host["run"], "package", host)
            targets.add((row["os"], row["arch"]))
            tests.append(dict(row, tag=tag))
        if targets != {("Windows", "x64"), ("macOS", "x64"), ("macOS", "arm64"),
                       ("Linux", "x64"), ("Linux", "arm64")} or len(files) != 5:
            raise ValueError("Incomplete or duplicate platform coverage")
    tests.extend(transfer_rows())
    tests.append(metal_row())
    raw = pinned(CSV_URL, CSV_SHA, directory).decode("utf8")
    external = [consumer(row) for row in csv.DictReader(io.StringIO(raw))]
    if (len(tests), len(external)) != (37 + 5 * len(RELEASES), 219):
        raise ValueError("Review change in study size")
    return {
        "schema": 3,
        "external": {
            "statistic": "llama-bench mean and available standard deviation, Ollama reported rate (tok/s)",
            "credit": "Khadim Hussain, llama-bench results on consumer GPUs and laptops (2026)",
            "source": STUDY + "/tree/" + REV,
            "license": "https://creativecommons.org/licenses/by/4.0/",
            "changes": "Selected fields, normalized devices and units, omitted single-run deviations.",
        },
        "statistic": "SiliconFit median and unscaled median absolute deviation (tok/s)",
        "sources": {
            "metal": APP + "/blob/main/research/gpu/metal.json",
            "cpu": APP + "/blob/main/research/cpu-runs.json",
            "depth": APP + "/tree/main/research/depth",
            "alpha": APP + "/blob/main/research/llama-smoke.json",
            "native": APP + "/blob/main/research/native-matrix.json",
            "single": APP + "/tree/main/research/transfer#one-anchor-results",
            "paired": APP + "/tree/main/research/transfer#two-anchor-results",
            "package": APP + "/releases/tag/",
        },
        "rows": tests + external,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", type=Path, help="directory with CSV and release-tag subdirectories containing probe files")
    parser.add_argument("--check", action="store_true", help="compare without writing")
    args = parser.parse_args()
    snapshot = build(args.offline)
    output = ROOT / "src/data/records.json"
    if args.check:
        if json.loads(output.read_text(encoding="utf8")) != snapshot:
            raise ValueError("Snapshot mismatch")
    else:
        rows = snapshot.pop("rows")
        body = json.dumps(snapshot, indent=2)[:-2] + ',\n  "rows": [\n'
        body += ",\n".join("    " + json.dumps(r, separators=(",", ":")) for r in rows)
        output.write_text(body + "\n  ]\n}\n", encoding="utf8")
