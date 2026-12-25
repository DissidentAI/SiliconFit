# Hardware detection

Run `siliconfit scan --json` or `siliconfit report --format json` locally. The website can import the resulting JSON without uploading it. A scan reads operating system counters and probes installed utilities. It never starts a model, installs a driver, requests administrator privileges or runs a memory bandwidth test.

## Reading a report

- Memory capacity, free memory and disk space use binary GiB. Model download sizes use decimal GB. A volume with 10 GiB free can hold roughly 10.74 GB before overhead.
- `ramGB` is limited by the current process's detected memory constraint where available. `freeRamGB` starts with [Node's available memory reading](https://nodejs.org/api/process.html#processavailablememory). A separate Ollama service can run in a different cgroup or user session.
- `diskGB` is free space on the filesystem containing the client-side `OLLAMA_MODELS` path or the home directory. Missing subdirectories use the nearest existing parent. The [Ollama service may use a different volume](https://docs.ollama.com/faq). Always check daemon storage before a large pull. A local capacity check cannot account for shared layers or concurrent downloads.
- `cores` counts physical cores reported to the operating system when available. `threads` counts visible logical CPUs. A virtual machine can expose different topology from its host. `clockMHz` uses the largest positive reported CPU frequency in the snapshot. Linux prefers the allowed processors' `cpu MHz` fields, with Node's CPU speeds as a fallback. These values can reflect a guest or nominal clock.
- `bandwidthGBs` in decimal GB/s, `tflops` in TFLOP/s and system `watts` remain unknown in a native scan. Supply measured values or explicit scenario assumptions in Hardware Lab. A live sensor reading on a GPU covers that device only.
- Null or missing values indicate unavailable readings. Empty lists mean the scan could not confirm any entries. A missing device, binary or driver in the report may still exist behind a permissions boundary.

## Detection matrix

| Source | Signals | Limits |
| --- | --- | --- |
| Linux | CPU model, flags, socket and core IDs, hwmon CPU package sensors, PCI graphics, DRM, AMD GPU temperature, board power and memory | When available, `lspci` associates graphics controllers with DRM nodes. AMD dedicated memory is only counted for recognizable discrete products. A driverless card may only expose its name. |
| Windows | CPU model, physical core counts, video controller names and driver versions via fixed PowerShell CIM queries | [Processor architecture code 12](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-processor) identifies an ARM64 host even when the executable runs under emulation. [AdapterRAM is a 32-bit field](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-videocontroller). SiliconFit leaves uncertain capacities unknown. It does not change execution policy. |
| macOS | CPU information through sysctl and graphics information through [system_profiler](https://education.apple.com/story/250015353) | Apple M-series and [A-series](https://www.apple.com/macbook-neo/specs/) graphics use unified system memory. Intel integrated graphics share system RAM. Recognized discrete VRAM is counted separately. Free VRAM is usually unavailable. |
| NVIDIA on Linux and Windows | [nvidia-smi](https://docs.nvidia.com/deploy/nvidia-smi/index.html) per-device total and free VRAM, driver, temperature, board watts, graphics clock and utilization | Fields can be missing. Recognized integrated NVIDIA SoCs have a single memory pool. MIG partition assignment and display reservations remain unverified. |
| AMD on Linux | [amdgpu sysfs counters](https://docs.kernel.org/gpu/amdgpu/driver-misc.html) for VRAM total and used | A recognized APU's reserved aperture is never added to system RAM. Unknown discrete status yields unknown memory. |

Each visible card has its own entry. Dedicated VRAM is separate from host memory. Unified and shared graphics draw from a common pool. Mixed-vendor scheduling and cross-device bandwidth require runtime evidence. Review mixed configurations manually before planning a split across cards.

## Linux resource limits

The scanner intersects `/proc/cpuinfo` with the process's [CPU affinity](https://man7.org/linux/man-pages/man5/proc_pid_status.5.html). Physical counts use unique socket and core pairs. A partial topology leaves the physical count unknown. On heterogeneous systems only instruction flags common to all allowed processors are reported. A CPU time quota can still throttle those threads. Background CPU utilization covers the OS counters exposed to Node.

For a standard [cgroup v2](https://docs.kernel.org/admin-guide/cgroup-v2.html) mount, SiliconFit checks each readable `memory.max` from the process group to the visible root. The smallest constraint caps capacity. At every level, the nonnegative difference between `memory.max` and `memory.current` also bounds available RAM. For example, a 4 GiB child with 3 GiB left inside a parent with 1 GiB left can plan for at most 1 GiB free. This conservative estimate includes pressure from siblings and reclaimable cache. RAM samples reflect the resulting budget pressure. Unreadable groups, other mount locations and cgroup v1 rely on Node's figures. Cgroup names stay local and never enter the report.

## Acceleration and runtime discovery

The CPU is the conservative fallback. The planner currently considers all cards associated with a backend, so partial visibility can make a whole-device memory budget unsafe.

- CUDA requires a positive compute capability for every NVIDIA utility record. A reported prohibited compute mode or enabled MIG partition blocks automatic selection. Older drivers can omit those fields. An explicit [CUDA visibility list](https://docs.nvidia.com/cuda/cuda-programming-guide/05-appendices/environment-variables.html) must enumerate every observed numeric index exactly once. Partial lists, UUID selectors and disabled devices keep CUDA out of automatic planning. The report retains the physical inventory.
- ROCm requires a separate `gfx` agent in `rocminfo` for each observed AMD card. CPU agent names are ignored. Active ROCm or HIP visibility selectors prevent automatic pooling. The [Instinct MI300A](https://www.amd.com/en/products/accelerators/instinct/mi300/mi300a.html) uses a unified pool.
- Metal requires positive profiler evidence for each reported GPU. The parser accepts the Metal support, family and GPU family support fields and rejects contradictory evidence.
- Vulkan and SYCL are listed as candidates only when `vulkaninfo --summary` or `sycl-ls` enumerates a GPU.

None of these probes proves a specific build can offload a particular model. Benchmark results record the observed backend separately. DirectML, OpenVINO and NPU execution remain unverified.

The scan looks for Ollama, llama.cpp tools, MLX LM, LM Studio's lms and Jan in standard binary directories and absolute PATH entries. It reports names without paths. An app bundle, virtual environment or service can be installed without a visible CLI. Local model inventory requires Ollama running on IPv4 loopback port 11434.

## Privacy and validation

Raw reports can reveal an unusual hardware combination. Inspect a report before sharing it. Open Data uses its own restricted schema and explicit export. No host names, network addresses, serial numbers or unique device IDs belong in a report. Keep installed tools and PATH directories trusted. The scanner avoids shell interpolation, ignores relative PATH entries and limits probe time and output.

The native tests exercise the current host scan and use fixtures for Windows CIM, Apple memory, NVIDIA counters and masks, AMD agents, Linux CPU topology, nested cgroups, PCI fallback and driver errors. On the Linux x64 development VM, running the CLI under `taskset -c 0-7`, `taskset -c 0` and `taskset -c 2,5` yielded 8, 1 and 2 logical processors respectively. Only a test on the relevant physical device can establish that a vendor utility and driver work together.

## Optional web detection

Open **Detect device** and choose **Scan locally**. The simulator reads browser signals in the current tab only. Neither the scan nor a user-entered value is sent to SiliconFit. The OS can be ambiguous, for example on a tablet requesting desktop sites. The web app uses the generic Mobile profile if a mobile flag conflicts with desktop hints. A missing bit width leaves the architecture unknown. An explicit iPad label selects iPadOS. An optional device model string and the browser architecture come from [client hints](https://developer.mozilla.org/en-US/docs/Web/API/NavigatorUAData/getHighEntropyValues). A [logical processor count](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/hardwareConcurrency) is never used as a physical core count. [Reported memory](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/deviceMemory) can be rounded and capped. It remains outside the calculation until you enter a value.

The scan tries [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/GPUAdapter/info), then a [WebGL renderer label](https://developer.mozilla.org/en-US/docs/Web/API/WEBGL_debug_renderer_info) if available. A renderer may be virtual, generic or masked. Software renderer labels do not populate the GPU. The scan has no way to confirm VRAM, the active inference backend, free RAM, the physical CPU model or an application's memory entitlement. The initial simulation selects CPU. Edit the result in Hardware Lab or import a native scan. Treat exported reports as private.

For Android, iOS, iPadOS and other mobile presets the planner evaluates memory only. The optional per-app cap constrains RAM in addition to the system reserve. With unknown RAM it can be used as an explicit standalone budget. Actual process limits, available storage, throttling and inference runtimes vary. An experimental result is a candidate for testing. No mobile runtime, install path or speed is certified.

A recognizable GPU product token can seed a local hardware search. The user chooses a record and then selects an acceleration backend. This lookup does not send the adapter string to a manufacturer or inspect native drivers. An ambiguous renderer can match several notebook and desktop products.
