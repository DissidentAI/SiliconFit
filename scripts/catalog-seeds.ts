// Audited links between public Ollama tags and upstream model cards.
// Only add local, non-cloud tags with known KV geometry. Roles are editorial.
export interface Seed {
  repo: string
  family: string
  name: string
  tags: string[]
  roles: string
  tools?: boolean
  activeB?: number
  // A specific conversion can carry a lower limit than the original HF card.
  contextCaps?: Record<string, number>
  // Public geometry reference where the authoritative weights require a login.
  configRepo?: string
  quality?: { protocol: string; metric: string; value: number }[]
}

function quality(protocol: string, metric: string, value: number) {
  return [{ protocol, metric, value }]
}
const qwenRoles = 'general coding reasoning agents translation science'
const visionRoles = 'general documents rag translation writing multimodal'
const llamaRoles = 'general agents writing translation rag'
const variants = (id: string, formats: string[]) => [id, ...formats.map((f) => id + '-' + f)]
const i8 = ['instruct-q8_0']
const small = ['instruct-q2_K', 'instruct-q3_K_M', 'instruct-q5_K_M', 'instruct-q6_K']
const defaultQ4 = [...small, ...i8, 'instruct-fp16']
const quantized = ['q2_K', 'q3_K_M', 'q4_K_M', 'q5_K_M', 'q6_K', 'q8_0']
const full = [...quantized, 'fp16']
const standard = ['q4_K_M', 'q8_0', 'fp16']
// Explicit formats only. Default aliases can point at later revisions or different quantizations.
const formats = (prefix: string, formats: string[] = full) => formats.map((q) => prefix + '-' + q)
const q8 = ['q8_0']
const g8 = ['it-q8_0']
const familyLlama = 'Llama'

const general = 'general writing translation documents rag'
export const seeds: Seed[] = [
  {
    repo: 'HuggingFaceTB/SmolLM2-135M-Instruct',
    family: 'SmolLM',
    name: 'SmolLM2 135M',
    tags: variants('smollm2:135m', [...small, 'instruct-q4_K_M', ...i8]),
    roles: 'general',
  },
  {
    repo: 'HuggingFaceTB/SmolLM2-360M-Instruct',
    family: 'SmolLM',
    name: 'SmolLM2 360M',
    tags: variants('smollm2:360m', [...small, 'instruct-q4_K_M', ...i8]),
    roles: 'general',
  },
  {
    repo: 'HuggingFaceTB/SmolLM2-1.7B-Instruct',
    family: 'SmolLM',
    name: 'SmolLM2 1.7B',
    tags: variants('smollm2:1.7b', [...small, 'instruct-q4_K_M', 'instruct-fp16']),
    roles: 'general writing',
  },
  ...['0.5', '1.5', '3', '7', '14', '32', '72'].map((n) => ({
    repo: 'Qwen/Qwen2.5-' + n + 'B-Instruct',
    family: 'Qwen',
    name: 'Qwen2.5 ' + n + 'B',
    tags:
      Number(n) <= 7
        ? variants('qwen2.5:' + n + 'b', defaultQ4)
        : formats('qwen2.5:' + n + 'b-instruct'),
    roles: 'general translation documents writing rag',
  })),
  ...['1.5', '7', '72'].map((n) => ({
    repo: 'Qwen/Qwen2-Math-' + n + 'B-Instruct',
    family: 'Qwen',
    name: 'Qwen2 Math ' + n + 'B',
    tags: formats('qwen2-math:' + n + 'b-instruct'),
    roles: 'reasoning science',
  })),
  ...['0.6', '1.7', '8', '14', '32'].map((n) => ({
    repo: 'Qwen/Qwen3-' + n + 'B',
    family: 'Qwen',
    name: 'Qwen3 ' + n + 'B',
    tags: variants('qwen3:' + n + 'b', [...q8, 'fp16']),
    roles: qwenRoles,
    tools: true,
  })),
  {
    repo: 'Qwen/Qwen3-4B-Instruct-2507',
    family: 'Qwen',
    name: 'Qwen3 4B Instruct',
    tags: ['qwen3:4b-instruct', 'qwen3:4b-instruct-2507-q8_0', 'qwen3:4b-instruct-2507-fp16'],
    roles: 'general agents translation documents rag',
    tools: true,
    quality: quality('Qwen3 4B 2507', 'MMLU-Pro', 69.6),
  },
  {
    repo: 'Qwen/Qwen3-30B-A3B-Instruct-2507',
    family: 'Qwen',
    name: 'Qwen3 30B A3B',
    tags: [
      'qwen3:30b-instruct',
      'qwen3:30b-a3b-instruct-2507-q8_0',
      'qwen3:30b-a3b-instruct-2507-fp16',
    ],
    roles: 'general agents coding translation documents rag',
    tools: true,
    activeB: 3.3,
    quality: quality('Qwen3 30B 2507', 'MMLU-Pro', 78.4),
  },
  {
    repo: 'Qwen/Qwen3-4B-Thinking-2507',
    family: 'Qwen',
    name: 'Qwen3 4B Thinking',
    tags: ['qwen3:4b-thinking', 'qwen3:4b-thinking-2507-q8_0', 'qwen3:4b-thinking-2507-fp16'],
    roles: 'reasoning science',
  },
  ...['0.5', '1.5', '3', '7', '14', '32'].map((n) => ({
    repo: 'Qwen/Qwen2.5-Coder-' + n + 'B-Instruct',
    family: 'Qwen',
    name: 'Qwen2.5 Coder ' + n + 'B',
    tags: variants('qwen2.5-coder:' + n + 'b', defaultQ4),
    roles: 'coding',
  })),
  {
    repo: 'google/gemma-3-270m-it',
    configRepo: 'unsloth/gemma-3-270m-it',
    family: 'Gemma',
    name: 'Gemma 3 270M',
    tags: ['gemma3:270m', 'gemma3:270m-it-bf16', 'gemma3:270m-it-fp16'],
    roles: 'general',
  },
  ...['1', '4', '12', '27'].map((n) => ({
    repo: 'google/gemma-3-' + n + 'b-it',
    configRepo: 'unsloth/gemma-3-' + n + 'b-it',
    family: 'Gemma',
    name: 'Gemma 3 ' + n + 'B',
    tags: variants('gemma3:' + n + 'b', [...g8, n === '1' ? 'it-fp16' : 'it-bf16']),
    roles: n === '1' ? 'general translation writing' : visionRoles,
  })),
  ...['1', '3'].map((n) => ({
    repo: 'meta-llama/Llama-3.2-' + n + 'B-Instruct',
    configRepo: 'unsloth/Llama-3.2-' + n + 'B-Instruct',
    family: familyLlama,
    name: 'Llama 3.2 ' + n + 'B',
    tags: variants('llama3.2:' + n + 'b', [
      ...small,
      ...(n === '1' ? ['instruct-q4_K_M'] : i8),
      'instruct-fp16',
    ]),
    roles: llamaRoles,
    tools: true,
  })),
  ...['8', '70'].map((n) => ({
    repo: 'meta-llama/Llama-3.1-' + n + 'B-Instruct',
    configRepo: 'unsloth/' + (n === '70' ? 'Meta-' : '') + 'Llama-3.1-' + n + 'B-Instruct',
    family: familyLlama,
    name: 'Llama 3.1 ' + n + 'B',
    tags: variants('llama3.1:' + n + 'b', defaultQ4),
    roles: llamaRoles,
    tools: true,
  })),
  ...['1.5', '7', '14', '32'].map((n, i) => ({
    repo: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-' + n + 'B',
    family: 'DeepSeek',
    name: 'DeepSeek R1 ' + n + 'B',
    tags: variants('deepseek-r1:' + n + 'b', ['qwen-distill-q8_0', 'qwen-distill-fp16']),
    roles: 'reasoning science',
    quality: quality('DeepSeek R1 Distill', 'AIME 2024 pass@1', [28.9, 55.5, 69.7, 72.6][i]),
  })),
  {
    repo: 'deepseek-ai/DeepSeek-R1-0528-Qwen3-8B',
    family: 'DeepSeek',
    name: 'DeepSeek R1 8B',
    tags: variants('deepseek-r1:8b', ['0528-qwen3-q8_0', '0528-qwen3-fp16']),
    roles: 'reasoning science',
    quality: quality('DeepSeek R1 0528', 'AIME 2024 pass@1', 86),
  },
  {
    repo: 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B',
    family: 'DeepSeek',
    name: 'DeepSeek R1 70B',
    tags: [
      'deepseek-r1:70b',
      'deepseek-r1:70b-llama-distill-q8_0',
      'deepseek-r1:70b-llama-distill-fp16',
    ],
    roles: 'reasoning science',
  },
  {
    repo: 'microsoft/phi-4',
    family: 'Phi',
    name: 'Phi 4 14B',
    tags: variants('phi4:14b', [...q8, 'fp16']),
    roles: 'general reasoning science',
  },
  {
    repo: 'microsoft/Phi-4-mini-instruct',
    family: 'Phi',
    name: 'Phi-4 Mini 3.8B',
    tags: variants('phi4-mini:3.8b', q8),
    contextCaps: { 'phi4-mini:3.8b-q8_0': 4096 },
    roles: 'general reasoning science agents',
    tools: true,
    quality: quality('Phi-4 Mini', 'MMLU 5-shot', 67.3),
  },
  {
    repo: 'mistralai/Mistral-7B-Instruct-v0.3',
    family: 'Mistral',
    name: 'Mistral 7B',
    tags: [
      ...variants('mistral:7b', i8),
      ...formats('mistral:7b-instruct-v0.3', ['q2_K', 'q3_K_M', 'q5_K_M', 'q6_K', 'fp16']),
    ],
    roles: 'general agents writing documents rag',
    tools: true,
  },
  {
    repo: 'openai/gpt-oss-20b',
    family: 'GPT-OSS',
    name: 'GPT-OSS 20B',
    tags: ['gpt-oss:20b'],
    activeB: 3.6,
    roles: 'reasoning coding science agents',
    tools: true,
  },
  {
    repo: 'openai/gpt-oss-120b',
    family: 'GPT-OSS',
    name: 'GPT-OSS 120B',
    tags: ['gpt-oss:120b'],
    activeB: 5.1,
    roles: 'reasoning coding science agents',
    tools: true,
  },
  ...['0.5', '1.5', '7', '72'].map((n) => ({
    repo: 'Qwen/Qwen2-' + n + 'B-Instruct',
    name: 'Qwen2 ' + n + 'B',
    family: 'Qwen',
    tags: formats('qwen2:' + n + 'b-instruct'),
    roles: general,
  })),
  ...['135M', '360M', '1.7B'].map((n) => ({
    repo: 'HuggingFaceTB/SmolLM-' + n + '-Instruct',
    name: 'SmolLM ' + n,
    family: 'SmolLM',
    tags: formats('smollm:' + n.toLowerCase() + '-instruct-v0.2'),
    roles: 'general',
  })),
  {
    repo: 'Qwen/Qwen3-4B',
    name: 'Qwen3 4B',
    family: 'Qwen',
    tags: formats('qwen3:4b', standard),
    roles: qwenRoles,
  },
  {
    repo: 'Qwen/Qwen3-30B-A3B',
    name: 'Qwen3 30B A3B Hybrid',
    family: 'Qwen',
    tags: formats('qwen3:30b-a3b', standard),
    activeB: 3.3,
    roles: qwenRoles,
  },
  {
    repo: 'Qwen/Qwen3-30B-A3B-Thinking-2507',
    name: 'Qwen3 30B A3B Thinking',
    family: 'Qwen',
    tags: formats('qwen3:30b-a3b-thinking-2507', standard),
    activeB: 3.3,
    roles: 'reasoning science',
  },
  {
    repo: 'Qwen/Qwen3-235B-A22B',
    name: 'Qwen3 235B A22B Hybrid',
    family: 'Qwen',
    tags: formats('qwen3:235b-a22b', standard),
    activeB: 22,
    roles: qwenRoles,
  },
  {
    repo: 'Qwen/Qwen3-235B-A22B-Instruct-2507',
    name: 'Qwen3 235B A22B Instruct',
    family: 'Qwen',
    tags: formats('qwen3:235b-a22b-instruct-2507', ['q4_K_M', 'q8_0']),
    activeB: 22,
    roles: qwenRoles,
  },
  {
    repo: 'Qwen/Qwen3-235B-A22B-Thinking-2507',
    name: 'Qwen3 235B A22B Thinking',
    family: 'Qwen',
    tags: formats('qwen3:235b-a22b-thinking-2507', standard),
    activeB: 22,
    roles: 'reasoning science',
  },
  {
    repo: 'Qwen/Qwen3-Coder-480B-A35B-Instruct',
    name: 'Qwen3 Coder 480B A35B',
    family: 'Qwen',
    tags: formats('qwen3-coder:480b-a35b', standard),
    activeB: 35,
    roles: 'coding agents',
  },
  {
    repo: 'Qwen/Qwen3-Coder-30B-A3B-Instruct',
    name: 'Qwen3 Coder 30B A3B',
    family: 'Qwen',
    tags: formats('qwen3-coder:30b-a3b', ['q8_0', 'fp16']),
    activeB: 3.3,
    roles: 'coding agents',
  },
  {
    repo: 'Qwen/QwQ-32B',
    name: 'QwQ 32B',
    family: 'Qwen',
    tags: formats('qwq:32b', standard),
    roles: 'reasoning science',
  },
  {
    repo: 'meta-llama/Llama-3.1-405B-Instruct',
    configRepo: 'RedHatAI/Meta-Llama-3.1-405B-Instruct-FP8',
    name: 'Llama 3.1 405B',
    family: 'Llama',
    tags: formats('llama3.1:405b-instruct'),
    roles: llamaRoles,
  },
  {
    repo: 'meta-llama/Llama-3.3-70B-Instruct',
    configRepo: 'unsloth/Llama-3.3-70B-Instruct',
    name: 'Llama 3.3 70B',
    family: 'Llama',
    tags: formats('llama3.3:70b-instruct'),
    roles: llamaRoles,
  },
  ...['2', '9', '27'].map((n) => ({
    repo: 'google/gemma-2-' + n + 'b-it',
    configRepo: 'unsloth/gemma-2-' + n + 'b-it',
    name: 'Gemma 2 ' + n + 'B',
    family: 'Gemma',
    tags: formats('gemma2:' + n + 'b-instruct', quantized),
    roles: general,
  })),
  {
    repo: 'microsoft/Phi-3-mini-4k-instruct',
    name: 'Phi 3 Mini 4K',
    family: 'Phi',
    tags: formats('phi3:3.8b-mini-4k-instruct'),
    roles: 'general reasoning coding',
  },
  {
    repo: 'microsoft/Phi-3-medium-4k-instruct',
    name: 'Phi 3 Medium 4K',
    family: 'Phi',
    tags: formats('phi3:14b-medium-4k-instruct'),
    roles: 'general reasoning coding',
  },
  {
    repo: 'deepseek-ai/DeepSeek-R1-Distill-Llama-8B',
    name: 'DeepSeek R1 Distill Llama 8B',
    family: 'DeepSeek',
    tags: formats('deepseek-r1:8b-llama-distill', standard),
    roles: 'reasoning science',
  },
  {
    repo: 'mistralai/Mixtral-8x7B-Instruct-v0.1',
    name: 'Mixtral 8×7B',
    family: 'Mistral',
    tags: formats('mixtral:8x7b-instruct-v0.1'),
    activeB: 12.9,
    roles: general,
  },
  {
    repo: 'mistralai/Mixtral-8x22B-Instruct-v0.1',
    name: 'Mixtral 8×22B',
    family: 'Mistral',
    tags: formats('mixtral:8x22b-instruct-v0.1'),
    activeB: 39,
    roles: general,
  },
]
