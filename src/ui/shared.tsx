import { ChevronDown, WandSparkles, ExternalLink } from 'lucide-react'
import { type ReactNode } from 'react'
import { goals } from '../engine/index.ts'
import { useFit } from './state.ts'
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg'
import llama from '@lobehub/icons-static-svg/icons/meta-color.svg'
import gemma from '@lobehub/icons-static-svg/icons/google-color.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import mistral from '@lobehub/icons-static-svg/icons/mistral-color.svg'
import microsoft from '@lobehub/icons-static-svg/icons/microsoft-color.svg'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import hf from '@lobehub/icons-static-svg/icons/huggingface-color.svg'
const icons: Record<string, string> = {
  Qwen: qwen,
  Llama: llama,
  Gemma: gemma,
  DeepSeek: deepseek,
  Mistral: mistral,
  Phi: microsoft,
  'GPT-OSS': openai,
  SmolLM: hf,
}
export function Mark({ family }: { family: string }) {
  return <img className={'vendor ' + family} src={icons[family]} alt="" />
}
export function Goal() {
  const { goal, setGoal, l, t } = useFit()
  return (
    <div className="choice">
      <WandSparkles />
      <select
        aria-label={t('Use case', 'Usage')}
        value={goal}
        onChange={(e) => setGoal(e.target.value)}
      >
        {goals.map((g) => (
          <option value={g} key={g}>
            {l(g)}
          </option>
        ))}
      </select>
      <ChevronDown />
    </div>
  )
}
export function Status({ fit }: { fit: string }) {
  const { l } = useFit()
  return <span className={'status ' + fit}>{l(fit)}</span>
}
export function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="text" href={href} rel="noreferrer" target="_blank">
      {children}
      <ExternalLink size={15} />
    </a>
  )
}
export function Numeric({
  label,
  value,
  onChange,
  min = 0,
  max = 1e6,
  step = 'any',
  required = false,
}: {
  label: string
  value?: number | null
  onChange: (n: number | null) => void
  min?: number
  max?: number
  step?: string | number
  required?: boolean
}) {
  const { l } = useFit()
  return (
    <label>
      {label}
      <input
        type="number"
        placeholder={l('unknown')}
        step={step}
        required={required}
        min={min}
        max={max}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.valueAsNumber)}
      />
    </label>
  )
}
export function Metrics({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
