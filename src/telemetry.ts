import { useCallback, useEffect, useRef, useState } from 'react'

export type Binding = {
  url: string
  path: string
  label: string
  unit: string
  interval: number
  max?: number
}

export type Reading = {
  state: 'pending' | 'ok' | 'alarm' | 'error'
  value?: string
  time?: number
  error?: string
  history: number[]
}

const samples = new Map([
  ['demo://power', [275, 40]],
  ['demo://temperature', [25, 3]],
  ['demo://flow', [510, 90]],
])

export function validateBinding(binding: Binding): string | null {
  if (!binding || typeof binding.url !== 'string' || !binding.url.trim()) return '请输入接口地址'
  const url = binding.url.trim()
  if (!samples.has(url)) {
    if (!/^(?:https?:\/\/[^/]|\/(?!\/))/i.test(url) || /[\\\s]/.test(url)) {
      return '请输入 HTTP(S) 网址或以 / 开头的站内路径'
    }
    try {
      const parsed = new URL(url, 'https://localhost')
      if (parsed.username || parsed.password) return '地址中不能包含用户名或密码'
    } catch {
      return '接口地址格式错误'
    }
  }
  if (
    typeof binding.path !== 'string' ||
    (binding.path.trim() && binding.path.split('.').some((key) => !key.trim()))
  ) {
    return '请用英文句点分隔字段，如 data.value'
  }
  if (typeof binding.label !== 'string' || typeof binding.unit !== 'string') return '指标名称或单位格式错误'
  const seconds = binding.interval
  if (seconds !== 0 && (!Number.isInteger(seconds) || seconds < 5 || seconds > 3600)) {
    return '刷新间隔需为 5 至 3600 秒的整数，填 0 关闭轮询'
  }
  if (binding.max !== undefined && !Number.isFinite(binding.max)) return '告警上限需为有效数字'
  return null
}

async function requestJSON(url: string, signal?: AbortSignal): Promise<unknown> {
  if (typeof location !== 'undefined' && location.protocol === 'file:' && url.startsWith('/')) {
    if (url === '/sample.json')
      return { data: { temperature: 26.4, power: 175.6, connected: true, sensors: [{ value: 42 }] } }
    throw new Error('单文件版请使用完整接口网址，或启动本地服务以使用相对路径')
  }
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  const timeout = setTimeout(cancel, 10_000)
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`接口返回 HTTP ${response.status}`)
    return await response.json()
  } catch (error) {
    if (signal?.aborted) throw new Error('请求已取消')
    if (controller.signal.aborted) throw new Error('请求超时，请检查接口')
    if (error instanceof SyntaxError) throw new Error('接口未返回有效的 JSON')
    if (error instanceof TypeError) throw new Error('连接失败，请检查地址、网络和跨域设置')
    throw error
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', cancel)
  }
}

// Use the same field mapping and alarm logic for sample and live data.
function sampleJSON(id: string, [base, amplitude]: number[]) {
  const seed = Array.from(id).reduce((hash, c) => (hash * 31 + c.charCodeAt(0)) % 199, 0)
  const t = Date.now() / 1000 + seed
  const wave = 0.7 * Math.sin(t / 11) + 0.3 * Math.sin(t / 2)
  return { data: { value: Math.round((base + amplitude * wave) * 10) / 10 } }
}

export async function testBinding(binding: Binding, id: string, signal?: AbortSignal): Promise<string> {
  const error = validateBinding(binding)
  if (error) throw new Error(error)
  if (signal?.aborted) throw new Error('请求已取消')
  const url = binding.url.trim()
  const sample = samples.get(url)
  let data: unknown = sample
    ? sampleJSON(id, sample)
    : await requestJSON(url.replace(/\{id\}/g, encodeURIComponent(id)), signal)

  const path = binding.path.trim()
  for (const key of path ? path.split('.') : []) {
    if (!data || typeof data !== 'object' || !Object.prototype.hasOwnProperty.call(data, key)) {
      throw new Error('未找到指定字段，请检查 JSON 路径')
    }
    data = (data as Record<string, unknown>)[key]
  }
  if (typeof data !== 'string' && typeof data !== 'boolean' && !Number.isFinite(data)) {
    throw new Error('请选择数值、文本或布尔值字段')
  }
  const value = String(data).trim()
  if (!value) throw new Error('字段内容为空')
  if (value.length > 256) throw new Error('字段内容过长，请选择较短的指标')
  return value
}

function createPoller(id: string, binding: Binding, publish: (reading: Reading) => void) {
  let history: number[] = []
  let request: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  function stop() {
    clearTimeout(timer)
    request?.abort()
  }

  async function refresh() {
    stop()
    const current = new AbortController()
    request = current
    try {
      const value = await testBinding(binding, id, current.signal)
      if (current.signal.aborted) return
      const number = Number(value)
      const numeric = Number.isFinite(number)
      if (numeric) history = [...history.slice(-19), number]
      const alarm = numeric && binding.max !== undefined && number > binding.max
      publish({ state: alarm ? 'alarm' : 'ok', value, time: Date.now(), history })
    } catch (error) {
      if (current.signal.aborted) return
      const message = error instanceof Error ? error.message : '读取失败'
      publish({ state: 'error', error: message, time: Date.now(), history })
    }
    // Schedule after settlement so a slow endpoint cannot build up concurrent requests.
    if (binding.interval && !validateBinding(binding)) timer = setTimeout(refresh, binding.interval * 1000)
  }

  publish({ state: 'pending', history })
  timer = setTimeout(refresh, 0)
  return { binding, refresh, stop }
}

export function useTelemetry(items: { id: string; binding?: Binding }[]) {
  const jobs = useRef(new Map<string, ReturnType<typeof createPoller>>())
  const [readings, setReadings] = useState<Record<string, Reading>>({})
  const refresh = useCallback((id: string) => {
    void jobs.current.get(id)?.refresh()
  }, [])

  useEffect(() => {
    const active = jobs.current
    return () => {
      active.forEach((job) => job.stop())
      active.clear()
    }
  }, [])

  useEffect(() => {
    const active = jobs.current
    const keep = new Set<string>()
    for (const { id, binding } of items) {
      if (!binding) continue
      keep.add(id)
      const job = active.get(id)
      const old = job?.binding
      if (
        old &&
        old.url === binding.url &&
        old.path === binding.path &&
        old.interval === binding.interval &&
        old.max === binding.max &&
        old.label === binding.label &&
        old.unit === binding.unit
      )
        continue

      job?.stop()
      active.set(
        id,
        createPoller(id, binding, (reading) => {
          setReadings((previous) => ({ ...previous, [id]: reading }))
        }),
      )
    }
    for (const [id, job] of active) {
      if (keep.has(id)) continue
      job.stop()
      active.delete(id)
      setReadings((previous) => {
        const next = { ...previous }
        delete next[id]
        return next
      })
    }
  }, [items])
  return { readings, refresh }
}
