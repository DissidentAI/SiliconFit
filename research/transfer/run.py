"""Opt-in, one-thread cache-depth study with the tiny CPU probe assets."""
import argparse
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from probe import BUILD, DIGEST, MODEL, TOOLS, get


def run(work, pair):
    system = platform.system()
    arch = {"amd64": "x64", "x86_64": "x64", "aarch64": "arm64", "arm64": "arm64"}[platform.machine().lower()]
    suffix, sha = TOOLS[(system, arch)]
    archive = work / suffix
    get(f"https://github.com/ggml-org/llama.cpp/releases/download/{BUILD}/llama-{BUILD}-bin-{suffix}",
        archive, sha, 30_000_000)
    if suffix.endswith(".zip"):
        shutil.unpack_archive(archive, work)
    else:
        subprocess.run(["tar", "-xzf", str(archive), "-C", str(work)], check=True)
    tool, = work.rglob("llama-bench.exe" if system == "Windows" else "llama-bench")
    weights = work / "stories260K.gguf"
    get(MODEL, weights, DIGEST, 1_500_000)
    env = dict(os.environ, HOME=str(work), USERPROFILE=str(work),
               PATH=str(tool.parent) + os.pathsep + os.environ["PATH"],
               LD_LIBRARY_PATH=str(tool.parent), DYLD_LIBRARY_PATH=str(tool.parent))
    subprocess.run(["node", "--import", "tsx", "research/transfer/run.ts", str(weights),
                    *(["--pair"] if pair else [])],
                   env=env, cwd=ROOT, check=True, timeout=120)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--yes", required=True, action="store_true",
                        help="Download verified test assets and run short CPU workloads")
    parser.add_argument("--pair", action="store_true", help="Run the four-depth two-anchor follow-up instead")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        run(Path(folder), args.pair)
