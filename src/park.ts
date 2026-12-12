import type { Binding } from './telemetry'

export const categories = ['全部', '建筑', '设施', '景观', '地块'] as const
export const catalog = {
  tower: ['总部大厦', '建筑', 22, 18, 39],
  office: ['办公楼', '建筑', 20, 16, 23],
  lab: ['研发中心', '建筑', 22, 16, 14],
  factory: ['智慧工厂', '建筑', 26, 18, 12],
  warehouse: ['仓储中心', '建筑', 20, 16, 9],
  station: ['变电站', '设施', 12, 10, 6],
  wind: ['风力发电机', '设施', 16, 6, 26],
  solar: ['光伏阵列', '设施', 12, 8, 3],
  tree: ['乔木', '景观', 4, 4, 5.6],
  grove: ['小树林', '景观', 8, 6, 6],
  pine: ['松树', '景观', 4, 4, 6.5],
  hedge: ['绿篱', '景观', 6, 2, 1.2],
  pond: ['景观水池', '景观', 20, 14, 3],
  bench: ['长椅', '景观', 4, 2, 1],
  lamp: ['路灯', '设施', 2, 2, 5],
  parking: ['停车场', '设施', 22, 14, 2],
  camera: ['监控设备', '设施', 2, 2, 4],
  charger: ['充电桩', '设施', 2, 2, 2],
  car: ['小汽车', '设施', 2, 4, 1.5],
  bus: ['园区巴士', '设施', 2, 8, 3],
  block: ['混凝土块', '地块', 2, 2, 2],
  glass: ['玻璃砖', '地块', 2, 2, 2],
  brick: ['红砖块', '地块', 2, 2, 2],
  turf: ['草方块', '地块', 2, 2, 2],
  road: ['直行道路', '地块', 8, 8, 0],
  bend: ['转弯道路', '地块', 8, 8, 0],
  crossing: ['十字路口', '地块', 8, 8, 0],
  pavement: ['步道', '地块', 2, 2, 0],
  plaza: ['广场', '地块', 8, 8, 0],
} as const
export type Kind = keyof typeof catalog
export const kinds = Object.keys(catalog) as Kind[]
export const isTile = (kind: Kind) => catalog[kind][4] === 0
export const isBlock = (kind: Kind) => catalog[kind][1] === '地块' && !isTile(kind)
export const size = { x: 132, z: 100 }
export type Item = {
  id: string
  kind: Kind
  name: string
  x: number
  z: number
  y: number
  turn: number
  binding?: Binding
}
export type Park = { name: string; items: Item[] }

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  // Plain HTTP on a local network may expose getRandomValues without randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const s = Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('')
  return [s.slice(0, 8), s.slice(8, 12), s.slice(12, 16), s.slice(16, 20), s.slice(20)].join('-')
}
export function createItem(kind: Kind, x = 0, z = 0, turn = 0): Item {
  return { id: newId(), kind, name: catalog[kind][0], x, z, y: 0, turn }
}

export function footprint({ kind, turn }: Item) {
  const [, , w, d] = catalog[kind]
  return turn % 2 ? { w: d, d: w } : { w, d }
}
function snap(value: number, width: number, step: number) {
  const offset = (width / 2) % 2
  return Math.round((value - offset) / step) * step + offset
}
export function onGrid(it: Item, x: number, z: number): Item {
  const { w, d } = footprint(it)
  const step = isTile(it.kind) && w === 8 ? 8 : 2
  return { ...it, x: snap(x, w, step), z: snap(z, d, step) }
}
export function issue(it: Item, items: Item[]) {
  const { w, d } = footprint(it)
  if (Math.abs(it.x) + w / 2 > size.x / 2 || Math.abs(it.z) + d / 2 > size.z / 2 || it.y < 0 || it.y > 60)
    return '超出园区范围'
  for (const other of items) {
    if (it.id === other.id || isTile(it.kind) !== isTile(other.kind)) continue
    const b = footprint(other)
    if (2 * Math.abs(it.x - other.x) >= w + b.w || 2 * Math.abs(it.z - other.z) >= d + b.d) continue
    if (isTile(it.kind) || (it.y < other.y + catalog[other.kind][4] && other.y < it.y + catalog[it.kind][4]))
      return '位置已被「' + other.name + '」占用'
  }
}

export function example(): Park {
  const items: Item[] = []
  function add(kind: Kind, x: number, z: number, turn = 0) {
    const obj = createItem(kind, x, z, turn)
    items.push(obj)
    return obj
  }
  function meter(it: Item, name: string, source: string, label: string, unit: string) {
    it.name = name
    it.binding = { url: 'demo://' + source, path: 'data.value', label, unit, interval: 10 }
  }
  // A continuous ring and two avenues, constructed from the same editable pieces as the palette.
  for (let x = -56; x <= 56; x += 8) {
    for (let z = -40; z <= 40; z += 8) {
      const col = Math.abs(x) === 56 || x === 8
      const row = Math.abs(z) === 40 || z === 8
      if (col && row) {
        if (Math.abs(x) === 56 && Math.abs(z) === 40) add('bend', x, z, z < 0 ? (x < 0 ? 0 : 3) : x < 0 ? 1 : 2)
        else add('crossing', x, z)
      } else if (col || row) add('road', x, z, row ? 1 : 0)
    }
  }
  meter(add('tower', -12, -17), '总部大厦', 'power', '实时功率', 'kW')
  add('office', -38, -20).name = '创智办公楼'
  meter(add('lab', -36, 24), '研发中心', 'temperature', '室内温度', '°C')
  meter(add('factory', 32, -16), '智慧工厂', 'flow', '今日产量', '件')
  add('pond', -9, 24)
  add('parking', 36, 24)
  add('solar', 48, -30)
  add('solar', 34, -30)
  add('wind', 20, -32)
  meter(add('wind', 44, 47, 0), '风力发电机', 'power', '发电功率', 'kW')
  add('wind', 22, 47)
  add('station', 18, 25, 1)
  add('bench', -9, 15, 0)
  add('bench', -9, 33, 2)
  for (const [x, z, t] of [
    [-12, -4, 0],
    [-12, 0, 0],
    [-38, -8, 0],
    [-38, -4, 0],
    [-38, 0, 0],
    [32, -4, 0],
    [32, 0, 0],
    [-36, 14, 0],
    [36, 14, 0],
  ]) {
    for (let a = -3; a <= 3; a += 2) for (const b of [-1, 1]) add('pavement', x + a, z + b, t)
  }
  for (const [x, z, t] of [
    [-16, 10, 1],
    [28, 6, 3],
    [6, 22, 2],
    [10, -6, 0],
    [-58, -12, 0],
    [54, 23, 2],
    [-32, 38, 3],
    [40, -42, 1],
    [-54, 30, 2],
  ])
    add('car', x, z, t)
  add('bus', -6, 42, 1)
  for (const [x, z, t] of [
    [-33, 2, 0],
    [0, 2, 1],
    [16, 2, 0],
    [50, 14, 2],
    [-50, 14, 0],
    [-25, 34, 3],
    [2, 34, 2],
    [2, -34, 2],
    [50, -24, 0],
    [-50, -27, 0],
    [-50, -2, 0],
    [14, -27, 1],
  ])
    add('lamp', x, z, t)
  for (const x of [-46, -30, -21, -4, 18, 29, 45]) add('hedge', x, 34)
  for (const x of [-46, -28, -20, -5, 20, 43]) add('hedge', x, 2)
  for (const x of [-46, -30, -20, -10]) add('grove', x, -32)
  for (const [x, z] of [
    [-45, -6],
    [-29, -6],
    [-19, -4],
    [-4, -4],
    [20, -3],
    [44, -3],
    [-50, 25],
    [15, -20],
    [49, -18],
    [18, 16],
    [24, 14],
    [-21, 25],
  ]) {
    const obj = createItem('grove', x, z, Math.abs(x) === 49 || x === -50 || x === 15 || x === -21 ? 1 : 0)
    if (!issue(obj, items)) items.push(obj)
  }
  let seed = 104
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function trees(x: number, z: number) {
    const kind = random() < 0.28 ? 'pine' : 'tree'
    const it = createItem(kind, x, z, Math.floor(random() * 4))
    if (!issue(it, items)) items.push(it)
  }
  for (let x = -62; x <= 62; x += 5) {
    trees(x, -47)
    if (x < -16 || x > 6) trees(x, 47)
  }
  for (let z = -41; z <= 42; z += 5) {
    if (Math.abs(z - 8) > 4) trees(-63, z)
    if (random() > 0.12) trees(63, z)
  }
  for (let z = -32; z <= 34; z += 6) {
    for (const x of [-50, -26, 1, 15, 50]) trees(x, z)
  }
  for (let x = -47; x <= 50; x += 6) for (const z of [-3, 14, 33]) trees(x, z)
  return { name: '云栖科技园', items }
}
