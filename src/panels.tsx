import { useState, type ReactNode } from 'react'
import {
  Activity,
  Box,
  Boxes,
  Check,
  ChevronRight,
  Copy,
  Crosshair,
  Layers3,
  MousePointerClick,
  Link2,
  Move3d,
  PanelLeftClose,
  Pencil,
  RotateCw,
  Search,
  Trash2,
  Unplug,
  X,
} from 'lucide-react'
import { ApiForm } from './ApiForm'
import { categories, catalog, footprint, kinds, type Item, type Kind } from './park'
import type { Binding, Reading } from './telemetry'

type Pictures = Partial<Record<Kind, string>>
type Feed = Record<string, Reading>
export function IconBtn({
  children,
  label,
  action,
  disabled,
  active = false,
  extra = '',
}: {
  children: ReactNode
  label: string
  action: () => void
  disabled?: boolean
  active?: boolean
  extra?: string
}) {
  return (
    <button
      className={'icon ' + (active ? 'active ' : '') + extra}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={action}
    >
      {children}
    </button>
  )
}
export const isDemo = (it: Item) => it.binding?.url.startsWith('demo://') || it.binding?.url === '/sample.json'
export function Dot({ reading }: { reading?: Reading }) {
  return (
    <i
      className={'dot ' + (reading?.state || 'pending')}
      title={{ ok: '在线', pending: '连接中', alarm: '超限', error: '连接异常' }[reading?.state || 'pending']}
    />
  )
}
export function value(it: Item, reading?: Reading) {
  return reading?.value ? reading.value + ' ' + it.binding?.unit : reading?.error ? '连接异常' : '连接中…'
}

export function Library({
  pics,
  items,
  brush,
  selected,
  live,
  readings,
  choose,
  select,
  collapse,
  dragEnd,
}: {
  pics: Pictures
  items: Item[]
  brush?: Item
  selected?: Item
  live: boolean
  readings: Feed
  choose: (kind: Kind, drag: boolean) => void
  select: (it: Item) => void
  collapse: () => void
  dragEnd: () => void
}) {
  const [filter, setFilter] = useState<string>('全部')
  const [search, setSearch] = useState('')
  const [tree, setTree] = useState(false)
  const matches = (s: string) => s.toLowerCase().includes(search.trim().toLowerCase())
  const models = kinds.filter((k) => (filter === '全部' || catalog[k][1] === filter) && matches(catalog[k][0] + k))
  const list = items
    .filter((it) => (live ? !!it.binding : matches(it.name + catalog[it.kind][0] + it.id)))
    .sort((a, b) => Number(!!b.binding) - Number(!!a.binding))
  return (
    <aside className="library panel" aria-label={live ? '运行监测' : '模型与场景'}>
      <div className="lib-head">
        {live ? (
          <h2>
            <Activity /> 数据监测
          </h2>
        ) : (
          <>
            <button
              onClick={() => {
                setTree(false)
                setSearch('')
              }}
              className={!tree ? 'current' : ''}
            >
              <Boxes />
              模型库
            </button>
            <button
              onClick={() => {
                setTree(true)
                setSearch('')
              }}
              className={tree ? 'current' : ''}
            >
              <Layers3 />
              场景
            </button>
          </>
        )}
        <IconBtn label="收起侧栏" action={collapse}>
          <PanelLeftClose />
        </IconBtn>
      </div>
      {live ? (
        <div className="overview">
          <div>
            已接入 <b>{list.length}</b>
          </div>
          <div>
            在线 <b>{list.filter((it) => ['ok', 'alarm'].includes(readings[it.id]?.state)).length}</b>
          </div>
          <div>
            告警 <b>{list.filter((it) => ['error', 'alarm'].includes(readings[it.id]?.state)).length}</b>
          </div>
        </div>
      ) : (
        <div className="search">
          <Search />
          <input
            type="text"
            value={search}
            aria-label={tree ? '搜索场景' : '搜索模型'}
            placeholder={tree ? '搜索场景中的模型' : '搜索模型'}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <IconBtn label="清除搜索" action={() => setSearch('')}>
              <X />
            </IconBtn>
          )}
        </div>
      )}
      {tree || live ? (
        <div className="scroll list">
          {list.map((it) => (
            <button key={it.id} className={it.id === selected?.id ? 'chosen' : ''} onClick={() => select(it)}>
              <img src={pics[it.kind]} alt="" />
              <span>
                <strong>{it.name}</strong>
                {live ? (
                  <small>
                    {isDemo(it) ? '示例 · ' : ''}
                    {it.binding?.label} {value(it, readings[it.id])}
                  </small>
                ) : (
                  <small>
                    X {it.x}　Y {it.y}　Z {it.z}
                  </small>
                )}
              </span>
              {it.binding && <Dot reading={readings[it.id]} />}
              <ChevronRight />
            </button>
          ))}
          {!list.length && (
            <div className="empty">
              <Unplug />
              {live ? '选择一个模型，在「API 接入」中添加数据源。' : '没有找到模型'}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="categories">
            {categories.map((cat) => (
              <button key={cat} className={cat === filter ? 'chosen' : ''} onClick={() => setFilter(cat)}>
                {cat}
              </button>
            ))}
          </div>
          <div className="scroll shelf" key={filter + search}>
            {models.map((k) => (
              <button
                key={k}
                className={'tile ' + (brush?.kind === k ? 'chosen' : '')}
                aria-pressed={brush?.kind === k}
                title={catalog[k][0] + ' · ' + catalog[k][2] + ' × ' + catalog[k][3] + ' m'}
                draggable
                onClick={() => choose(k, false)}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'copy'
                  e.dataTransfer.setData('text/plain', k)
                  choose(k, true)
                }}
                onDragEnd={dragEnd}
              >
                <img src={pics[k]} draggable={false} alt="" />
                <span>{catalog[k][0]}</span>
                {brush?.kind === k && <Check />}
              </button>
            ))}
            {!models.length && (
              <div className="empty">
                <Search />
                没有匹配的模型
              </div>
            )}
          </div>
          <div className="footnote">
            <MousePointerClick />
            点击或拖拽模型进行搭建
          </div>
        </>
      )}
    </aside>
  )
}

export function Inspector({
  item,
  pics,
  reading,
  refresh,
  change,
  editApi,
  close,
  remove,
  copy,
  focus,
  warn,
  api,
  tab,
  rotate,
}: {
  item: Item
  pics: Pictures
  reading?: Reading
  refresh: () => void
  change: (it: Item) => void
  editApi: (b?: Binding) => void
  close: () => void
  remove: () => void
  copy: () => void
  focus: () => void
  warn: (text: string) => void
  api: boolean
  tab: (a: boolean) => void
  rotate: () => void
}) {
  const { w, d } = footprint(item)
  const modelName = catalog[item.kind][0]
  const coords = ['x', 'y', 'z'] as const
  return (
    <aside className="inspector panel" aria-label="模型详情">
      <div className="inspector-title">
        <img src={pics[item.kind]} alt="" />
        <div>
          <strong>{item.name}</strong>
          <small>
            {modelName} · {w} × {d} m
          </small>
        </div>
        <IconBtn label="定位模型" action={focus}>
          <Crosshair />
        </IconBtn>
        <IconBtn label="关闭详情" action={close}>
          <X />
        </IconBtn>
      </div>
      <div className="inspector-tabs">
        <button className={!api ? 'current' : ''} onClick={() => tab(false)}>
          <Box />
          模型属性
        </button>
        <button className={api ? 'current' : ''} onClick={() => tab(true)}>
          <Link2 />
          API 接入{item.binding && <Dot reading={reading} />}
        </button>
      </div>
      <div className="detail scroll">
        {api ? (
          <ApiForm
            key={item.id + JSON.stringify(item.binding)}
            item={item}
            reading={reading}
            refresh={refresh}
            save={editApi}
          />
        ) : (
          <>
            <label className="prop">
              模型名称
              <div>
                <input
                  key={item.name}
                  defaultValue={item.name}
                  maxLength={32}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  onBlur={(e) => {
                    const name = e.target.value.trim()
                    if (name && name !== item.name) change({ ...item, name })
                    else e.target.value = item.name
                  }}
                />
                <Pencil />
              </div>
            </label>
            <div className="prop">
              <span>模型 ID</span>
              <div className="id">
                <input readOnly value={item.id} onFocus={(e) => e.currentTarget.select()} aria-label="模型 ID" />
                <IconBtn
                  label="复制模型 ID"
                  action={async () => {
                    try {
                      await navigator.clipboard.writeText(item.id)
                      warn('模型 ID 已复制')
                    } catch {
                      warn('请选中 ID 手动复制')
                    }
                  }}
                >
                  <Copy />
                </IconBtn>
              </div>
            </div>
            <div className="prop">
              位置坐标 (m)
              <section>
                {coords.map((c) => (
                  <label key={c}>
                    {c.toUpperCase()}
                    <input
                      type="number"
                      key={item[c]}
                      defaultValue={item[c]}
                      step={2}
                      aria-label={c.toUpperCase() + ' 坐标'}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur()
                      }}
                      onBlur={(e) => {
                        const n = e.target.valueAsNumber
                        if (Number.isFinite(n) && n !== item[c]) change({ ...item, [c]: n })
                        e.target.value = String(item[c])
                      }}
                    />
                  </label>
                ))}
              </section>
            </div>
            <div className="edit-row">
              <button onClick={rotate}>
                <RotateCw />
                旋转 {item.turn * 90}°
              </button>
              <button onClick={copy}>
                <Copy />
                复制
              </button>
              <button onClick={remove}>
                <Trash2 />
                删除
              </button>
            </div>
            <button className="bind" onClick={() => tab(true)}>
              <Link2 />
              <span>
                {item.binding ? '查看 API 连接' : '接入 API 数据'}
                {item.binding && (
                  <small>
                    {isDemo(item) ? '示例 · ' : ''}
                    {item.binding.label} {value(item, reading)}
                  </small>
                )}
              </span>
              <ChevronRight />
            </button>
            <p className="hint">
              <Move3d />
              拖动选中模型可移动位置
            </p>
          </>
        )}
      </div>
    </aside>
  )
}
