import { useEffect, useId, useRef, useState } from 'react'
import { Check, CircleAlert, FlaskConical, Link2, LoaderCircle, RefreshCw, Unlink } from 'lucide-react'
import type { Item } from './park'
import { testBinding, validateBinding, type Binding, type Reading } from './telemetry'
import './api.css'

type Props = {
  item: Item
  reading?: Reading
  save: (binding?: Binding) => void
  refresh: () => void
}

const sample = { url: '/sample.json', path: 'data.temperature', label: '温度', unit: '°C', interval: '10', max: '' }
const states = { pending: '连接中', ok: '在线', alarm: '超出上限', error: '连接异常' }

function Trend({ values }: { values: number[] }) {
  const low = Math.min(...values)
  const range = Math.max(...values) - low
  const points = values
    .map((n, i) => {
      const y = range ? 26 - ((n - low) / range) * 22 : 15
      return `${(i * 80) / (values.length - 1)},${y}`
    })
    .join(' ')
  return (
    <svg className="api-trend" viewBox="-1 0 82 30" role="img" aria-label={`最近 ${values.length} 次读数趋势`}>
      <polygon fill="currentColor" opacity=".09" points={`0,30 ${points} 80,30`} />
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
      />
    </svg>
  )
}

function Meter({ binding, reading, refresh }: Pick<Props, 'reading' | 'refresh'> & { binding: Binding }) {
  const [refreshing, setRefreshing] = useState<Reading | null>(null)
  const state = reading?.state ?? 'pending'
  const pending = state === 'pending' || refreshing === reading
  const demo = binding.url.startsWith('demo://') || binding.url === sample.url
  return (
    <section className="api-meter" data-state={state} aria-label="当前读数">
      <div className="api-row">
        <span className="api-state">{states[state]}</span>
        {demo && <span>示例</span>}
        <span className="api-time">
          {reading?.time && new Date(reading.time).toLocaleTimeString('zh-CN', { hour12: false })}
        </span>
        <button
          type="button"
          aria-label="刷新读数"
          title="刷新读数"
          disabled={pending}
          onClick={() => {
            setRefreshing(reading ?? null)
            refresh()
          }}
        >
          <RefreshCw size={14} className={pending ? 'api-spin' : ''} />
        </button>
      </div>
      {reading?.error ? (
        <div className="api-error">{reading.error}</div>
      ) : (
        <div className="api-row">
          <div>
            <strong className={(reading?.value?.length ?? 0) > 10 ? 'api-long' : ''}>
              {reading?.value ?? '—'}
            </strong>{' '}
            {binding.unit}
            <div>{binding.label || '当前读数'}</div>
          </div>
          {reading && reading.history.length > 1 && <Trend values={reading.history} />}
        </div>
      )}
    </section>
  )
}

export function ApiForm({ item, reading, save, refresh }: Props) {
  const urlId = useId()
  const saved = item.binding
  const [draft, setDraft] = useState({
    url: saved?.url ?? '',
    path: saved?.path ?? '',
    label: saved?.label ?? '',
    unit: saved?.unit ?? '',
    interval: String(saved?.interval ?? 10),
    max: String(saved?.max ?? ''),
  })
  const [result, setResult] = useState<{ error?: boolean; message: string }>()
  const [testing, setTesting] = useState(false)
  const [detaching, setDetaching] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  function update(changes: Partial<typeof draft>) {
    request.current?.abort()
    setTesting(false)
    setDetaching(false)
    setResult(undefined)
    setDraft({ ...draft, ...changes })
  }

  function fields() {
    const binding: Binding = {
      url: draft.url.trim(),
      path: draft.path.trim(),
      label: draft.label.trim(),
      unit: draft.unit.trim(),
      interval: draft.interval.trim() ? Number(draft.interval) : NaN,
    }
    if (draft.max.trim()) binding.max = Number(draft.max)
    const message = validateBinding(binding)
    if (message) {
      setResult({ error: true, message })
      return
    }
    return binding
  }

  async function test() {
    const binding = fields()
    if (!binding) return
    const controller = new AbortController()
    request.current = controller
    setTesting(true)
    setDetaching(false)
    setResult(undefined)
    try {
      const value = await testBinding(binding, item.id, controller.signal)
      if (!controller.signal.aborted) setResult({ message: `读取成功 · ${value} ${binding.unit}` })
    } catch (error) {
      if (!controller.signal.aborted)
        setResult({ error: true, message: error instanceof Error ? error.message : '连接失败' })
    } finally {
      if (!controller.signal.aborted) setTesting(false)
    }
  }

  return (
    <form
      className="api-form"
      noValidate
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault()
        const binding = fields()
        if (binding) {
          request.current?.abort()
          setTesting(false)
          setDetaching(false)
          setResult({ message: '绑定已保存' })
          save(binding)
        }
      }}
    >
      {saved && <Meter binding={saved} reading={reading} refresh={refresh} />}
      <div>
        <div className="api-row">
          <label htmlFor={urlId}>接口地址</label>
          <button type="button" className="api-example" onClick={() => update(sample)}>
            <FlaskConical size={13} />
            填入示例
          </button>
        </div>
        <div className="api-url">
          <span>GET</span>
          <input
            id={urlId}
            type="text"
            inputMode="url"
            spellCheck={false}
            required
            placeholder="https://example.com/{id}"
            value={draft.url}
            onChange={(event) => update({ url: event.target.value })}
          />
        </div>
        <p>接口需返回 JSON，{'{id}'} 会替换为模型 ID</p>
      </div>
      <label>
        字段路径
        <input
          spellCheck={false}
          placeholder="data.value"
          value={draft.path}
          onChange={(event) => update({ path: event.target.value })}
        />
      </label>
      <div className="api-pair">
        <label>
          指标名称
          <input
            placeholder="温度"
            value={draft.label}
            onChange={(event) => update({ label: event.target.value })}
          />
        </label>
        <label>
          单位
          <input placeholder="°C" value={draft.unit} onChange={(event) => update({ unit: event.target.value })} />
        </label>
      </div>
      <div>
        <div className="api-pair">
          <label>
            刷新间隔（秒）
            <input
              inputMode="numeric"
              required
              value={draft.interval}
              onChange={(event) => update({ interval: event.target.value })}
            />
          </label>
          <label>
            告警上限
            <input
              inputMode="decimal"
              placeholder="可选"
              value={draft.max}
              onChange={(event) => update({ max: event.target.value })}
            />
          </label>
        </div>
        <p>每 5 至 3600 秒刷新，填 0 仅手动刷新</p>
      </div>
      {result && (
        <div role="status" className={result.error ? 'api-error' : 'api-success'}>
          {result.error ? <CircleAlert size={14} /> : <Check size={14} />}
          {result.message}
        </div>
      )}
      <div className="api-pair api-actions">
        <button type="button" onClick={test} disabled={testing}>
          {testing ? <LoaderCircle className="api-spin" size={15} /> : <FlaskConical size={15} />}
          {testing ? '测试中' : '测试连接'}
        </button>
        <button className="api-primary" type="submit">
          <Link2 size={15} />
          保存绑定
        </button>
      </div>
      {saved && (
        <div className="api-detach">
          {detaching ? (
            <>
              <button type="button" onClick={() => setDetaching(false)}>
                取消
              </button>
              <button type="button" className="api-danger" onClick={() => save()}>
                确认解除绑定
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setDetaching(true)}>
              <Unlink size={13} />
              解除绑定
            </button>
          )}
        </div>
      )}
    </form>
  )
}
