"""Recompute the follow-up comparison from the published sample times."""
from pathlib import Path
from statistics import mean
import json
import math
from score import verify


def paired(data):
    if len(data) != 3 or {(r["machine"]["os"], r["machine"]["arch"]) for r in data} != {
        ("linux", "x64"), ("linux", "arm64"), ("win32", "x64")
    }:
        raise ValueError("incomplete matrix")
    errors = []
    declined = [0, 0]
    for row in data:
        anchors = (row["source"], row["second"])
        a, b = map(verify, anchors)
        if [r["context"] for r in anchors] != [512, 768]:
            raise ValueError("invalid anchors")
        trusted = all(r["mad"] / r["rate"] <= .15 and
                      all(abs(v / r["rate"] - 1) <= .35 for v in r["samples"]) for r in anchors)
        for n, f, r in zip((640, 896), row["forecasts"], row["observations"], strict=True):
            actual = verify(r)
            if f["context"] != n or r["context"] != n or f["baseline"] != (a if n == 640 else b):
                raise ValueError("inconsistent target")
            estimate = 1 / (1/a + max(0, 1/b - 1/a) * (n - 512) / 256)
            if (f["rate"] is not None) != trusted or (trusted and not math.isclose(f["rate"], estimate)):
                raise ValueError("inconsistent forecast")
            declined[0] += not trusted
            declined[1] += f["range"] is None
            if not trusted or not f["range"]:
                print("Abstention", row["job"], n)
                continue
            mid = mean(f["range"])
            paired, current, nearest = (100 * abs(v / actual - 1) for v in (estimate, mid, f["baseline"]))
            errors.append((paired, current, nearest))
            host = row["machine"]
            print(f"| {host['os']} {host['arch']} | {n} | {actual:.1f} | {r['mad']:.1f} | "
                  f"{estimate:.1f} | {paired:.1f}% | {current:.1f}% | {nearest:.1f}% |")
    print("Abstentions", declined, "common targets", len(errors))
    print("MAPE", [round(mean(col), 1) for col in zip(*errors)])


if __name__ == "__main__":
    paired(json.loads(Path(__file__).with_name("paired.json").read_text()))
