"""Short, explicit opt-in Metal smoke test for macOS arm64. No device IDs in output."""
import argparse
import json
import os
from pathlib import Path
import platform
import re
from statistics import median
import subprocess
import tempfile

from probe import BUILD, DIGEST, MODEL, TOOLS, get


def run(work):
    if platform.system() != "Darwin" or platform.machine() != "arm64":
        print("Metal probe unavailable on this platform")
        return
    capability = subprocess.run(["swift", "-e", "import Metal\nprint(MTLCreateSystemDefaultDevice() != nil)"],
                                check=True, capture_output=True, text=True, timeout=90)
    if capability.stdout.strip() != "true":
        print("No Metal device exposed. No inference, no measurement.")
        return
    suffix, sha = TOOLS[("Darwin", "arm64")]
    archive = work / suffix
    get(f"https://github.com/ggml-org/llama.cpp/releases/download/{BUILD}/llama-{BUILD}-bin-{suffix}",
        archive, sha, 30_000_000)
    subprocess.run(["tar", "-xzf", str(archive), "-C", str(work)], check=True)
    tool, = work.rglob("llama-bench")
    weights = work / "stories260K.gguf"
    get(MODEL, weights, DIGEST, 1_500_000)
    result = subprocess.run([str(tool), "-m", str(weights), "-v", "-o", "json", "-t", "1",
                             "-ngl", "99", "-p", "256", "-n", "32", "-d", "256", "-b", "64", "-r", "5"],
                            capture_output=True, check=True, text=True, timeout=90,
                            env=dict(os.environ, DYLD_LIBRARY_PATH=str(tool.parent)))
    rows = json.loads(result.stdout)
    if (len(rows) != 2 or not re.search(r"offloaded [1-9]\d*/\d+ layers to GPU", result.stderr)
            or not re.search(r"Metal\d* .*buffer size\s*=\s*[1-9.0]+ MiB", result.stderr, re.I)
            or any("metal" not in r["backends"].lower() or r["n_gpu_layers"] != 99
                   or len(r["samples_ns"]) != 5 or r["n_depth"] != 256
                   or r["build_number"] != 13705 for r in rows)):
        raise ValueError("Metal offload not confirmed")
    metrics = {}
    for r in rows:
        if (r["n_prompt"], r["n_gen"]) not in ((256, 0), (0, 32)):
            raise ValueError("Unexpected workload")
        rates = [(r["n_gen"] or r["n_prompt"]) * 1e9 / t for t in r["samples_ns"]]
        center = median(rates)
        metrics["tg32" if r["n_gen"] else "pp256"] = dict(samples=rates, median=center,
                                                           mad=median(abs(v-center) for v in rates))
    if len(metrics) != 2:
        raise ValueError("Missing workload")
    print("SFMETAL " + json.dumps(dict(backend="Metal", build=BUILD, digest=DIGEST, metrics=metrics)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--yes", action="store_true", required=True, help="Allow a small verified fixture and short inference")
    parser.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        run(Path(folder))
