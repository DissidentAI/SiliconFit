"""Replay the original pre-registered CPU forecasts offline, without a llama.cpp install."""
from pathlib import Path
from statistics import mean, median
import json
import math


def verify(record):
    if record["version"] != "b13705-b3c478156":
        raise ValueError("unexpected build")
    samples = record["samples"]
    if len(samples) != 5 or not all(math.isfinite(v) and v > 0 for v in samples):
        raise ValueError("invalid timed samples")
    rate = median(samples)
    if rate != record["rate"] or median(abs(v - rate) for v in samples) != record["mad"]:
        raise ValueError("inconsistent summaries")
    return rate


def score(data):
    if len(data) != 3 or {(r["machine"]["os"], r["machine"]["arch"]) for r in data} != {
        ("linux", "x64"), ("linux", "arm64"), ("win32", "x64")
    }:
        raise ValueError("incomplete matrix")
    errors = []
    for row in data:
        base = verify(row["source"])
        if row["source"]["context"] != 512:
            raise ValueError("anchor error")
        for context, f, r in zip((768, 1024), row["forecasts"], row["observations"], strict=True):
            actual = verify(r)
            if f["context"] != context or r["context"] != context or f["baseline"] != base:
                raise ValueError("mismatched workload")
            lo, hi = f["range"]
            # Reproduce the pinned engine arithmetic from the GGUF and nominal F16 KV.
            expected = base * (1185376 + 640 * 272) / (1185376 + 640 * (context - 240))
            if not (math.isclose(lo, expected * .55) and math.isclose(hi, expected * 1.45)):
                raise ValueError("inconsistent forecast")
            model = 100 * abs(mean([lo, hi]) / actual - 1)
            naive = 100 * abs(base / actual - 1)
            errors.append((model, naive, lo <= actual <= hi))
            host = row["machine"]
            print(f"| {host['os']} {host['arch']} | {context} | {base:.1f} | {actual:.1f} | "
                  f"{r['mad']:.1f} | {lo:.1f}–{hi:.1f} | {model:.1f}% | {naive:.1f}% |")
    a, b, hits = zip(*errors)
    print(f"MAPE {mean(a):.1f}% vs {mean(b):.1f}%, inside {sum(hits)} of {len(hits)}")


if __name__ == "__main__":
    score(json.loads(Path(__file__).with_name("results.json").read_text()))
