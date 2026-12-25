"""Offline privacy tests. No hardware calls or downloads."""
import json
from pathlib import Path
import tempfile
import unittest

from scripts.probe import release_hardware
from scripts.records import pinned, qa, host_info


CI = {
    "GITHUB_ACTIONS": "true", "RUNNER_ENVIRONMENT": "github-hosted",
    "GITHUB_REPOSITORY": "DissidentAI/SiliconFit", "GITHUB_REF": "refs/heads/main",
    "GITHUB_JOB": "package",
}


class ProbePrivacy(unittest.TestCase):
    def test_off_outside_release_vms(self):
        for name in CI:
            self.assertIsNone(release_hardware({}, {**CI, name: "other"}))
        self.assertIsNone(release_hardware({}, {}))

    def test_fixed_fields_and_no_private_strings(self):
        metadata = release_hardware({
            "cpu": "Intel(R) Xeon(R) 1111 on private.local", "ramGB": 15.89, "threads": 4,
            "username": "private", "freeRamGB": 3, "diskGB": 22, "gpus": [{"name": "private"}],
        }, CI)
        self.assertEqual(metadata, {"schema": 1, "cpuFamily": "Intel Xeon", "ramGiB": 16, "logicalCPUs": 4})
        self.assertEqual(host_info({"hardware": metadata}),
                         {"cpu": "Intel Xeon", "ram": 16, "logicalCPUs": 4})
        for invalid in [{"cpuFamily": "unknown-host"}, {"logicalCPUs": True}, {"diskGB": 2}]:
            with self.assertRaises(ValueError):
                host_info({"hardware": {**metadata, **invalid}})
        for cpu, expected in [("AMD EPYC 9999", "AMD EPYC"), ("Apple M2 Pro", "Apple M"),
                              ("custom", None), ("Ampere Altra", "Ampere Altra")]:
            bad = release_hardware({"cpu": cpu, "ramGB": float("nan"), "threads": True}, CI)
            self.assertEqual(bad, {"schema": 1, "cpuFamily": expected, "ramGiB": None, "logicalCPUs": None})

    def test_directory_is_independent_of_extra_fields(self):
        raw = json.loads(Path("research/llama-smoke.json").read_text(encoding="utf8"))
        row = qa({**raw, "prompt": "private", "path": "/private/weights"}, "alpha")
        self.assertNotIn("private", json.dumps(row))
        self.assertEqual(row["date"], raw["date"][:10])
        self.assertIsNone(row["quant"])
        with self.assertRaises(ValueError):
            qa({**raw, "median": 1}, "alpha")

    def test_unreviewed_bytes_fail_closed(self):
        with tempfile.TemporaryDirectory() as target:
            (Path(target) / "probe.json").write_text("{}")
            with self.assertRaises(ValueError):
                pinned("probe.json", "0" * 64, Path(target))
