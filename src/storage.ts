import { catalog, example, footprint, size, type Item, type Park } from './park'
import { validateBinding } from './telemetry'

const storageKey = 'twinpark.v1'
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function parsePark(raw: string): Park {
  let park: Partial<Park>
  try {
    park = JSON.parse(raw)
  } catch {
    throw new Error('文件不是有效的 JSON，请选择导出的园区文件')
  }
  if (!park || typeof park.name !== 'string' || !park.name.trim() || !Array.isArray(park.items)) {
    throw new Error('文件缺少园区名称或模型列表')
  }
  const ids = new Set<string>()
  const items = park.items.map((input, index): Item => {
    const prefix = `第 ${index + 1} 个模型`
    if (!input || typeof input.id !== 'string' || !uuid.test(input.id)) {
      throw new Error(prefix + '的 ID 不是有效的 UUID')
    }
    const { id, kind, name, x, y, z, turn, binding } = input
    if (ids.has(id.toLowerCase())) throw new Error(prefix + '的 ID 重复')
    ids.add(id.toLowerCase())
    if (typeof kind !== 'string' || !Object.hasOwn(catalog, kind)) throw new Error(prefix + '的类型不受支持')
    if (typeof name !== 'string' || !name.trim()) throw new Error(prefix + '缺少名称')
    if (!Number.isInteger(turn) || turn < 0 || turn > 3) throw new Error(prefix + '的旋转方向无效')
    const item: Item = { id, kind, name, x, y, z, turn }
    const { w, d } = footprint(item)
    if (
      ![x, y, z].every(Number.isFinite) ||
      y < 0 ||
      y > 60 ||
      Math.abs(x) + w / 2 > size.x / 2 ||
      Math.abs(z) + d / 2 > size.z / 2
    ) {
      throw new Error(prefix + '的坐标无效或超出园区范围')
    }
    if (binding !== undefined) {
      const error = validateBinding(binding)
      if (error) throw new Error(prefix + '的接口配置有误，' + error)
      const { url, path, label, unit, interval, max } = binding
      item.binding = { url: url.trim(), path: path.trim(), label, unit, interval }
      if (max !== undefined) item.binding.max = max
    }
    return item
  })
  return { name: park.name, items }
}

export function loadPark(): Park {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) return parsePark(raw)
  } catch {
    // Storage can be unavailable in private contexts, or contain an older project format.
  }
  return example()
}

export function savePark(park: Park): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(park))
    return true
  } catch {
    return false
  }
}

export function downloadPark(park: Park): void {
  const file = new Blob([JSON.stringify(park, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = park.name.replace(/[\\/:*?"<>|]/g, '_').trim() + '.json'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
