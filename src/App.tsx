import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  Activity,
  Box,
  Boxes,
  Check,
  ChevronDown,
  CircleHelp,
  Download,
  Eraser,
  FilePlus2,
  FolderOpen,
  Grid3X3,
  Hand,
  Layers,
  Layers3,
  LocateFixed,
  Map,
  Maximize,
  Minus,
  Mouse,
  MousePointer2,
  MousePointerClick,
  Move,
  PanelLeftOpen,
  Pencil,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Scan,
  Tags,
  Undo2,
  X,
} from 'lucide-react'
import { catalog, createItem, example, isBlock, issue, newId, type Item, type Kind, type Park } from './park'
import { useTelemetry } from './telemetry'
import { downloadPark, loadPark, parsePark, savePark } from './storage'
import { Stage, type Tool } from './stage'
import { Dot, IconBtn, Inspector, isDemo, Library, value } from './panels'
import './style.css'

type Dialog = 'new' | 'example' | 'rename' | 'help' | 'import'
type Timeline = { undo: Park[]; now: Park; redo: Park[] }
const narrow = () => window.matchMedia('(max-width: 760px)').matches
const tools: [Tool, string, ReactNode, string][] = [
  ['select', '选择', <MousePointer2 />, 'V'],
  ['pan', '平移', <Hand />, 'H'],
  ['move', '移动', <Move />, 'M'],
  ['rotate', '旋转', <RotateCw />, 'R'],
  ['erase', '删除', <Eraser />, 'E'],
]

function Popup({ children, title, close }: { children: ReactNode; title: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    ref.current!.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <div className="modal-heading">
          <h2>{title}</h2>
          <IconBtn action={close} label="关闭">
            <X />
          </IconBtn>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export default function App() {
  const [history, setHistory] = useState<Timeline>(() => ({ undo: [], now: loadPark(), redo: [] }))
  const park = history.now
  const { readings, refresh } = useTelemetry(park.items)
  const [selected, setSelected] = useState<string>()
  const current = park.items.find((it) => it.id === selected)
  const [api, setApi] = useState(false)
  const [tool, setTool] = useState<Tool>('select')
  const [live, setLive] = useState(false)
  const [grid, setGrid] = useState(true)
  const [labels, setLabels] = useState(true)
  const [brush, setBrush] = useState<Item>()
  const [left, setLeft] = useState(!narrow())
  const [menu, setMenu] = useState(false)
  const [modal, setModal] = useState<Dialog>()
  const [incoming, setIncoming] = useState<Park>()
  const [message, setMessage] = useState('')
  const [fail, setFail] = useState(false)
  const [saved, setSaved] = useState(true)
  const [pics, setPics] = useState<Partial<Record<Kind, string>>>({})
  const host = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const stage = useRef<Stage | null>(null)
  const timer = useRef<number>(0)
  const drag = useRef(false)
  const copied = useRef(false)
  const [top, setTop] = useState(false)

  function tell(text: string) {
    clearTimeout(timer.current)
    setMessage(text)
    timer.current = window.setTimeout(() => setMessage(''), 2300)
  }
  function commit(next: Park) {
    setHistory((h) => ({ undo: [...h.undo.slice(-59), h.now], now: next, redo: [] }))
  }
  function replace(it: Item) {
    const error = issue(it, park.items)
    if (error) {
      tell(error)
      return
    }
    commit({ ...park, items: park.items.map((x) => (x.id === it.id ? it : x)) })
  }
  function cancel() {
    setSelected(undefined)
    setBrush(undefined)
    setTool('select')
    setMenu(false)
    copied.current = false
  }
  function select(id?: string, data = false) {
    cancel()
    setSelected(id)
    setApi(data || live)
    if (id && narrow()) setLeft(false)
  }
  function historyStep(forward: boolean) {
    const list = forward ? history.redo : history.undo
    if (!list.length) return
    cancel()
    const now = list[list.length - 1]
    setHistory(
      forward
        ? { undo: [...history.undo, park], now, redo: list.slice(0, -1) }
        : { undo: list.slice(0, -1), now, redo: [...history.redo, park] },
    )
    tell(forward ? '已重做' : '已撤销')
  }
  function remove(it: Item) {
    commit({ ...park, items: park.items.filter((x) => x.id !== it.id) })
    setSelected(undefined)
    tell('已删除「' + it.name + '」')
  }
  function rotate(it: Item) {
    const target = { ...it, turn: (it.turn + 1) % 4 }
    if (it === brush) setBrush(target)
    else replace(target)
  }
  function changeTool(key: Tool) {
    if (key === 'rotate' && (brush || current)) {
      rotate((brush || current)!)
      return
    }
    cancel()
    setTool(tool === key ? 'select' : key)
  }
  function copy(it: Item) {
    cancel()
    setBrush({ ...it, id: newId(), name: it.name.slice(0, 29) + ' 副本', binding: undefined })
    copied.current = true
    tell('选择新位置，副本可单独接入 API')
  }
  function resetView() {
    stage.current?.reset()
    setTop(false)
  }
  function toggleMode(next: boolean) {
    if (next === live) return
    cancel()
    setLive(next)
    setLabels(true)
    setLeft(!narrow())
  }
  function manualSave() {
    const ok = savePark(park)
    setSaved(ok)
    tell(ok ? '园区已保存到本机' : '本机存储不可用，请导出园区文件')
  }

  useEffect(() => {
    setSaved(savePark(park))
  }, [park])
  useLayoutEffect(() => {
    try {
      const controller = new Stage(host.current!)
      stage.current = controller
      setPics(controller.images)
      return () => {
        clearTimeout(timer.current)
        controller.destroy()
        stage.current = null
      }
    } catch (err) {
      console.error(err)
      setFail(true)
    }
  }, [])
  useLayoutEffect(() => {
    stage.current?.update({
      items: park.items,
      selected,
      brush,
      tool,
      left,
      right: !!current,
      showGrid: grid && !live,
      live,
      select,
      edit: (it, op) => {
        if (op === 'erase') remove(it)
        else if (op === 'rotate') rotate(it)
        else replace(it)
      },
      place: (it) => {
        commit({ ...park, items: [...park.items, it] })
        if (drag.current || copied.current) select(it.id)
        else setBrush({ ...brush!, id: newId() })
        tell('已放置「' + it.name + '」')
      },
      cancel,
      warn: tell,
    })
  })
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false)
    }
    const keys = (e: KeyboardEvent) => {
      if (modal) return
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        if (e.key === 'Escape') e.target.blur()
        return
      }
      const key = e.key.toLowerCase()
      const ctrl = e.ctrlKey || e.metaKey
      if (ctrl && key === 's') {
        e.preventDefault()
        manualSave()
        return
      }
      if (key === 'escape') {
        cancel()
        return
      }
      if (key === 'f' && current && !ctrl) stage.current?.focus(current)
      if (live) return
      if (ctrl && (key === 'z' || key === 'y')) {
        e.preventDefault()
        historyStep(key === 'y' || e.shiftKey)
        return
      }
      if (ctrl && key === 'd' && current) {
        e.preventDefault()
        copy(current)
        return
      }
      if (ctrl || e.altKey) return
      if (current && (key === 'delete' || key === 'backspace')) remove(current)
      const button = tools.find((x) => x[3].toLowerCase() === key)
      if (button) changeTool(button[0])
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('pointerdown', outside)
    }
  })

  const attach = (next: Park) => {
    commit(next)
    cancel()
    setLive(false)
    setModal(undefined)
    setLeft(!narrow())
    resetView()
    tell('已打开「' + next.name + '」')
  }
  const open = (d: Dialog) => {
    setMenu(false)
    setModal(d)
  }
  const showLabels = labels && !brush && (tool === 'select' || live)
  const bindings = park.items.filter((i) => i.binding)
  const tabTitle = {
    new: '新建空白园区',
    example: '载入示例园区',
    rename: '重命名园区',
    help: '操作指南',
    import: '导入园区',
  }
  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      tell('当前浏览器不支持全屏')
    }
  }
  return (
    <main>
      <header>
        <div className="brand">
          <img src="./mark.svg" alt="" />
          TwinPark
        </div>
        <i className="separator" />
        <div className="project" ref={menuRef}>
          <button className="project-name" onClick={() => setMenu(!menu)} aria-expanded={menu}>
            <span>{park.name}</span>
            <ChevronDown />
          </button>
          {menu && (
            <div className="menu panel">
              <button onClick={() => open('rename')}>
                <Pencil />
                重命名园区
              </button>
              <button onClick={() => open('new')}>
                <FilePlus2 />
                新建空白园区
              </button>
              <button onClick={() => open('example')}>
                <Map />
                载入示例园区
              </button>
              <hr />
              <button
                onClick={() => {
                  setMenu(false)
                  file.current?.click()
                }}
              >
                <FolderOpen />
                导入园区 JSON
              </button>
              <button
                onClick={() => {
                  setMenu(false)
                  downloadPark(park)
                }}
              >
                <Download />
                导出园区 JSON
              </button>
            </div>
          )}
          <input
            type="file"
            ref={file}
            hidden
            accept=".json,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const next = parsePark(await f.text())
                setIncoming(next)
                open('import')
              } catch (error) {
                tell(error instanceof Error ? error.message : '无法读取文件')
              }
            }}
          />
        </div>
        <div className="modes" aria-label="运行模式">
          <button
            title="园区搭建"
            className={!live ? 'active' : ''}
            aria-pressed={!live}
            onClick={() => toggleMode(false)}
          >
            <Boxes />
            园区搭建
          </button>
          <button
            title="运行监测"
            className={live ? 'active' : ''}
            aria-pressed={live}
            onClick={() => toggleMode(true)}
          >
            <Activity />
            运行监测
          </button>
        </div>
        <div className="head-actions">
          <IconBtn label="撤销 (Ctrl+Z)" disabled={live || !history.undo.length} action={() => historyStep(false)}>
            <Undo2 />
          </IconBtn>
          <IconBtn label="重做 (Ctrl+Y)" disabled={live || !history.redo.length} action={() => historyStep(true)}>
            <Redo2 />
          </IconBtn>
          <i className="separator" />
          <IconBtn label="操作指南" action={() => open('help')}>
            <CircleHelp />
          </IconBtn>
          <button className="primary save" aria-label="保存园区" onClick={manualSave}>
            <Save />
            <span>保存园区</span>
          </button>
        </div>
      </header>

      <section className={'workspace' + (left ? ' left' : '') + (current ? ' right' : '')}>
        <div className="scene" ref={host} aria-label="三维园区画布" />
        {!pics.tower && (
          <div className="loading">
            {fail ? '未能启动三维视图，请启用 WebGL 2 并刷新页面。' : '正在生成园区模型…'}
          </div>
        )}
        {showLabels &&
          bindings.map((it) => (
            <button
              key={it.id}
              data-anchor={it.id}
              className={'anchor ' + (live ? 'reading ' : '') + (current === it ? 'picked' : '')}
              onClick={() => select(it.id, true)}
              title={(isDemo(it) ? '示例 · ' : '') + it.binding!.label + ' ' + value(it, readings[it.id])}
            >
              <span>
                <Dot reading={readings[it.id]} />
                {it.name}
              </span>
              {live && (
                <strong>
                  {value(it, readings[it.id])}
                  {isDemo(it) && <small>示例</small>}
                </strong>
              )}
            </button>
          ))}
        {left ? (
          <Library
            key={String(live)}
            items={park.items}
            brush={brush}
            pics={pics}
            readings={readings}
            selected={current}
            live={live}
            choose={(kind, dragging) => {
              cancel()
              drag.current = dragging
              if (dragging || kind !== brush?.kind) setBrush(createItem(kind))
              if (!dragging && narrow()) setLeft(false)
            }}
            select={(item) => {
              select(item.id)
              stage.current?.focus(item)
            }}
            dragEnd={() => {
              drag.current = false
              setBrush(undefined)
            }}
            collapse={() => setLeft(false)}
          />
        ) : (
          <IconBtn
            label={live ? '显示监测面板' : '显示模型库'}
            extra="reopen panel"
            action={() => {
              setLeft(true)
              if (narrow()) cancel()
            }}
          >
            <PanelLeftOpen />
            <span>{live ? '数据监测' : '模型库'}</span>
          </IconBtn>
        )}
        {current && (
          <Inspector
            key={current.id}
            item={current}
            pics={pics}
            reading={readings[current.id]}
            refresh={() => refresh(current.id)}
            change={replace}
            editApi={(binding) => {
              commit({ ...park, items: park.items.map((x) => (x.id === current.id ? { ...x, binding } : x)) })
              if (binding) setLabels(true)
              tell(binding ? 'API 配置已保存' : '已解除连接')
            }}
            close={cancel}
            remove={() => remove(current)}
            copy={() => copy(current)}
            focus={() => stage.current?.focus(current)}
            warn={tell}
            api={api}
            tab={setApi}
            rotate={() => rotate(current)}
          />
        )}
        <div className="navigation">
          <button className="compass" title="朝向正北" aria-label="朝向正北" onClick={() => stage.current?.north()}>
            <span data-compass>
              <b>N</b>
              <svg width="24" height="36" viewBox="0 0 24 36">
                <path d="M12 0 20 18 12 15 4 18Z" fill="#f05159" />
                <path d="M12 0 12 15 20 18Z" fill="#cf3b48" />
                <path d="M12 36 4 18 12 21 20 18Z" fill="#8998af" />
                <path d="M12 36 12 21 20 18Z" fill="#54637c" />
              </svg>
            </span>
          </button>
          <div className="nav panel">
            <IconBtn label="复位视角" action={resetView}>
              <LocateFixed />
            </IconBtn>
            <IconBtn
              label="俯视 / 三维"
              active={top}
              action={() => {
                stage.current?.top()
                setTop(!top)
              }}
            >
              {top ? <Box /> : <Layers />}
            </IconBtn>
            <IconBtn label="全屏" action={fullscreen}>
              <Maximize />
            </IconBtn>
          </div>
          <div className="nav panel">
            <IconBtn label="放大" action={() => stage.current?.zoom(1.22)}>
              <Plus />
            </IconBtn>
            <button className="zoom" data-zoom title="复位视角" onClick={resetView}>
              100%
            </button>
            <IconBtn label="缩小" action={() => stage.current?.zoom(1 / 1.22)}>
              <Minus />
            </IconBtn>
          </div>
        </div>
        {!current && !left && !live && !brush && tool === 'select' && (
          <div className="quick panel">
            <div>
              <strong>快速搭建</strong>
              <button onClick={() => setLeft(true)}>
                全部模型 <ChevronDown />
              </button>
            </div>
            <section>
              {(['tower', 'factory', 'tree', 'block'] as const).map((kind) => (
                <button
                  key={kind}
                  onClick={() => {
                    cancel()
                    setBrush(createItem(kind))
                  }}
                >
                  <img src={pics[kind]} alt="" />
                  {catalog[kind][0]}
                </button>
              ))}
            </section>
          </div>
        )}
        <div className="bottom">
          {brush ? (
            <div className="placing panel">
              <img alt="" src={pics[brush.kind]} />
              <div>
                <strong>{brush.name}</strong>
                <small>{isBlock(brush.kind) ? '点击地面或方块任意面搭建' : '点击放置 · R 旋转 · Esc 退出'}</small>
              </div>
              <IconBtn label="旋转模型" action={() => rotate(brush)}>
                <RotateCw />
              </IconBtn>
              <button className="primary" onClick={cancel}>
                完成
              </button>
            </div>
          ) : (
            !live && (
              <div className="palette panel">
                {tools.map(([key, name, icon, shortcut]) => (
                  <button
                    key={key}
                    title={name + ' (' + shortcut + ')'}
                    className={tool === key ? 'chosen' : ''}
                    aria-pressed={tool === key}
                    onClick={() => changeTool(key)}
                  >
                    {icon}
                    <span>{name}</span>
                  </button>
                ))}
                <i className="separator" />
                <button className={grid ? 'on' : ''} aria-pressed={grid} onClick={() => setGrid(!grid)}>
                  <Grid3X3 />
                  <span>网格</span>
                </button>
                <button className={labels ? 'on' : ''} aria-pressed={labels} onClick={() => setLabels(!labels)}>
                  <Tags />
                  <span>标签</span>
                </button>
              </div>
            )
          )}
        </div>
        <div className="toast-wrap" role="status" aria-live="polite">
          {message && (
            <div key={message} className="toast">
              {message}
            </div>
          )}
        </div>
      </section>

      <footer>
        <div>
          <Box />
          {park.items.length} 个模型
        </div>
        <i className="separator" />
        <div>
          <i className="dot ok" />
          {bindings.length} 个 API 接入{bindings.some(isDemo) && <span>（含示例）</span>}
        </div>
        <section className="guide">
          <span>
            <Mouse />
            左键拖动旋转
          </span>
          <span>
            <MousePointerClick />
            右键拖动平移
          </span>
          <span>
            <Scan />
            滚轮缩放
          </span>
        </section>
        <div className="coords" data-position>
          X — Z —
        </div>
        <i className="separator" />
        <div className={saved ? '' : 'error'}>
          {saved && <Check />}
          {saved ? '已自动保存' : '自动保存失败'}
        </div>
      </footer>

      {modal && (
        <Popup title={tabTitle[modal]} close={() => setModal(undefined)}>
          {modal === 'help' ? (
            <>
              <div className="how">
                <h3>
                  <Mouse />
                  查看园区
                </h3>
                <p>左键拖动旋转，右键或按住 Shift 拖动平移，滚轮缩放。触屏可单指旋转，双指平移、缩放。</p>
                <h3>
                  <Layers3 />
                  搭建与编辑
                </h3>
                <p>
                  从模型库拖入一个模型，或点选后在空地连续放置。地块分类里的方块可沿顶面、侧面堆叠。红框代表位置冲突。点击园区名称可新建空白场地、导入或导出
                  JSON。
                </p>
                <p>选中模型后拖动移动，R 旋转，F 定位，Ctrl+D 复制，Delete 删除。Esc 或右键取消，Ctrl+Z 撤销。</p>
                <h3>
                  <Activity />
                  接入数据
                </h3>
                <p>
                  选中任意模型，打开「API 接入」填写地址和字段路径。支持浏览器可访问的 GET JSON
                  接口。示例园区展示模拟数据，切到「运行监测」查看读数和告警。
                </p>
                <p>数据与接口地址保存在本机浏览器，导出文件中也会包含地址。请勿填写密钥。</p>
              </div>
              <div className="dialog-actions">
                <button className="primary" onClick={() => setModal(undefined)}>
                  知道了
                </button>
              </div>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const name = String(new FormData(e.currentTarget).get('name') || '').trim()
                if (modal === 'example') attach(example())
                if (modal === 'import' && incoming) attach(incoming)
                if (modal === 'new' && name) attach({ name, items: [] })
                if (modal === 'rename' && name) {
                  commit({ ...park, name })
                  setModal(undefined)
                }
              }}
            >
              {(modal === 'new' || modal === 'rename') && (
                <label className="dialog-field">
                  园区名称
                  <input
                    name="name"
                    autoFocus
                    defaultValue={modal === 'rename' ? park.name : ''}
                    maxLength={32}
                    pattern=".*\S.*"
                    required
                    placeholder="输入园区名称"
                  />
                </label>
              )}
              {modal === 'import' && incoming && (
                <p>
                  「{incoming.name}」有 {incoming.items.length}{' '}
                  个模型。确认后将启动以下外部或站内接口的请求，请仅导入可信文件。
                </p>
              )}
              {modal === 'import' && (
                <div className="urls">
                  {incoming?.items
                    .filter((i) => i.binding && !isDemo(i))
                    .map((i) => (
                      <p key={i.id}>{i.binding?.url}</p>
                    ))}
                </div>
              )}
              {modal !== 'rename' && (
                <p>
                  将替换当前园区并自动保存，可撤销。建议先
                  <button type="button" className="link" onClick={() => downloadPark(park)}>
                    导出备份
                  </button>
                  。
                </p>
              )}
              <div className="dialog-actions">
                <button type="button" onClick={() => setModal(undefined)}>
                  取消
                </button>
                <button className="primary">{modal === 'new' ? '创建' : '确认'}</button>
              </div>
            </form>
          )}
        </Popup>
      )}
    </main>
  )
}
