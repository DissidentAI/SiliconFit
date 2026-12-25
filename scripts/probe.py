"""Opt-in functional check on a tiny fixture. No user model or persistent history."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import statistics
import subprocess
import sys
import tempfile

BUILD = "b13705"
TOOLS = {
    ("Linux", "x64"): ("ubuntu-x64.tar.gz", "64bcfdbe8ceec635bfec489b96963fa1e06d05a88ef6eb2a94a60ce2348a051b"),
    ("Linux", "arm64"): ("ubuntu-arm64.tar.gz", "452325ec171304cba5061144e8d1bc087adddf2ed7eb944f1fef8c21ad386192"),
    ("Windows", "x64"): ("win-cpu-x64.zip", "e22b3086758fb63226ac850f2e64de38128ec833290147c8cc0d4c27d11c3826"),
    ("Darwin", "arm64"): ("macos-arm64.tar.gz", "c22fa36c7808c080f6a859d7e4d532b1fa032f364b22249d04e04ff60c015d71"),
}
MODEL = "https://huggingface.co/ggml-org/models/resolve/499bc8821c6b12b4e53c5bffcb21ec206f212d81/tinyllamas/stories260K.gguf"
DIGEST = "270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d"


def release_hardware(report, env):
    """Aggregate hardware fields for official packaged CI checks only."""
    if (env.get("GITHUB_ACTIONS") != "true"
            or env.get("RUNNER_ENVIRONMENT") != "github-hosted"
            or env.get("GITHUB_REPOSITORY") != "DissidentAI/SiliconFit"
            or env.get("GITHUB_REF") != "refs/heads/main"
            or env.get("GITHUB_JOB") not in ("package", "arm")):
        return None
    # Reconstruct from constants. Never echo raw host strings.
    label = str(report.get("cpu", "")).upper().replace("(R)", "").replace("(TM)", "")
    families = (
        (r"\bAPPLE M[1-9]\b", "Apple M"),
        (r"\bAMD EPYC\b", "AMD EPYC"),
        (r"\bAMD RYZEN\b", "AMD Ryzen"),
        (r"\bINTEL XEON\b", "Intel Xeon"),
        (r"\bINTEL CORE\b", "Intel Core"),
        (r"\bNEOVERSE\b", "Arm Neoverse"),
        (r"\bAMPERE ALTRA\b", "Ampere Altra"),
    )
    cpu = next((family for pattern, family in families if re.search(pattern, label)), None)
    ram = report.get("ramGB")
    threads = report.get("threads")
    return {
        "schema": 1, "cpuFamily": cpu,
        "logicalCPUs": threads if type(threads) is int and 1 <= threads <= 4096 else None,
        "ramGiB": round(ram) if type(ram) in (float, int) and 1 <= ram <= 65536 else None,
    }


def get(url, path, digest, limit):
    subprocess.run(["curl", "-q", "-fsSL", "--proto", "=https", "--retry", "2",
                    "--max-filesize", str(limit), "--max-time", "120", "-o", str(path), url],
                   check=True, timeout=390)
    if path.stat().st_size > limit or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError("Unexpected artifact size or SHA-256")


def verify(work, cli):
    os_name = platform.system()
    arch = {"amd64": "x64", "x86_64": "x64", "aarch64": "arm64", "arm64": "arm64"}[platform.machine().lower()]
    env = dict(os.environ, HOME=str(work), USERPROFILE=str(work))
    def call(*args):
        return json.loads(subprocess.check_output([*cli, *args, "--json"], env=env, timeout=90))
    report = call("scan")
    if report["arch"] != arch or not report["cpu"]:
        raise ValueError("Invalid scan architecture or processor")
    scenario = call("simulate", "--ram", "16", "--vram", "0", "--bandwidth", "60")
    if scenario["hardware"]["backend"] != "CPU" or not scenario["results"][0]["speed"]:
        raise ValueError("Invalid CPU scenario")
    result = {"os": os_name, "arch": arch, "scan": True, "simulation": True, "run": None}
    metadata = release_hardware(report, os.environ)
    if metadata:
        result["hardware"] = metadata
    if (os_name, arch) == ("Darwin", "x64"):
        # This release ships no Intel Mac binary. Compile the exact release source.
        archive = work / "source.tgz"
        get("https://codeload.github.com/ggml-org/llama.cpp/tar.gz/refs/tags/b13705", archive,
            "387f8661f31ff23776d4244fa0c343ede6b82619155e273a129e6973584d28fc", 45_000_000)
        subprocess.run(["tar", "-xzf", str(archive), "-C", str(work)], check=True)
        output = work / "compiled"
        subprocess.run(["cmake", "-S", str(work / "llama.cpp-b13705"), "-B", str(output),
                        "-DCMAKE_BUILD_TYPE=Release", "-DGGML_METAL=OFF", "-DGGML_BLAS=OFF",
                        "-DGGML_OPENMP=OFF", "-DLLAMA_OPENSSL=OFF", "-DBUILD_SHARED_LIBS=OFF",
                        "-DLLAMA_BUILD_TESTS=OFF", "-DLLAMA_BUILD_EXAMPLES=OFF",
                        "-DLLAMA_BUILD_NUMBER=13705", "-DLLAMA_BUILD_COMMIT=b3c478156041f545dc4f36a036e1a283ccac62b2"],
                       check=True)
        subprocess.run(["cmake", "--build", str(output), "--target", "llama-bench", "-j", "4"], check=True)
        tool = output / "bin" / "llama-bench"
        result["sourceBuild"] = True
    else:
        suffix, sha = TOOLS[(os_name, arch)]
        archive = work / suffix
        url = f"https://github.com/ggml-org/llama.cpp/releases/download/{BUILD}/llama-{BUILD}-bin-{suffix}"
        get(url, archive, sha, 30_000_000)
        if suffix.endswith(".zip"):
            shutil.unpack_archive(archive, work)
        else:
            subprocess.run(["tar", "-xzf", str(archive), "-C", str(work)], check=True)
        tool, = work.rglob("llama-bench.exe" if os_name == "Windows" else "llama-bench")
    env["PATH"] = str(tool.parent) + os.pathsep + env["PATH"]
    env["LD_LIBRARY_PATH"] = str(tool.parent)
    env["DYLD_LIBRARY_PATH"] = str(tool.parent)
    weights = work / "stories260K.gguf"
    get(MODEL, weights, DIGEST, 1_500_000)
    run = call("benchmark", "--gguf", str(weights), "--mode", "custom", "--threads", "1",
               "--batch", "64", "--gpu-layers", "0", "--context", "512", "--tokens", "16",
               "--repeats", "5", "--yes")
    rates = [s["tps"] for s in run["samples"]]
    if (run["digest"] != DIGEST or not run["version"].startswith(BUILD + "-b3c478156")
            or run["protocol"] != "sf-llama-bench-v1" or run["backend"] != "CPU"
            or len(rates) != 5 or min(rates) <= 0 or run["median"] != statistics.median(rates)
            or run["mad"] != statistics.median(abs(v - run["median"]) for v in rates)
            or any(s["tokens"] != 16 or s["promptTokens"] != 256 or s["promptTps"] <= 0 for s in run["samples"])):
        raise ValueError("Unexpected benchmark result")
    result["run"] = run
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--yes", action="store_true", required=True, help="download up to 47 MB and run five short CPU tests")
    parser.add_argument("--packaged", action="store_true", help="exercise the single executable")
    args = parser.parse_args()
    cli = ["node", "build/siliconfit.cjs"]
    if args.packaged:
        cli = ["build/siliconfit.exe" if sys.platform == "win32" else "build/siliconfit"]
        if sys.platform == "darwin":
            cli = ["build/disk/SiliconFit.app/Contents/MacOS/siliconfit"]
    with tempfile.TemporaryDirectory(prefix="sf-probe-") as directory:
        evidence = verify(Path(directory).resolve(), cli)
    Path("build/probe.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
    print("SiliconFit probe " + json.dumps(evidence, separators=(",", ":")))
