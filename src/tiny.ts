// This kernel is specific to one SHA-256-pinned F32 GGUF. Never interpret untrusted offsets.
export const tinyURL =
  'https://huggingface.co/ggml-org/models/resolve/499bc8821c6b12b4e53c5bffcb21ec206f212d81/tinyllamas/stories260K.gguf'
export const tinyHash = '270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d'
export const bytes = 1185376
// Independent greedy completion by llama-completion b13705 with BOS + Once.
export const expected = [407, 261, 378, 432, 383, 286, 261, 376, 298, 315, 421, 395, 317, 426, 338, 401]

export async function loadTiny(file: File | null, signal: AbortSignal) {
  const data = new Uint8Array(bytes)
  if (file) {
    if (file.size !== bytes) throw Error('size')
    data.set(new Uint8Array(await file.arrayBuffer()))
  } else {
    const response = await fetch(tinyURL, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok || !response.body) throw Error('download')
    const reader = response.body.getReader()
    let offset = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        if (offset + value.byteLength > bytes) throw Error('size')
        data.set(value, offset)
        offset += value.byteLength
      }
      if (offset !== bytes) throw Error('size')
    } finally {
      await reader.cancel()
    }
  }
  signal.throwIfAborted()
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  if (Array.from(digest, (n) => n.toString(16).padStart(2, '0')).join('') !== tinyHash)
    throw Error('hash')
  return new Float32Array(data.buffer, 14176)
}

export function verifyTokens(ids: ArrayLike<number>) {
  if (ids.length !== expected.length || expected.some((id, i) => id !== ids[i])) throw Error('tokens')
}
export function tinyCPU(w: Float32Array) {
  const vec = (n = 64) => new Float32Array(n)
  const k = vec(5 * 17 * 32),
    v = vec(k.length),
    x = vec(),
    z = vec(),
    q = vec(),
    att = vec(),
    scores = vec(17),
    gate = vec(172),
    up = vec(172),
    logits = vec(512)
  function project(base: number, input: Float32Array, out: Float32Array) {
    for (let i = 0; i < out.length; i++) {
      let sum = 0
      for (let j = 0; j < input.length; j++) sum += input[j] * w[base++]
      out[i] = sum
    }
  }
  function norm(base: number) {
    let sum = 0
    for (let i = 0; i < 64; i++) sum += x[i] * x[i]
    const s = 1 / Math.sqrt(1e-5 + sum / 64)
    for (let i = 0; i < 64; i++) z[i] = s * x[i] * w[base + i]
  }
  function rotate(a: Float32Array, pos: number) {
    for (let i = 0; i < a.length; i += 2) {
      const theta = pos / 10 ** ((i % 8) / 2),
        c = Math.cos(theta),
        s = Math.sin(theta),
        a0 = a[i]
      a[i] = a0 * c - a[i + 1] * s
      a[i + 1] = a0 * s + a[i + 1] * c
    }
  }
  return () => {
    let token = 1
    const ids: number[] = []
    for (let pos = 0; pos < 17; pos++) {
      x.set(w.subarray(token * 64, token * 64 + 64))
      for (let l = 0; l < 5; l++) {
        const base = 65600 + l * 45440,
          offset = (l * 17 + pos) * 32
        norm(base + 12288)
        const key = k.subarray(offset, offset + 32)
        project(base, z, q)
        project(base + 4096, z, key)
        project(base + 6144, z, v.subarray(offset, offset + 32))
        rotate(q, pos)
        rotate(key, pos)
        for (let h = 0; h < 8; h++) {
          const start = l * 17 * 32 + Math.floor(h / 2) * 8
          let max = -Infinity
          for (let t = 0; t <= pos; t++) {
            let dot = 0
            for (let d = 0; d < 8; d++) dot += q[h * 8 + d] * k[start + t * 32 + d]
            scores[t] = dot / Math.sqrt(8)
            max = Math.max(max, scores[t])
          }
          let total = 0
          for (let t = 0; t <= pos; t++) total += scores[t] = Math.exp(scores[t] - max)
          for (let d = 0; d < 8; d++) {
            let sum = 0
            for (let t = 0; t <= pos; t++) sum += scores[t] * v[start + t * 32 + d]
            att[h * 8 + d] = sum / total
          }
        }
        project(base + 8192, att, z)
        for (let i = 0; i < 64; i++) x[i] += z[i]
        norm(base + 45376)
        project(base + 12352, z, gate)
        project(base + 34368, z, up)
        for (let i = 0; i < 172; i++) gate[i] = (up[i] * gate[i]) / (1 + Math.exp(-gate[i]))
        project(base + 23360, gate, z)
        for (let i = 0; i < 64; i++) x[i] += z[i]
      }
      if (!pos) {
        token = 403
        continue
      }
      norm(32768)
      project(32832, z, logits)
      token = 0
      for (let i = 1; i < 512; i++) if (logits[i] > logits[token]) token = i
      ids.push(token)
    }
    return ids
  }
}

// Three samples can have a small MAD even when one trial is much slower or faster.
export function browserVariation(result: {
  milliseconds: number[]
  medianTps: number
  madTps: number
}) {
  return (
    result.madTps > 0.15 * result.medianTps ||
    result.milliseconds.some((ms) => Math.abs(16000 / ms - result.medianTps) > 0.35 * result.medianTps)
  )
}
