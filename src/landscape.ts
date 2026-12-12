import * as THREE from 'three'

const TAU = Math.PI * 2
const white = 0xf5fafb
const steel = 0x78909f
const charcoal = 0x364957
const glass = 0x264761
const blue = 0x1986d7
const concrete = 0xcad4d6
const timber = 0x925c37
const cube = new THREE.BoxGeometry()
const crown = new THREE.DodecahedronGeometry(1)
const rock = new THREE.IcosahedronGeometry(1)
const paints = new Map<number, THREE.MeshLambertMaterial>()
const cylinders = new Map<string, THREE.CylinderGeometry>()

function part(
  parent: THREE.Group,
  shape: THREE.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  w = 1,
  h = 1,
  d = 1,
) {
  if (!paints.has(color)) paints.set(color, new THREE.MeshLambertMaterial({ color }))
  const mesh = new THREE.Mesh(shape, paints.get(color))
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  parent.add(mesh)
  return mesh
}

function group(parent: THREE.Group, x: number, y: number, z: number) {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

function box(g: THREE.Group, color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  return part(g, cube, color, x, y, z, w, h, d)
}

function post(
  g: THREE.Group,
  color: number,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  sides = 8,
  taper = 1,
) {
  const key = sides + '/' + taper
  if (!cylinders.has(key)) cylinders.set(key, new THREE.CylinderGeometry(taper, 1, 1, sides))
  return part(g, cylinders.get(key)!, color, x, y, z, radius, height, radius)
}

function tree(g: THREE.Group, variant = 0) {
  const [dark, shade, leaf, light] = [
    [0x287251, 0x36955b, 0x54b15a, 0x8acb5d],
    [0x34784c, 0x509849, 0x80bb4f, 0xb4d85f],
    [0x1a7058, 0x28895e, 0x39a968, 0x69c86a],
  ][variant]
  post(g, timber, 0, 1.48, 0, 0.24, 2.96, 6, 0.6)
  post(g, timber, 0.31, 2.06, 0, 0.14, 1.34, 5, 0.6).rotation.z = -0.65
  part(g, crown, dark, -0.06, 2.98, -0.2, 1.59, 1.17, 1.48)
  part(g, crown, shade, 0.82, 3.41, -0.22, 1.19, 1.32, 1.39)
  part(g, crown, leaf, -0.72, 3.71, -0.42, 1.32, 1.45, 1.36)
  part(g, crown, leaf, 0.04, 3.55, 0.81, 1.47, 1.21, 1.21)
  part(g, crown, light, 0.11, 4.49, 0.03, 1.4, 1.18, 1.35).rotation.y = 0.66
}

function pine(g: THREE.Group) {
  post(g, timber, 0, 1, 0, 0.23, 2, 6, 0.7)
  const colors = [0x196452, 0x227f5d, 0x399e64, 0x64b965]
  colors.forEach((color, i) => {
    const h = 3.15 - i * 0.24
    post(g, color, 0, 1.07 + i + h / 2, 0, 1.94 - i * 0.32, h, 7, 0).rotation.y = i * 0.7
  })
}

function hedge(g: THREE.Group) {
  box(g, 0x327745, 0, 0.46, 0, 5.84, 0.92, 1.56)
  for (let i = -2; i <= 2; i++) {
    part(g, crown, i % 2 ? 0x67b855 : 0x80c754, i * 1.11, 0.66, 0, 0.83, 0.57, 1.02)
  }
}

function grove(g: THREE.Group) {
  const conifer = group(g, -1.98, 0, -1.14)
  conifer.scale.setScalar(0.91)
  pine(conifer)
  const maple = group(g, 1.96, 0, -0.56)
  tree(maple, 1)
  const bush = group(g, -0.28, 0, 1.28)
  bush.scale.setScalar(0.72)
  tree(bush, 2)
  for (const [x, z, color] of [
    [-2.76, 1, 0x84bc44],
    [-1.98, 1.82, 0x61ac55],
    [2.06, 1.34, 0x318758],
    [2.88, 0.97, 0x61ac55],
  ]) {
    part(g, crown, color, x, 0.57, z, 1.05, 0.61, 0.91)
  }
}

function lamp(g: THREE.Group) {
  post(g, steel, 0, 0.16, -0.41, 0.24, 0.32)
  post(g, charcoal, 0, 2.52, -0.41, 0.1, 4.8, 8, 0.62)
  box(g, charcoal, 0, 4.82, -0.14, 0.14, 0.13, 0.8).rotation.x = -0.22
  box(g, charcoal, 0, 4.91, 0.53, 0.39, 0.15, 0.84)
  box(g, 0xffeca6, 0, 4.81, 0.53, 0.34, 0.07, 0.75)
}

function wind(g: THREE.Group) {
  post(g, concrete, 0, 0.18, 0, 1.88, 0.36, 12, 0.94)
  post(g, blue, 0, 0.88, 0, 0.92, 1.08, 12, 0.91)
  post(g, white, 0, 9.62, 0, 0.84, 16.45, 12, 0.5)
  post(g, blue, 0, 1.72, 0, 0.85, 0.13, 12)
  box(g, steel, 0, 1.17, 0.87, 0.67, 1.65, 0.12)
  box(g, white, 0, 18, -0.39, 1.38, 1.35, 3.25)
  box(g, blue, 0, 17.83, -0.41, 1.41, 0.32, 3.26)
  box(g, steel, 0, 18.76, -1.08, 0.86, 0.18, 0.96)
  post(g, 0xff6040, 0, 18.94, -1.22, 0.12, 0.18)

  // Rotor origin coincides with the bearing so the entire assembly spins in XY.
  const rotor = group(g, 0, 18, 1.54)
  rotor.name = 'rotor'
  post(rotor, blue, 0, 0, 0, 0.8, 0.79, 12).rotation.x = Math.PI / 2
  post(rotor, white, 0, 0, 0.71, 0.72, 0.78, 12, 0.28).rotation.x = Math.PI / 2
  const shape = new THREE.Shape()
  shape.moveTo(-0.2, 0.57)
  shape.lineTo(-0.48, 1.64)
  shape.lineTo(-0.16, 6.52)
  shape.lineTo(0.23, 6.52)
  shape.lineTo(0.37, 2)
  shape.lineTo(0.2, 0.57)
  shape.closePath()
  const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.19, bevelEnabled: false })
  for (let i = 0; i < 3; i++) {
    const arm = group(rotor, 0, 0, 0)
    arm.rotation.z = (TAU * i) / 3 + 0.27
    part(arm, blade, white, 0, 0, -0.095)
    box(arm, blue, 0.035, 6.97, 0, 0.38, 0.9, 0.185)
  }
}

function solar(g: THREE.Group) {
  for (const row of [-2, 2]) {
    for (const x of [-4.66, 0, 4.66]) {
      box(g, concrete, x, 0.13, row, 0.65, 0.26, 2.5)
      box(g, steel, x, 0.91, row, 0.23, 1.38, 0.23)
      box(g, steel, x, 1.48, row, 0.19, 0.18, 3.4).rotation.x = 0.45
    }
    const table = group(g, 0, 1.64, row)
    table.rotation.x = 0.45
    box(table, 0xc6dcec, 0, 0, 0, 11.91, 0.16, 3.51)
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 1.97
      box(table, i % 2 ? 0x1b467d : 0x214f8b, x, 0.09, 0, 1.9, 0.04, 3.4)
      box(table, 0x74acd8, x, 0.12, 0, 0.023, 0.016, 3.4)
    }
    for (let i = -2; i <= 2; i++) {
      box(table, 0x81b8df, 0, 0.12, i * 0.57, 11.73, 0.015, 0.024)
    }
  }
}

function wheels(g: THREE.Group, width: number, axle: number, r: number) {
  for (const z of [axle, -axle]) {
    post(g, 0x25313d, 0, r, z, r, width, 8).rotation.z = Math.PI / 2
    post(g, concrete, 0, r, z, r * 0.56, width + 0.025, 8).rotation.z = Math.PI / 2
  }
}

function car(g: THREE.Group, color = white) {
  wheels(g, 1.83, 1.19, 0.31)
  box(g, color, 0, 0.59, 0, 1.8, 0.58, 3.91)
  box(g, charcoal, 0, 0.53, 1.96, 0.97, 0.16, 0.035)
  box(g, glass, 0, 1.11, -0.18, 1.67, 0.5, 1.69)
  box(g, glass, 0, 1.09, 0.82, 1.65, 0.28, 0.76).rotation.x = 0.66
  box(g, glass, 0, 1.09, -1.18, 1.65, 0.28, 0.67).rotation.x = -0.74
  box(g, color, 0, 1.4, -0.18, 1.68, 0.14, 1.77)
  box(g, charcoal, 0, 1.12, -0.3, 1.7, 0.49, 0.09)
  for (const side of [-1, 1]) {
    box(g, 0xffefb7, side * 0.62, 0.71, 1.95, 0.43, 0.14, 0.05)
    box(g, 0xe8422e, side * 0.62, 0.7, -1.95, 0.49, 0.15, 0.05)
    box(g, color, side * 0.89, 0.99, 0.62, 0.2, 0.11, 0.14)
  }
}

function bus(g: THREE.Group) {
  wheels(g, 1.94, 2.44, 0.42)
  box(g, blue, 0, 0.98, 0, 1.91, 1.14, 7.92)
  box(g, glass, 0, 2, 0, 1.9, 1.21, 7.91)
  box(g, white, 0, 2.65, 0, 1.92, 0.17, 7.95)
  box(g, concrete, 0, 2.84, -0.35, 1.3, 0.22, 3.2)
  for (const z of [-1.19, 0.49]) post(g, steel, 0, 2.96, z, 0.5, 0.05, 10)
  for (let i = -3; i <= 3; i++) {
    box(g, charcoal, 0, 2, i * 1.14, 1.93, 1.21, 0.1)
  }
  box(g, white, 0, 1.08, 0, 1.925, 0.12, 7.94)
  for (const z of [2.81, -1.72]) {
    box(g, charcoal, 0.97, 1.53, z, 0.045, 1.98, 1.02)
    box(g, glass, 0.98, 1.95, z, 0.036, 1.03, 0.88)
  }
  for (const side of [-1, 1]) {
    box(g, 0xffefb7, side * 0.72, 0.85, 3.97, 0.35, 0.19, 0.05)
    box(g, 0xe8422e, side * 0.72, 0.85, -3.97, 0.33, 0.19, 0.05)
  }
  box(g, charcoal, 0, 2.37, 3.96, 1.45, 0.26, 0.04)
  box(g, 0xf8b852, 0, 2.37, 3.985, 0.83, 0.09, 0.02)
}

function parking(g: THREE.Group) {
  box(g, 0x657786, 0, 0.06, 0, 22, 0.12, 14)
  box(g, concrete, -10.85, 0.16, 0, 0.3, 0.25, 14)
  const rows = [
    [white, 0x223647, 0, 0x2e989d, white, 0, 0x344760, 0],
    [0, 0xf3ab32, white, 0, 0, 0x1f3144, 0, white],
  ]
  rows.forEach((colors, i) => {
    const side = i ? 1 : -1
    box(g, concrete, 0, 0.16, side * 6.85, 22, 0.24, 0.3)
    box(g, concrete, 10.85, 0.16, side * 4.39, 0.3, 0.24, 4.64)
    for (let j = -4; j <= 4; j++) {
      box(g, white, j * 2.61, 0.137, side * 4.37, 0.085, 0.025, 4.54)
    }
    colors.forEach((paint, j) => {
      const x = (j - 3.5) * 2.61
      box(g, 0xf2c565, x, 0.21, side * 6.13, 1.54, 0.18, 0.19)
      if (!paint) return
      const parked = group(g, x, 0.12, side * 4.36)
      parked.rotation.y = (i + (j === 2 ? 1 : 0)) * Math.PI
      car(parked, paint)
    })
  })
  // Two opposing lane arrows in the aisle.
  for (const sign of [-1, 1]) {
    const arrow = group(g, sign * 7.6, 0.137, sign * 0.92)
    arrow.rotation.y = sign === 1 ? 0 : Math.PI
    box(arrow, white, 0, 0, 0, 2.18, 0.025, 0.17)
    for (const wing of [-1, 1]) {
      box(arrow, white, 0.8, 0, wing * 0.2, 0.82, 0.025, 0.17).rotation.y = wing * 0.54
    }
  }
}

function bench(root: THREE.Group) {
  const g = group(root, 0, 0, 0)
  g.scale.y = 0.72
  for (const end of [-1.29, 1.29]) {
    box(g, charcoal, end, 0.29, 0, 0.17, 0.58, 0.74)
    box(g, charcoal, end, 0.93, -0.42, 0.13, 0.84, 0.1).rotation.x = -0.15
  }
  for (let i = -1; i <= 1; i++) {
    box(g, 0xc98846, 0, 0.61, i * 0.31, 3.59, 0.12, 0.28)
    box(g, 0xb6753c, 0, 1.06 + i * 0.22, -0.36 - i * 0.033, 3.59, 0.19, 0.1).rotation.x = -0.15
  }
}

function charger(root: THREE.Group) {
  const g = group(root, 0, 0, 0)
  g.scale.y = 0.85
  box(g, concrete, 0, 0.11, 0, 1.63, 0.22, 1.27)
  box(g, white, 0, 1.22, 0, 1.02, 2, 0.55)
  box(g, 0x1aba94, 0, 2.26, 0, 1.06, 0.16, 0.59)
  box(g, charcoal, 0, 1.69, 0.28, 0.78, 0.67, 0.06)
  box(g, 0x87e7ea, 0, 1.79, 0.32, 0.5, 0.26, 0.03)
  box(g, 0x1aba94, 0, 0.67, 0.28, 0.99, 0.17, 0.05)
  for (const side of [-1, 1]) {
    const cable = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.46, 1.03, 0),
      new THREE.Vector3(side * 0.74, 0.51, 0.01),
      new THREE.Vector3(side * 0.85, 1.28, 0.14),
      new THREE.Vector3(side * 0.51, 1.69, 0.16),
    ])
    part(g, new THREE.TubeGeometry(cable, 10, 0.054, 5), charcoal, 0, 0, 0)
  }
}

function camera(g: THREE.Group) {
  post(g, concrete, 0, 0.17, -0.37, 0.38, 0.34)
  post(g, steel, 0, 2.02, -0.37, 0.13, 3.55, 8, 0.65)
  box(g, white, 0, 3.1, -0.16, 0.4, 0.57, 0.32)
  box(g, charcoal, 0, 3.37, 0, 0.17, 0.16, 0.81)
  const head = group(g, 0, 3.62, 0.38)
  head.rotation.x = 0.38
  box(head, white, 0, 0, 0, 0.58, 0.43, 0.89)
  box(head, charcoal, 0, 0, 0.46, 0.47, 0.35, 0.1)
  post(head, blue, 0, 0, 0.53, 0.11, 0.05).rotation.x = Math.PI / 2
}

function pond(g: THREE.Group) {
  // A closed shoreline with a wider pool by the fountain and a recessed garden.
  const shore = new THREE.CatmullRomCurve3(
    [
      [-9.7, 0.48],
      [-8.55, -3.6],
      [-4.14, -6.18],
      [-0.6, -5.5],
      [4.5, -6.45],
      [8.63, -4.25],
      [9.72, -0.56],
      [8.16, 3.54],
      [4.51, 5.26],
      [0.11, 4.61],
      [-4.6, 6.59],
      [-8.19, 4.47],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
  )
  const shape = new THREE.Shape(shore.getPoints(48).map((p) => new THREE.Vector2(p.x, -p.z)))
  const layer = new THREE.ExtrudeGeometry(shape, { bevelEnabled: false, depth: 1 })
  layer.rotateX(-Math.PI / 2)
  function shelf(radius: number, y: number, h: number, color: number) {
    part(g, layer, color, 0, y, 0, radius, h, radius)
  }
  shelf(1, 0, 0.14, 0xe1ddca)
  shelf(0.89, 0.14, 0.18, 0xf6f6eb)
  shelf(0.85, 0.32, 0.016, 0x7ce2da)
  shelf(0.78, 0.336, 0.016, 0x43cbd6)
  shelf(0.64, 0.352, 0.016, 0x24b5d2)

  const fountain = group(g, 1.87, 0.37, -0.74)
  fountain.scale.y = 0.675
  post(fountain, 0x9df2f4, 0, 0.01, 0, 1.21, 0.02, 16)
  post(fountain, white, 0, 0.19, 0, 0.81, 0.38, 12, 0.7)
  post(fountain, 0xcdfbff, 0, 1.99, 0, 0.17, 3.37, 7, 0.47)
  const jet = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0.31, 0),
    new THREE.Vector3(1.33, 4.64, 0),
    new THREE.Vector3(2.61, 0, 0),
  )
  const water = new THREE.TubeGeometry(jet, 9, 0.067, 5)
  for (let i = 0; i < 8; i++) {
    const arm = group(fountain, 0, 0, 0)
    arm.rotation.y = (TAU * i) / 8
    part(arm, water, 0xb6f8fd, 0, 0, 0, 1, i % 2 ? 0.7 : 1, 1)
    post(arm, 0xc2fbfc, 2.61, 0.02, 0, 0.27, 0.046, 7)
    part(arm, rock, 0xe0fcff, 0.28, i % 2 ? 3.76 : 3.51, 0, 0.1, 0.15, 0.1)
  }
  for (const [x, z, angle] of [
    [-5.42, -4.51, 0.45],
    [0.91, 4.13, -0.14],
    [8.37, 0.18, 1.33],
  ]) {
    const cluster = group(g, x, 0.29, z)
    cluster.rotation.y = angle
    part(cluster, rock, 0xa7b2b1, -0.92, 0.35, 0, 0.9, 0.68, 0.86)
    part(cluster, rock, 0xc2c8bc, -0.27, 0.22, 0.42, 0.73, 0.53, 0.66)
    part(cluster, crown, 0x499b4e, 0.5, 0.47, -0.21, 1.09, 0.79, 0.83)
    part(cluster, crown, 0x93c753, 1.22, 0.33, 0, 0.81, 0.5, 0.69)
  }
  for (const [x, z] of [
    [-6.24, 0.9],
    [-5.61, 1.44],
    [-5.31, 0.6],
    [-4.56, 1.02],
    [-4.95, 1.81],
  ]) {
    post(g, 0x63ae52, x, 0.38, z, 0.41, 0.036, 7)
    part(g, rock, 0xffadab, x, 0.48, z, 0.18, 0.11, 0.18)
  }
}

const models: Record<string, (g: THREE.Group) => void> = {
  tree,
  pine,
  hedge,
  grove,
  lamp,
  wind,
  solar,
  car,
  bus,
  parking,
  bench,
  charger,
  camera,
  pond,
}

export function landscape(kind: string): THREE.Group {
  const root = new THREE.Group()
  if (Object.hasOwn(models, kind)) models[kind](root)
  return root
}
