import * as T from 'three'
import { lights, model, thumbnails } from './models'
import { catalog, footprint, isBlock, isTile, issue, onGrid, type Kind, type Item } from './park'
import { contact, makeTerrain } from './terrain'

export type Tool = 'select' | 'pan' | 'move' | 'rotate' | 'erase'
export type View = {
  items: Item[]
  selected?: string
  tool: Tool
  brush?: Item
  left: boolean
  right: boolean
  showGrid: boolean
  live: boolean
  select: (id?: string) => void
  place: (it: Item) => void
  edit: (it: Item, tool: Tool) => void
  cancel: () => void
  warn: (what: string) => void
}
const clamp = T.MathUtils.clamp
const elevation = 0.586,
  bearing = 0.55
const home = () => ({ yaw: bearing, pitch: elevation, x: 0, z: 0, zoom: 1 })
const ray = new T.Raycaster()
const ground = new T.Plane(new T.Vector3(0, 1, 0), 0)
const ghostGood = new T.MeshLambertMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.68,
  depthWrite: false,
})
const ghostBad = ghostGood.clone()
ghostBad.color.set(0xff6161)
const marker = (color: number) => {
  const g = new T.Group()
  const line = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry()),
    new T.LineBasicMaterial({ color, transparent: true, opacity: 0.88, depthTest: false }),
  )
  line.position.y = 0.5
  line.renderOrder = 10
  const fill = new T.Mesh(
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.17, depthTest: false, depthWrite: false }),
  )
  fill.renderOrder = 9
  g.add(line, fill)
  g.visible = false
  return g
}
const setMarker = (g: T.Group, it?: Item) => {
  g.visible = !!it
  if (!it) return
  const { w, d } = footprint(it)
  g.position.set(it.x, it.y + 0.18, it.z)
  g.scale.set(w + 0.3, Math.max(0.12, catalog[it.kind][4]), d + 0.3)
}
type Entry = { mesh: T.Mesh; shade?: T.Mesh; it: Item }
type Pointer = { x: number; y: number }
type Drag = { start: Pointer; last: Pointer; button: number; moved: boolean; hit?: Item; offset?: T.Vector3 }
export class Stage {
  private host: HTMLElement
  private render: T.WebGLRenderer
  private scene = new T.Scene()
  private cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 900)
  private entries = new Map<string, Entry>()
  private spin: T.Object3D[] = []
  private resetGrid: ReturnType<typeof makeTerrain>
  private blue = marker(0x1766fc)
  private red = marker(0xf24a38)
  private hint = marker(0x1c8fff)
  private ghost?: T.Mesh
  private raf = 0
  private dirty = true
  private lastTick = 0
  private lastPointer?: Pointer
  private drag?: Drag
  private fingers = new Map<number, Pointer>()
  private startPinch = 0
  private observer: ResizeObserver
  private events = new AbortController()
  private state = home()
  private dest = home()
  private scale = 1
  private view!: View
  private reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  private cursorInfo?: HTMLElement | null
  private compass?: HTMLElement | null
  private zoomInfo?: HTMLElement | null
  readonly images: Record<Kind, string>

  constructor(host: HTMLElement) {
    this.host = host
    this.cursorInfo = host.parentElement?.querySelector('[data-position]')
    this.compass = host.parentElement?.querySelector('[data-compass]')
    this.zoomInfo = host.parentElement?.querySelector('[data-zoom]')
    const renderer = (this.render = new T.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    }))
    const gl = renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    if (info && /SwiftShader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))
      this.reduce = true
    this.images = thumbnails(renderer)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    const sun = lights(this.scene)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 235 })
    sun.shadow.normalBias = 0.085
    sun.shadow.bias = -0.00019
    this.scene.add(this.blue, this.red, this.hint)
    this.resetGrid = makeTerrain(this.scene)
    host.appendChild(renderer.domElement)
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(host)
    const signal = this.events.signal
    host.addEventListener('pointerdown', this.down, { signal })
    host.addEventListener('pointermove', this.move, { signal })
    host.addEventListener('pointerup', this.up, { signal })
    host.addEventListener('pointercancel', this.abortDrag, { signal })
    host.addEventListener('pointerleave', this.clearHover, { signal })
    host.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    host.addEventListener('wheel', this.wheel, { signal, passive: false })
    host.addEventListener('dragover', this.dragOver, { signal })
    host.addEventListener('dragleave', this.clearHover, { signal })
    host.addEventListener('drop', this.drop, { signal })
    this.resize()
    this.raf = requestAnimationFrame(this.tick)
  }

  private resize = () => {
    this.render.setSize(this.host.clientWidth, this.host.clientHeight, false)
    this.dirty = true
  }
  private tick = (time: number) => {
    this.raf = requestAnimationFrame(this.tick)
    const dt = Math.min(80, time - this.lastTick)
    let changed = this.dirty
    for (const k of Object.keys(this.state) as (keyof typeof this.state)[]) {
      const diff = this.dest[k] - this.state[k]
      if (Math.abs(diff) > 0.0001) {
        this.state[k] += diff * (this.reduce ? 1 : 1 - Math.exp(-dt / 65))
        changed = true
      } else this.state[k] = this.dest[k]
    }
    if (!changed && (this.reduce || !this.spin.length || dt < 50)) return
    this.dirty = false
    this.lastTick = time
    if (!this.reduce) for (const o of this.spin) o.rotation.z -= dt * 0.00056
    if (changed) this.project()
    this.render.render(this.scene, this.cam)
  }
  private project() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight
    if (!w || !h) return
    const narrow = w <= 760
    const l = !narrow && this.view.left && !(w <= 1060 && this.view.right) ? (w <= 1060 ? 244 : 284) : 0
    const r = !narrow && this.view.right ? 340 : 0
    const { x, z, yaw, pitch, zoom } = this.state
    const fitWidth = Math.max(0.5 * w, w - l - r - (narrow ? 0 : 42))
    const fitHeight = Math.max(160, h - (narrow ? 90 : 72))
    const scale = (this.scale = zoom * Math.min(fitWidth / 178, fitHeight / 102))
    const camera = this.cam
    Object.assign(camera, {
      left: -w / (2 * scale),
      right: w / (2 * scale),
      top: h / (2 * scale),
      bottom: -h / (2 * scale),
    })
    const extraTop = this.view.live ? -25 : 12
    camera.setViewOffset(w, h, -(l - r) / 2 + (narrow ? 0 : 12), narrow ? 26 : extraTop, w, h)
    camera.position.setFromSphericalCoords(345, Math.PI / 2 - pitch, yaw)
    camera.position.x += x
    camera.position.z += z
    camera.lookAt(x, 0, z)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if (this.compass) this.compass.style.transform = 'rotate(' + yaw + 'rad)'
    if (this.zoomInfo) this.zoomInfo.innerText = Math.round(zoom * 100) + '%'
    const p = new T.Vector3()
    const used: { x: number; y: number }[] = []
    this.host.parentElement?.querySelectorAll<HTMLElement>('[data-anchor]').forEach((el) => {
      const it = this.entries.get(el.dataset.anchor!)?.it
      if (!it) return
      p.set(it.x, it.y + catalog[it.kind][4] + 0.4, it.z).project(camera)
      const x = ((p.x + 1) * w) / 2,
        y = ((1 - p.y) * h) / 2
      const collide = used.some(
        (u) => Math.abs(u.x - x) < (this.view.live ? 128 : 94) && Math.abs(u.y - y) < (this.view.live ? 76 : 48),
      )
      el.hidden = collide || x < l + 30 || x > w - r - 30 || y < 10 || y > h + 25
      if (!el.hidden) used.push({ x, y })
      el.style.left = x + 'px'
      el.style.top = Math.max(this.view.live ? 94 : 62, y) + 'px'
    })
  }
  update(view: View) {
    const old = this.view
    this.view = view
    if (view.items !== old?.items) {
      const visible = new Set(view.items.map((it) => it.id))
      for (const [id, entry] of this.entries)
        if (!visible.has(id)) {
          this.scene.remove(entry.mesh)
          if (entry.shade) this.scene.remove(entry.shade)
          this.entries.delete(id)
        }
      this.spin = []
      for (const it of view.items) {
        const last = this.entries.get(it.id)
        let mesh = last?.mesh
        if (!mesh || last?.it.kind !== it.kind) {
          if (mesh) this.scene.remove(mesh)
          mesh = model(it.kind)
          mesh.userData.id = it.id
          this.scene.add(mesh)
        }
        if (it !== last?.it) {
          if (last?.shade) this.scene.remove(last.shade)
          const shade = contact(it)
          if (shade) this.scene.add(shade)
          this.position(mesh, it)
          this.entries.set(it.id, { it, mesh, shade })
        }
        if (it.kind === 'wind') this.spin.push(mesh.getObjectByName('rotor')!)
      }
      this.render.shadowMap.needsUpdate = true
    }
    this.resetGrid(view.showGrid, !!view.brush || view.tool === 'move' || !view.items.length)
    if (view.brush?.kind !== old?.brush?.kind) {
      if (this.ghost) this.scene.remove(this.ghost)
      this.ghost = view.brush && model(view.brush.kind)
      if (this.ghost) {
        this.ghost.castShadow = false
        this.ghost.visible = false
        this.scene.add(this.ghost)
      }
    }
    setMarker(this.blue, this.entries.get(view.selected || '')?.it)
    if (this.lastPointer && !this.drag) this.hover(this.lastPointer)
    else if (!this.drag) this.clearHover()
    this.dirty = true
  }
  private position(obj: T.Mesh, it: Item) {
    obj.position.set(it.x, (isTile(it.kind) ? 0 : 0.13) + it.y, it.z)
    obj.rotation.y = (it.turn * Math.PI) / 2
    obj.updateMatrixWorld()
  }
  private point(e: MouseEvent) {
    const bounds = this.host.getBoundingClientRect()
    return { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
  }
  private aim(p: Pointer) {
    ray.setFromCamera(
      new T.Vector2((p.x * 2) / this.host.clientWidth - 1, 1 - (p.y * 2) / this.host.clientHeight),
      this.cam,
    )
    return ray.ray.intersectPlane(ground, new T.Vector3()) || new T.Vector3()
  }
  private hit(p: Pointer) {
    this.aim(p)
    const [h] = ray.intersectObjects(
      Array.from(this.entries.values(), (e) => e.mesh),
      true,
    )
    if (!h) return
    const id = h.object.userData.id || h.object.parent?.userData.id
    const it = this.entries.get(id)?.it
    if (it) return { it, h }
  }
  private candidate(p: Pointer) {
    const it = this.view.brush!
    const v = this.aim(p)
    if (isBlock(it.kind)) {
      const target = this.hit(p)
      if (target && isBlock(target.it.kind)) {
        const n = target.h.face!.normal.clone().transformDirection(target.h.object.matrixWorld).round()
        const b = target.it
        return { ...it, x: b.x + n.x * 2, y: b.y + n.y * 2, z: b.z + n.z * 2 }
      }
    }
    return onGrid(it, v.x, v.z)
  }
  private hover(p: Pointer) {
    this.lastPointer = p
    const v = this.aim(p)
    if (this.cursorInfo) this.cursorInfo.innerText = 'X  ' + Math.round(v.x) + '   Z  ' + Math.round(v.z)
    const { brush, tool, items, live } = this.view
    let cursor = 'default'
    this.hint.visible = this.red.visible = false
    if (brush && this.ghost) {
      const next = this.candidate(p)
      const blocked = issue(next, items)
      this.ghost.visible = true
      this.ghost.traverse((o) => {
        if (o instanceof T.Mesh) o.material = blocked ? ghostBad : ghostGood
      })
      this.position(this.ghost, next)
      setMarker(blocked ? this.red : this.hint, next)
      cursor = blocked ? 'not-allowed' : 'crosshair'
    } else {
      const hit = this.hit(p)?.it
      if (tool === 'pan') cursor = 'grab'
      else if (hit) {
        cursor = tool === 'move' ? 'move' : 'pointer'
        if (tool === 'erase' && !live) setMarker(this.red, hit)
        else if (tool === 'rotate' || tool === 'move') setMarker(this.hint, hit)
      }
    }
    this.host.style.cursor = cursor
    this.dirty = true
  }
  private clearHover = () => {
    if (this.ghost) this.ghost.visible = false
    this.hint.visible = this.red.visible = false
    this.host.style.cursor = 'default'
    this.lastPointer = undefined
    if (this.cursorInfo) this.cursorInfo.innerText = 'X  —   Z  —'
    this.dirty = true
  }
  private down = (e: PointerEvent) => {
    const p = this.point(e)
    this.host.setPointerCapture(e.pointerId)
    this.fingers.set(e.pointerId, p)
    if (this.fingers.size > 1) {
      this.drag = undefined
      this.startPinch = this.pinchDistance()
      return
    }
    const hit = this.hit(p)?.it
    const d: Drag = (this.drag = { start: p, last: p, button: e.button, moved: false, hit })
    if (
      hit &&
      (this.view.tool === 'move' || (hit.id === this.view.selected && this.view.tool === 'select')) &&
      !this.view.live &&
      !this.view.brush &&
      e.button === 0
    )
      d.offset = this.aim(p).sub(new T.Vector3(hit.x, 0, hit.z))
  }
  private pinchDistance() {
    const [p, q] = this.fingers.values()
    return Math.max(1, Math.hypot(p.x - q.x, p.y - q.y))
  }
  private pan(dx: number, dy: number) {
    const { yaw, pitch } = this.state
    const a = -dx / this.scale,
      b = -dy / (this.scale * Math.sin(pitch))
    this.dest.x = clamp(this.dest.x + a * Math.cos(yaw) + b * Math.sin(yaw), -85, 85)
    this.dest.z = clamp(this.dest.z - a * Math.sin(yaw) + b * Math.cos(yaw), -70, 70)
  }
  private dragged(d: Drag, p: Pointer) {
    const v = this.aim(p).sub(d.offset!)
    return onGrid(d.hit!, v.x, v.z)
  }
  private move = (e: PointerEvent) => {
    const p = this.point(e),
      d = this.drag
    const prev = this.fingers.get(e.pointerId)
    if (prev) this.fingers.set(e.pointerId, p)
    if (prev && this.fingers.size >= 2) {
      const distance = this.pinchDistance()
      this.zoom(distance / this.startPinch)
      this.startPinch = distance
      this.pan((p.x - prev.x) / 2, (p.y - prev.y) / 2)
      return
    }
    if (!d) {
      if (!prev && e.pointerType !== 'touch') this.hover(p)
      return
    }
    if (Math.hypot(p.x - d.start.x, p.y - d.start.y) < 5 && !d.moved) return
    d.moved = true
    const dx = p.x - d.last.x,
      dy = p.y - d.last.y
    d.last = p
    this.clearHover()
    this.host.style.cursor = 'grabbing'
    if (d.offset) {
      const it = this.dragged(d, p)
      setMarker(issue(it, this.view.items) ? this.red : this.hint, it)
    } else if (d.button !== 0 || this.view.tool === 'pan' || e.shiftKey) this.pan(dx, dy)
    else {
      this.dest.yaw -= dx * 0.007
      this.dest.pitch = clamp(this.dest.pitch + dy * 0.006, 0.23, 1.5707)
    }
  }
  private abortDrag = (e: PointerEvent) => {
    this.fingers.delete(e.pointerId)
    this.drag = undefined
    this.clearHover()
  }
  private up = (e: PointerEvent) => {
    const p = this.point(e),
      d = this.drag
    this.abortDrag(e)
    if (!d) return
    const { brush, tool, items } = this.view
    if (d.moved) {
      if (d.offset) {
        const target = this.dragged(d, p)
        const error = issue(target, items)
        if (error) this.view.warn(error)
        else this.view.edit(target, 'move')
      }
    } else if (d.button !== 0) this.view.cancel()
    else if (brush) this.put(p)
    else if (d.hit && !this.view.live && (tool === 'erase' || tool === 'rotate')) this.view.edit(d.hit, tool)
    else if (tool !== 'pan') this.view.select(d.hit?.id)
    if (e.pointerType !== 'touch') this.hover(p)
  }
  private put(p: Pointer) {
    const it = this.candidate(p)
    const error = issue(it, this.view.items)
    if (error) return this.view.warn(error)
    this.view.place(it)
  }
  private dragOver = (e: DragEvent) => {
    if (!this.view.brush) return
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    this.hover(this.point(e))
  }
  private drop = (e: DragEvent) => {
    e.preventDefault()
    if (this.view.brush) this.put(this.point(e))
    this.clearHover()
  }
  private wheel = (e: WheelEvent) => {
    e.preventDefault()
    const p = this.point(e)
    const pos = this.aim(p)
    const before = this.dest.zoom
    this.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 18 : 1), -180, 180) * 0.0015))
    const factor = 1 - before / this.dest.zoom
    this.dest.x = clamp(this.dest.x + (pos.x - this.state.x) * factor, -85, 85)
    this.dest.z = clamp(this.dest.z + (pos.z - this.state.z) * factor, -70, 70)
  }
  zoom(factor: number) {
    this.dest.zoom = clamp(this.dest.zoom * factor, 0.45, 6)
  }
  reset() {
    this.dest = home()
  }
  north() {
    this.dest.yaw = 0
  }
  top() {
    this.dest.pitch = this.dest.pitch > 1.5 ? elevation : 1.5707
    this.north()
  }
  focus(it: Item) {
    const height = catalog[it.kind][4]
    const offset = (it.y + height * 0.5) / Math.tan(elevation)
    this.dest = {
      ...home(),
      x: it.x - offset * Math.sin(bearing),
      z: it.z - offset * Math.cos(bearing),
      zoom: Math.min(3.5, 85 / (height + 20)),
    }
  }
  destroy() {
    this.events.abort()
    this.observer.disconnect()
    cancelAnimationFrame(this.raf)
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.LineSegments) {
        o.geometry.dispose()
        o.material.dispose()
        o.material.map?.dispose()
      }
      if (o instanceof T.DirectionalLight) o.shadow.dispose()
    })
    this.render.dispose()
    this.render.domElement.remove()
  }
}
