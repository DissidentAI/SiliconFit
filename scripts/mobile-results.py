"""Rebuild only the reviewed public mobile inference snapshot. No model or private history access."""
import argparse
from collections import Counter
import csv
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
from urllib.request import urlopen

TARGET = Path(__file__).resolve().parents[1] / "src/data/mobile-results.json"
HF = "https://huggingface.co/datasets/"
CC = "https://creativecommons.org/licenses/by/4.0/"
EDGE = "edgemodels/same-model-different-phone"
TINY = "TinyEdge/edge-inference-benchmarks"
NEY = "neykosa/phone-llamacpp-bench"
DEVICE = "devicemark/results"
REVISIONS = {
    EDGE: "8807a6383204e94002e3b1719996c63a8816b909",
    TINY: "2d1078b0e69ff8404f38ec75eda841a566b42702",
    NEY: "ad319afa33ad701e17d2a48156102fe2b3ea4bb8",
    DEVICE: "dc6f3d88b7f2e1c3288c2721027224d6f2b24975",
}
MARK = "https://raw.githubusercontent.com/devicemark/devicemark.github.io/72d38267697df038c6c13d605026b449cfb7ce82/data/leaderboard/"
PINS = {
    "dataset/devices/fleet_devices.csv": "3135844bbf586ced8f3fbbe3b22c0052e64fbe0bc10be740931dcff90c3a867b",
    "dataset/devices/prospective_devices.csv": "d31599d584834a62511c7acc9f4ab6c630816583f3d6ee7c72236eb9501d94bd",
    "dataset/config_study/e2_summary.csv": "69191b911ecf1d8b707ec041ce17f02fcabbadede08051efaf780f8d61ee5b49",
    "dataset/config_round2/summary.csv": "98806478fe3b9bfcba52bd95b0e055455f8055220aa9d181ff5de25174afe33c",
    "llm-benchmarks.csv": "a7f366e4d48da0d974d20bf065d68d075c3d7c9a22891b9ce67affed3df9cabf",
    "a05s_shipped_setting.csv": "929afb88b4eeac350758a9ff70b200d2cf99036168f26c8421833d6c3dda62b1",
    "measurements.jsonl": "33efdef51fb26226284b53e847ca7cfd74f69ce453945f67ec4d206ba918d27b",
    "artifacts.jsonl": "d32c3c0521a2065504fbfa1fe6d8fbddc01f74f5220ba9e4edab9b849d733218",
}


def source(repo, credit, changes):
    return dict(id=repo.split("/")[0].lower(), credit=credit,
                source=HF + repo + "/tree/" + REVISIONS[repo], license=CC, changes=changes)


SOURCES = [
    source(EDGE, "edgemodels, Same Model, Different Phone (2026)",
           "Selected sustained Android CPU results and complete configurations. Excluded duplicate and uncertain runs."),
    source(DEVICE, "Daisuke Majima, DeviceMark (2026)",
           "Joined the published artifacts and measurements. Kept iPhone decode speed only."),
    source(TINY, "TinyEdge, Edge inference benchmarks (2026)",
           "Retained measured OPPO A74 text generation and prefill rates. Normalized labels."),
    source(NEY, "Team Neykosa, Phone llama.cpp bench (2026)",
           "Paired prefill and decode by cache depth. Retained decode deviation."),
]


def read(repo, path):
    # DeviceMark publishes the original JSONL inputs to its Parquet tables on GitHub.
    url = MARK + path if repo == DEVICE else HF + repo + "/raw/" + REVISIONS[repo] + "/" + path
    with urlopen(url, timeout=25) as stream:
        body = stream.read(100_000)
    if hashlib.sha256(body).hexdigest() != PINS[path]:
        raise ValueError("Unexpected source bytes for " + path)
    if path.endswith(".jsonl"):
        return [json.loads(line) for line in body.splitlines()]
    return list(csv.DictReader(io.StringIO(body.decode("utf8"))))


def phone(slug):
    brand = {"galaxy": "Samsung ", "pixel": "Google ", "xperia": "Sony ",
             "moto": "Motorola ", "razr": "Motorola "}.get(slug.split("-")[0], "")
    words = {"5g": "5G", "vi": "VI", "v": "V", "1": "1", "oppo": "OPPO", "tecno": "TECNO",
             "oneplus": "OnePlus", "ce3": "CE3", "cph2195": "CPH2195", "10c": "10C", "flip8": "Flip8"}
    return brand + " ".join(words.get(w, w.capitalize()) for w in slug.split("-"))


def row(repo, protocol, device, model, quant, tps, statistic, **settings):
    # Never emit raw rows, prompts, run IDs, build fingerprints or free-text commentary.
    result = dict(source=repo.split("/")[0].lower(), protocol=protocol, date=None, device=device,
                  os="Android", cpu=None, gpu=None, ram=None, unit="GB", backend=None,
                  engine="llama.cpp", version=None, model=model, quant=quant, tps=float(tps),
                  promptTps=None, repeats=None, statistic=statistic, spread=None, prompt=None,
                  generated=None, depth=None, gpuLayers=None, threads=None, trial=None)
    if set(settings) - result.keys():
        raise ValueError("Unrecognized field")
    result.update(settings)
    if not 0 < result["tps"] < 10000:
        raise ValueError("Invalid rate")
    return result


def edge():
    for filename in ("fleet_devices.csv", "prospective_devices.csv"):
        for d in read(EDGE, "dataset/devices/" + filename):
            # The failed short probe on TECNO POP 7 is separate from its completed sustained run.
            if d["testlab_state"] != "FETCHED" or not d["sust_tok_s_last_5min"]:
                raise ValueError("Incomplete sustained record")
            yield row(EDGE, "fleet-10min", phone(d["device"]), "Qwen3-1.7B", "Q4_K_M",
                      d["sust_tok_s_last_5min"], "last 5 min", backend="CPU", version="b12569",
                      cpu=d["soc"], ram=float(d["ram_gb"]), unit="GiB", gpuLayers=0,
                      threads=int(d["sust_threads"]), promptTps=float(d["prefill_tok_s_long"]))
    models = {"q17": "Qwen3-1.7B", "q06": "Qwen3-0.6B"}
    quants = {"q4km": "Q4_K_M", "q4_0": "Q4_0", "q8": "Q8_0"}
    for path, protocol in (("config_study/e2_summary.csv", "config-randomized"),
                           ("config_round2/summary.csv", "config-fixed")):
        for r in read(EDGE, "dataset/" + path):
            if r["status"] != "ok" or r.get("source") == "round1":
                continue
            if r["device"] == "tecno-spark-10c" and r["backend"] != "cpu":
                continue  # The source flags possible CPU fallback.
            model, quant = r["config"].split("-")
            when = r.get("start_utc_s")
            yield row(EDGE, protocol, phone(r["device"]), models[model], quants[quant],
                      r["tok_s_overall"], "overall", cpu=r["soc"], version="b12569",
                      backend={"cpu": "CPU", "vk": "Vulkan", "ocl": "OpenCL"}[r["backend"]],
                      date=datetime.fromtimestamp(int(when), timezone.utc).date().isoformat() if when else None,
                      trial=int(r["session"]) if r.get("session") else None,
                      promptTps=float(r["prefill64_tok_s"]), prompt=64,
                      threads=int(r["threads"]), gpuLayers=int(r["ngl"]))


def iphone():
    artifacts = {x["artifact_id"]: x for x in read(DEVICE, "artifacts.jsonl")}
    for m in read(DEVICE, "measurements.jsonl"):
        if m["device"] != "iPhone 17 Pro" or m["runtime"] not in ("coreai", "litertlm"):
            continue
        a = artifacts[m["artifact_id"]]
        if a["native_runtime"] != m["runtime"] or a["format"] not in ("aimodel", "litertlm"):
            raise ValueError("Unexpected mobile artifact")
        yield row(DEVICE, "pipelinedbench-warm", m["device"], a["model"], a["quant"],
                  m["decode_tok_s"], "reported", os="iOS", engine=m["runtime"],
                  prompt=128, generated=256, repeats=2)


def android():
    for d in read(TINY, "llm-benchmarks.csv"):
        if d["device"] != "oppo-a74" or d["runtime"] != "llama.cpp b9590 (Termux, CPU)":
            raise ValueError("Unexpected TinyEdge target")
        yield row(TINY, d["sweep"], "OPPO A74", d["model"], d["quant"].upper(),
                  d["decode_tok_s"], "reported", version="b9590", cpu=d["soc"],
                  backend="CPU", threads=int(d["threads"]), promptTps=float(d["prefill_tok_s"]))
    table = read(NEY, "a05s_shipped_setting.csv")
    for depth in [0, 768]:
        pair = [r for r in table if int(r["context_depth"]) == depth]
        pp, = [r for r in pair if r["test"] == "pp128"]
        tg, = [r for r in pair if r["test"] == "tg64"]
        if len(pair) != 2 or pp["model_file"] != tg["model_file"]:
            raise ValueError("Unmatched phone workload")
        yield row(NEY, "a05s-pp128-tg64", "Samsung Galaxy A05s", "Qwen3-0.6B v18",
                  tg["quant"], tg["tok_s"], "mean", cpu=tg["chip"], ram=float(tg["ram_gb"]),
                  version=tg["llama_cpp"], backend="CPU", promptTps=float(pp["tok_s"]),
                  prompt=128, generated=64, depth=depth, threads=int(tg["threads"]),
                  spread=float(tg["sd"]), repeats=3)


def snapshot():
    rows = [*edge(), *iphone(), *android()]
    if Counter(r["source"] for r in rows) != {"edgemodels": 274, "devicemark": 9, "tinyedge": 5, "neykosa": 2}:
        raise ValueError("Unexpected cohort size")
    if len({json.dumps(r) for r in rows}) != len(rows):
        raise ValueError("Duplicate row")
    return {"schema": 1, "sources": SOURCES, "rows": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = snapshot()
    if args.check:
        if json.loads(TARGET.read_text(encoding="utf8")) != data:
            raise ValueError("Mobile snapshot drift")
    else:
        rows = data.pop("rows")
        head = json.dumps(data, indent=2)[:-2] + ',\n  "rows": [\n'
        body = ",\n".join("    " + json.dumps(r, separators=(",", ":")) for r in rows)
        TARGET.write_text(head + body + "\n  ]\n}\n", encoding="utf8")
