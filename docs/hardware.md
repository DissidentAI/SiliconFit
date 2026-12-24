# Hardware detection

Run `siliconfit scan --json` or `siliconfit report --format json` locally. The website can import the resulting JSON without uploading it. A scan reads operating system counters and probes installed utilities. It never starts a model, installs a driver, requests administrator privileges or runs a memory bandwidth test.

## Reading a report

- Memory capacity, free memory and disk space use binary GiB. Model download sizes use decimal GB. A volume with 10 GiB free can hold roughly 10.74 GB before overhead.
- `ramGB` is limited by the current process's detected memory constraint where available. `freeRamGB` uses [Node's available memory reading](https://nodejs.org/api/process.html#processavailablememory). A separate Ollama service can run in a different cgroup or user session.
- `diskGB` is free space on the filesystem containing the client-side `OLLAMA_MODELS` path or the home directory. Missing subdirectories use the nearest existing parent. The [Ollama service may use a different volume](https://docs.ollama.com/faq). Always check daemon storage before a large pull. A local capacity check cannot account for shared layers or concurrent downloads.
- `cores` counts physical cores reported to the operating system when available. `threads` counts visible logical CPUs. A virtual machine can expose different topology from its host. `clockMHz` is the largest nonzero speed returned by Node at scan time.
- `bandwidthGBs` in decimal GB/s, `tflops` in TFLOP/s and system `watts` remain unknown in a native scan. Supply measured values or explicit scenario assumptions in Hardware Lab. A live sensor reading on a GPU covers that device only.
- Null or missing values indicate unavailable readings. Empty lists mean the scan could not confirm any entries. A missing device, binary or driver in the report may still exist behind a permissions boundary.

## Detection matrix

| Source | Signals | Limits |
| --- | --- | --- |
| Linux | CPU model, flags, socket and core IDs, hwmon CPU package sensors, PCI graphics, DRM, AMD GPU temperature, board power and memory | When available, `lspci` associates graphics controllers with DRM nodes. AMD dedicated memory is only counted for recognizable discrete products. A driverless card may only expose its name. |
| Windows | CPU model, physical core counts, video controller names and driver versions via fixed PowerShell CIM queries | [AdapterRAM is a 32-bit field](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-videocontroller). SiliconFit leaves uncertain capacities unknown. It does not change execution policy. |
| macOS | CPU information through sysctl and graphics information through system_profiler | Apple M-series graphics share unified system memory. Intel integrated graphics share system RAM. Recognized discrete VRAM is counted separately. Free VRAM is usually unavailable. |
| NVIDIA on Linux and Windows | [nvidia-smi](https://docs.nvidia.com/deploy/nvidia-smi/index.html) per-device total and free VRAM, driver, temperature, board watts, graphics clock and utilization | Fields can be missing. Recognized integrated NVIDIA SoCs have a single memory pool. MIG partition assignment and display reservations are outside the alpha. |
| AMD on Linux | [amdgpu sysfs counters](https://docs.kernel.org/gpu/amdgpu/driver-misc.html) for VRAM total and used | A recognized APU's reserved aperture is never added to system RAM. Unknown discrete status yields unknown memory. |

Each visible card has its own entry. Dedicated VRAM is separate from host memory. Unified and shared graphics draw from a common pool. Mixed-vendor scheduling and cross-device bandwidth require runtime evidence. Review mixed configurations manually before planning a split across cards.

## Acceleration and runtime discovery

The CPU is the conservative fallback. CUDA requires successful NVIDIA utility readings and a reported compute capability. ROCm needs a GPU agent in `rocminfo`. Metal requires positive display profiler evidence. Vulkan and SYCL are listed as candidates only when `vulkaninfo --summary` or `sycl-ls` enumerates a GPU. None of these probes proves a specific build can offload a particular model. Benchmark results record the observed backend separately. DirectML, OpenVINO and NPU execution remain unverified.

The scan looks for Ollama, llama.cpp tools, MLX LM, LM Studio's lms and Jan in standard binary directories and absolute PATH entries. It reports names without paths. An app bundle, virtual environment or service can be installed without a visible CLI. Local model inventory requires Ollama running on IPv4 loopback port 11434.

## Privacy and validation

Raw reports can reveal an unusual hardware combination. Inspect a report before sharing it. Open Data uses its own restricted schema and explicit export. No host names, network addresses, serial numbers or unique device IDs belong in a report. Keep installed tools and PATH directories trusted. The scanner avoids shell interpolation, ignores relative PATH entries and limits probe time and output.

The native tests exercise the current host scan and use fixtures for Windows CIM, Apple memory, NVIDIA counters, Linux CPU topology, PCI fallback and driver errors. Only a test on the relevant physical device can establish that a vendor utility and driver work together.
