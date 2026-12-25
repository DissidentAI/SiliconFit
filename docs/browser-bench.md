# Browser inference · sf-browser-stories-v1

Open [Benchmark](https://dissidentai.github.io/SiliconFit/#benchmark) on a phone or computer. Choose CPU JavaScript or WebGPU and press **Run browser test**. The test is opt-in. Without a local file it retrieves [Stories260K](https://huggingface.co/ggml-org/models/blob/499bc8821c6b12b4e53c5bffcb21ec206f212d81/tinyllamas/stories260K.gguf) from Hugging Face. The file host sees a normal network request including your IP. No credentials, referrer, user prompt or measurement is sent by the app. For offline use, save that exact GGUF and select it in the file picker. The app checks 1,185,376 bytes and SHA-256 `270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d` before reading any tensors. SiliconFit distributes no weights.

This is a small correctness and latency test. It uses a purpose-built five-layer F32 decoder with 64-wide embeddings, eight query heads, four KV heads, rotary position embeddings, a 172-wide gated feed-forward block and a 512-token vocabulary. Fixed offsets are valid only for these verified weights. No general GGUF parser or downloaded code is used. For everyday models use the native engines.

- Each pass starts with fresh cache contents, BOS and the token for “Once”. The decoder must reproduce all 16 greedy tokens from llama.cpp b13705. A mismatch discards the timings. The test performs one warm-up and three timed passes. It stops on a hidden tab, cancellation or a 30-second timeout. A synchronous CPU pass can finish before cancellation takes effect.
- The measured interval includes the two-token prompt, greedy selection and any GPU submission and readback. WebGPU executes one 64-invocation workgroup per forward pass with 17 dispatches. Setup, downloads, compilation, UI delays and result verification are outside the timer. Scores are 16 divided by elapsed seconds, with median and unscaled median absolute deviation. A coarse browser timer, power management, warm-up and thermal throttling can dominate. Zero-length timings are rejected. The current web interface warns if MAD exceeds 15% of the median or any individual rate differs from the median by more than 35%. With only three samples, a single outlier can otherwise be hidden. This is a heuristic, not a confidence interval.
- Compare only like implementations and protocol versions. WebGPU fallback adapters are labelled separately. Even a non-fallback report cannot establish a specific physical GPU. This workload has low parallelism and cannot predict full-size model speed. No value enters model ranking, CPU calibration or the public leaderboard.
- JSON export requires an explicit click. It contains only the protocol, implementation, fallback flag when available, public weight digest, token and warm-up counts, three durations, median and MAD. No hardware fingerprint or filename is recorded.

## Reproduce

After `npm ci` and `npm run build`, provide the exact local fixture.

```sh
node scripts/offline.mjs
node scripts/check-browser.mjs /path/to/stories260K.gguf --yes
# Add --webgpu on a browser with a working adapter.
llama-completion -m stories260K.gguf -p Once --temp 0 -n 16 -t 1 -c 128 --no-warmup --no-display-prompt --no-conversation --repeat-penalty 1
```

With that model, tokenizing the concatenated prompt and completion with llama-tokenize gives BOS 1, prompt 403, then 407, 261, 378, 432, 383, 286, 261, 376, 298, 315, 421, 395, 317, 426, 338, 401. The offline Chromium test checks the output, export fields, median, layout and absence of HTTP requests. Local validation included Chromium on Linux x64 using JavaScript and a software WebGPU adapter. A 320-pixel viewport exercises the layout. Physical Android and iOS validation remains open.
