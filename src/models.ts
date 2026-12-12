import * as T from 'three'
import { building } from './buildings'
import { landscape } from './landscape'
import { catalog, isBlock, isTile, kinds, type Kind } from './park'

const cube = new T.BoxGeometry()
function box(g: T.Group, c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  const mesh = new T.Mesh(cube, new T.MeshLambertMaterial({ color: c }))
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  g.add(mesh)
  return mesh
}

function tile(kind: Kind) {
  const group = new T.Group()
  if (isBlock(kind)) {
    const c = { block: 0xe4ecef, brick: 0xe78053, glass: 0x55a4d5, turf: 0x9b7352 }[
      kind as 'block' | 'glass' | 'brick' | 'turf'
    ]
    box(group, c, 0, 1, 0, 1.99, 1.99, 1.99)
    if (kind === 'turf') box(group, 0x86c765, 0, 1.77, 0, 2, 0.46, 2)
    if (kind === 'glass')
      for (const a of [-0.94, 0.94]) {
        box(group, 0xcae5ed, a, 1, 0, 0.12, 2, 2)
        box(group, 0xcae5ed, 0, 1 + a, 0, 2, 0.12, 2)
      }
    return group
  }
  if (kind === 'pavement' || kind === 'plaza') {
    const r = catalog[kind][2] / 2
    for (let x = 1 - r; x < r; x += 2)
      for (let z = 1 - r; z < r; z += 2) box(group, 0xdedfd8, x, 0.04, z, 1.96, 0.08, 1.96)
    return group
  }
  const asphalt = 0x627084,
    curb = 0xd9dfe2,
    paint = 0xfff9e9
  box(group, asphalt, 0, 0.034, 0, 8, 0.068, 8)
  if (kind === 'road') {
    for (const i of [-1, 1]) {
      box(group, curb, 3.69 * i, 0.07, 0, 0.62, 0.14, 8)
      box(group, paint, 3.1 * i, 0.075, 0, 0.1, 0.015, 8)
      box(group, paint, 0, 0.075, i * 2, 0.15, 0.015, 2.25)
    }
  } else if (kind === 'bend') {
    for (const [r, w, c, h] of [
      [7.68, 0.62, curb, 0.14],
      [0.32, 0.62, curb, 0.14],
      [7.1, 0.1, paint, 0.078],
      [0.9, 0.1, paint, 0.078],
      [4, 0.16, paint, 0.078],
    ]) {
      for (let p = 0; p < 24; p++) {
        if (r === 4 && p % 12 > 6) continue
        const a = ((p + 0.5) * Math.PI) / 48
        box(group, c, 4 - r * Math.cos(a), h / 2, 4 - r * Math.sin(a), w, h, (r + w / 2) * 0.066).rotation.y = -a
      }
    }
  } else {
    for (const side of [-1, 1])
      for (let n = -5; n <= 5; n++) {
        box(group, paint, n * 0.54, 0.075, 3.53 * side, 0.28, 0.015, 0.74)
        box(group, paint, 3.53 * side, 0.075, n * 0.54, 0.74, 0.015, 0.28)
      }
  }
  return group
}

// Bake the many small facade and foliage parts to a single draw call per model.
// Keep a separate mesh with its own origin for anything that spins.
function bake(root: T.Group) {
  root.updateMatrixWorld(true)
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const v = new T.Vector3()
  root.traverse((m) => {
    if (!(m instanceof T.Mesh)) return
    const { normal, position } = m.geometry.attributes
    const a = positions.length / 3
    const index = m.geometry.index
    const color = m.material.color
    const nmat = new T.Matrix3().getNormalMatrix(m.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld)
      const ao = 0.84 + 0.16 * Math.min(1, Math.max(0, v.y) / 3)
      positions.push(v.x, v.y, v.z)
      colors.push(color.r * ao, color.g * ao, color.b * ao)
      v.fromBufferAttribute(normal, i).applyNormalMatrix(nmat)
      normals.push(v.x, v.y, v.z)
    }
    if (index) for (let i = 0; i < index.count; i++) indices.push(a + index.getX(i))
    else for (let i = 0; i < position.count; i++) indices.push(a + i)
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeBoundingBox()
  return geo
}

const finish = new T.MeshLambertMaterial({ vertexColors: true })
const cache = new Map<Kind, T.Mesh>()
export function model(kind: Kind): T.Mesh {
  if (cache.has(kind)) return cache.get(kind)!.clone()
  const [, cat, w, d] = catalog[kind]
  const g = cat === '建筑' || kind === 'station' ? building(kind) : cat === '地块' ? tile(kind) : landscape(kind)
  if (cat === '建筑' || kind === 'station') {
    box(g, 0xd7dfe0, 0, 0, 0, w + 0.9, 0.22, d + 0.9)
    box(g, 0xf0f1ec, 0, 0.1, 0, w + 0.4, 0.11, d + 0.4)
  }
  const rotor = g.getObjectByName('rotor') as T.Group | undefined
  const pos = rotor?.getWorldPosition(new T.Vector3())
  rotor?.removeFromParent()
  const obj = new T.Mesh(bake(g), finish)
  obj.castShadow = !isTile(kind)
  obj.receiveShadow = true
  if (rotor && pos) {
    rotor.position.setScalar(0)
    const blades = new T.Mesh(bake(rotor), finish)
    blades.name = 'rotor'
    blades.position.copy(pos)
    obj.add(blades)
  }
  cache.set(kind, obj)
  return obj.clone()
}

export function lights(scene: T.Scene) {
  const sky = new T.HemisphereLight(0xf4f9ff, 0xc7dbf3, 1.82)
  const sun = new T.DirectionalLight(0xfff3da, 2.17)
  sun.position.set(-48, 95, 62)
  scene.add(sky, sun)
  return sun
}

export function thumbnails(render: T.WebGLRenderer) {
  const w = 256,
    h = 172,
    columns = 5,
    rows = Math.ceil(kinds.length / columns)
  const scene = new T.Scene()
  const cam = new T.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.01, 400)
  lights(scene)
  render.setSize(columns * w, rows * h, false)
  render.setScissorTest(true)
  const bounds = new T.Box3(),
    v = new T.Vector3()
  kinds.forEach((kind, i) => {
    const obj = model(kind)
    scene.add(obj)
    cam.position.set(59, 52, 86)
    cam.lookAt(0, 0, 0)
    cam.updateMatrixWorld()
    obj.updateMatrixWorld()
    bounds.makeEmpty()
    obj.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const a = node.geometry.attributes.position
      for (let j = 0; j < a.count; j++)
        bounds.expandByPoint(
          v.fromBufferAttribute(a, j).applyMatrix4(node.matrixWorld).applyMatrix4(cam.matrixWorldInverse),
        )
    })
    const { x, y } = bounds.getSize(v)
    cam.zoom = 0.91 * Math.min(w / x, h / y)
    bounds.getCenter(v)
    cam.translateX(v.x)
    cam.translateY(v.y)
    cam.updateProjectionMatrix()
    const sx = (i % columns) * w,
      sy = (rows - 1 - Math.floor(i / columns)) * h
    render.setScissor(sx, sy, w, h)
    render.setViewport(sx, sy, w, h)
    render.render(scene, cam)
    scene.remove(obj)
  })
  render.setScissorTest(false)
  const sheet = document.createElement('canvas')
  sheet.width = columns * w
  sheet.height = rows * h
  sheet.getContext('2d', { willReadFrequently: true })!.drawImage(render.domElement, 0, 0)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  return Object.fromEntries(
    kinds.map((kind, i) => {
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(sheet, (i % columns) * w, Math.floor(i / columns) * h, w, h, 0, 0, w, h)
      return [kind, canvas.toDataURL()]
    }),
  ) as Record<Kind, string>
}
