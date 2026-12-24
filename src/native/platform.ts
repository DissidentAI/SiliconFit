import { execFile } from 'node:child_process'
import { access, stat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { delimiter, isAbsolute, join, resolve } from 'node:path'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const windows = process.platform === 'win32'

// Omit credentials, proxy settings, model registry variables and implicit
// llama.cpp arguments. Keep search paths and device visibility constraints.
export function toolEnvironment() {
  const env: NodeJS.ProcessEnv = { LC_ALL: 'C' }
  for (const key of [
    'PATH',
    'HOME',
    'USERPROFILE',
    'TMPDIR',
    'TEMP',
    'TMP',
    'SystemRoot',
    'WINDIR',
    'ProgramFiles',
    'ProgramFiles(x86)',
    'ProgramData',
    'LOCALAPPDATA',
    'APPDATA',
    'LD_LIBRARY_PATH',
    'DYLD_LIBRARY_PATH',
    'XDG_RUNTIME_DIR',
    'CUDA_VISIBLE_DEVICES',
    'CUDA_DEVICE_ORDER',
    'GPU_DEVICE_ORDINAL',
    'ROCR_VISIBLE_DEVICES',
    'HIP_VISIBLE_DEVICES',
    'ZE_AFFINITY_MASK',
    'ONEAPI_DEVICE_SELECTOR',
    'GGML_VK_VISIBLE_DEVICES',
  ])
    if (process.env[key] !== undefined) env[key] = process.env[key]
  return env
}

// Only fixed program names from this module's callers, never strings from the API.
// Ignore the current directory and relative PATH entries, including empty entries.
export async function executable(name: string) {
  if (!/^[a-z0-9._-]+$/i.test(name)) return null
  const dirs = windows
    ? [
        join(process.env.SystemRoot || 'C:\\Windows', 'System32'),
        join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0'),
      ]
    : ['/usr/bin', '/bin', '/usr/sbin', '/opt/homebrew/bin', '/usr/local/bin']
  if (process.platform === 'darwin' && name === 'ollama')
    dirs.push('/Applications/Ollama.app/Contents/Resources')
  if (!windows && name === 'rocminfo') dirs.push('/opt/rocm/bin')
  dirs.push(...(process.env.PATH || '').split(delimiter))
  for (const dir of new Set(dirs)) {
    if (!isAbsolute(dir) || resolve(dir) === process.cwd() || /^[\\/]{2}/.test(dir)) continue
    if (windows && !/^[a-z]:[\\/]/i.test(dir)) continue
    const file = join(dir, windows ? name + '.exe' : name)
    try {
      await access(file, constants.X_OK)
      if ((await stat(file)).isFile()) return file
    } catch {
      /* Try the next directory. */
    }
  }
  return null
}

export async function probe(name: string, args: string[], signal?: AbortSignal) {
  const file = await executable(name)
  if (!file || signal?.aborted) return ''
  try {
    const { stdout } = await exec(file, args, {
      encoding: 'utf8',
      timeout: 4500,
      windowsHide: true,
      maxBuffer: 2 ** 20,
      signal,
      env: toolEnvironment(),
    })
    return stdout.trim()
  } catch {
    // Missing permissions and unsupported fields must never be synthesized.
    return ''
  }
}

export const GiB = 1024 ** 3
export function quantity(text?: string) {
  if (!text?.trim()) return null
  const value = Number(text)
  return Number.isFinite(value) && value >= 0 ? value : null
}
