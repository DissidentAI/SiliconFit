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
const compact = ['instruct-q2_K', 'instruct-q5_K_M', ...i8]
const q8 = ['q8_0']
const g8 = ['it-q8_0']
const familyLlama = 'Llama'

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
    tags: variants('smollm2:1.7b', [...small, 'instruct-q4_K_M']),
    roles: 'general writing',
  },
  ...['0.5', '1.5', '3', '7'].map((n) => ({
    repo: 'Qwen/Qwen2.5-' + n + 'B-Instruct',
    family: 'Qwen',
    name: 'Qwen2.5 ' + n + 'B',
    tags: variants('qwen2.5:' + n + 'b', compact),
    roles: 'general translation documents writing rag',
  })),
  ...['1.5', '7'].map((n) => ({
    repo: 'Qwen/Qwen2-Math-' + n + 'B-Instruct',
    family: 'Qwen',
    name: 'Qwen2 Math ' + n + 'B',
    tags: ['qwen2-math:' + n + 'b-instruct-q4_K_M', 'qwen2-math:' + n + 'b-instruct-q8_0'],
    roles: 'reasoning science',
  })),
  ...['0.6', '1.7', '8', '14', '32'].map((n) => ({
    repo: 'Qwen/Qwen3-' + n + 'B',
    family: 'Qwen',
    name: 'Qwen3 ' + n + 'B',
    tags: variants('qwen3:' + n + 'b', n === '8' ? [...q8, 'fp16'] : q8),
    roles: qwenRoles,
    tools: true,
  })),
  {
    repo: 'Qwen/Qwen3-4B-Instruct-2507',
    family: 'Qwen',
    name: 'Qwen3 4B Instruct',
    tags: ['qwen3:4b-instruct', 'qwen3:4b-instruct-2507-q8_0'],
    roles: 'general agents translation documents rag',
    tools: true,
    quality: quality('Qwen3 4B 2507', 'MMLU-Pro', 69.6),
  },
  {
    repo: 'Qwen/Qwen3-30B-A3B-Instruct-2507',
    family: 'Qwen',
    name: 'Qwen3 30B A3B',
    tags: ['qwen3:30b-instruct', 'qwen3:30b-a3b-instruct-2507-q8_0'],
    roles: 'general agents coding translation documents rag',
    tools: true,
    activeB: 3.3,
    quality: quality('Qwen3 30B 2507', 'MMLU-Pro', 78.4),
  },
  {
    repo: 'Qwen/Qwen3-4B-Thinking-2507',
    family: 'Qwen',
    name: 'Qwen3 4B Thinking',
    tags: ['qwen3:4b-thinking', 'qwen3:4b-thinking-2507-q8_0'],
    roles: 'reasoning science',
  },
  ...['0.5', '1.5', '3', '7', '14', '32'].map((n) => ({
    repo: 'Qwen/Qwen2.5-Coder-' + n + 'B-Instruct',
    family: 'Qwen',
    name: 'Qwen2.5 Coder ' + n + 'B',
    tags: variants('qwen2.5-coder:' + n + 'b', Number(n) <= 3 ? compact : i8),
    roles: 'coding',
  })),
  {
    repo: 'google/gemma-3-270m-it',
    configRepo: 'unsloth/gemma-3-270m-it',
    family: 'Gemma',
    name: 'Gemma 3 270M',
    tags: ['gemma3:270m', 'gemma3:270m-it-bf16'],
    roles: 'general',
  },
  ...['1', '4', '12', '27'].map((n) => ({
    repo: 'google/gemma-3-' + n + 'b-it',
    configRepo: 'unsloth/gemma-3-' + n + 'b-it',
    family: 'Gemma',
    name: 'Gemma 3 ' + n + 'B',
    tags: variants('gemma3:' + n + 'b', n === '4' ? [...g8, 'it-bf16'] : g8),
    roles: n === '1' ? 'general translation writing' : visionRoles,
  })),
  ...['1', '3'].map((n) => ({
    repo: 'meta-llama/Llama-3.2-' + n + 'B-Instruct',
    configRepo: 'unsloth/Llama-3.2-' + n + 'B-Instruct',
    family: familyLlama,
    name: 'Llama 3.2 ' + n + 'B',
    tags: variants('llama3.2:' + n + 'b', [...small, ...(n === '1' ? ['instruct-q4_K_M'] : i8)]),
    roles: llamaRoles,
    tools: true,
  })),
  ...['8', '70'].map((n) => ({
    repo: 'meta-llama/Llama-3.1-' + n + 'B-Instruct',
    configRepo: 'unsloth/' + (n === '70' ? 'Meta-' : '') + 'Llama-3.1-' + n + 'B-Instruct',
    family: familyLlama,
    name: 'Llama 3.1 ' + n + 'B',
    tags: variants(
      'llama3.1:' + n + 'b',
      n === '8'
        ? [
            'instruct-q2_K',
            'instruct-q3_K_M',
            'instruct-q5_K_M',
            'instruct-q6_K',
            ...i8,
            'instruct-fp16',
          ]
        : i8,
    ),
    roles: llamaRoles,
    tools: true,
  })),
  ...['1.5', '7', '14', '32'].map((n, i) => ({
    repo: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-' + n + 'B',
    family: 'DeepSeek',
    name: 'DeepSeek R1 ' + n + 'B',
    tags: variants('deepseek-r1:' + n + 'b', ['qwen-distill-q8_0']),
    roles: 'reasoning science',
    quality: quality('DeepSeek R1 Distill', 'AIME 2024 pass@1', [28.9, 55.5, 69.7, 72.6][i]),
  })),
  {
    repo: 'deepseek-ai/DeepSeek-R1-0528-Qwen3-8B',
    family: 'DeepSeek',
    name: 'DeepSeek R1 8B',
    tags: variants('deepseek-r1:8b', ['0528-qwen3-q8_0']),
    roles: 'reasoning science',
    quality: quality('DeepSeek R1 0528', 'AIME 2024 pass@1', 86),
  },
  {
    repo: 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B',
    family: 'DeepSeek',
    name: 'DeepSeek R1 70B',
    tags: ['deepseek-r1:70b', 'deepseek-r1:70b-llama-distill-q8_0'],
    roles: 'reasoning science',
  },
  {
    repo: 'microsoft/phi-4',
    family: 'Phi',
    name: 'Phi 4 14B',
    tags: variants('phi4:14b', q8),
    roles: 'general reasoning science',
  },
  {
    repo: 'microsoft/Phi-4-mini-instruct',
    family: 'Phi',
    name: 'Phi-4 Mini 3.8B',
    tags: variants('phi4-mini:3.8b', q8),
    roles: 'general reasoning science agents',
    tools: true,
    quality: quality('Phi-4 Mini', 'MMLU 5-shot', 67.3),
  },
  {
    repo: 'mistralai/Mistral-7B-Instruct-v0.3',
    family: 'Mistral',
    name: 'Mistral 7B',
    tags: variants('mistral:7b', i8),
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
]
