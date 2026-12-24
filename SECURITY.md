# Security policy

The current alpha on main receives fixes. Please use GitHub private vulnerability reporting if available. Otherwise open a public issue requesting a private contact channel without publishing exploit details or private data. Include affected version, platform, potential impact and a minimal sanitized reproduction privately.

## Trust boundaries

- The website processes configuration in the browser. The desktop server listens only on a random IPv4 loopback port. It checks Host, Origin and a launch-specific token for local API POSTs, limits input sizes and exposes fixed operations. There is no remote control mode or arbitrary shell command endpoint. Treat other software on your machine as part of the trust boundary. Do not forward the port.
- Desktop probes utilities installed by the user or operating system. Keep PATH, Ollama on port 11434, the browser and llama.cpp trusted and updated. Avoid unknown GGUF files and local model aliases. Model files are inputs to native parsers. No model repository code is executed by SiliconFit.
- Ollama manages layer verification and resumption. SiliconFit compares the local manifest digest to the catalogue after pulling. A changed tag may already have been stored by Ollama when verification fails. Review or remove it in Ollama. Never start it automatically.
- Hardware scans are private, including device labels. The local benchmark store contains the last 100 runs and their technical profiles. Stop all clients before removing the user-owned file at ~/.siliconfit/measurements-v1.json to reset it. Concurrent writers from separate processes are unsupported.
- The client does not upload benchmarks or prompts. A GitHub contribution is public and attributable to your account. Even coarsened combinations of unusual hardware can be identifying. Inspect every value and the data license before choosing to share.
- Model downloads, user-opened links, website hosting and maintainer catalogue refreshes involve third parties. Network endpoints can observe connection metadata. The project does not place IP addresses in Open Data.
- Install releases manually. Check [distribution and signing limits](docs/release.md). Only trusted maintainers may approve changes to workflows and release files. Use read-only permissions for PR evaluation. Never supply production tokens to contributor code.
