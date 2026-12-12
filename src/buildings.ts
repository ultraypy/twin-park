import * as THREE from 'three'

const shell = 0xf4f7fb
const concrete = 0xd0dce5
const metal = 0x93adbf
const steel = 0x4a6882
const graphite = 0x263f57
const cobalt = 0x2568bd
const amber = 0xff8c28
const safety = 0xffc23b
const glass = [0x205482, 0x27649a, 0x327ab1, 0x418dc4, 0x5fa7d7, 0x88c5e7]

type Strip = (color: number, offset: number, length: number, y: number, h: number, depth?: number) => void

// X and Z specify the centre of a part. Y is the elevation of its bottom face.
class Architecture {
  readonly model = new THREE.Group()
  private readonly cube = new THREE.BoxGeometry()
  private readonly drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 12)
  private readonly finishes = new Map<number, THREE.MeshLambertMaterial>()

  private part(
    geometry: THREE.BufferGeometry,
    color: number,
    x: number,
    z: number,
    w: number,
    d: number,
    y: number,
    h: number,
  ) {
    let mat = this.finishes.get(color)
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({ color })
      this.finishes.set(color, mat)
    }
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.scale.set(w, h, d)
    mesh.position.set(x, y + h / 2, z)
    this.model.add(mesh)
    return mesh
  }

  private box(color: number, x: number, z: number, w: number, d: number, y: number, h: number) {
    return this.part(this.cube, color, x, z, w, d, y, h)
  }

  private cylinder(color: number, x: number, z: number, diameter: number, y: number, h: number) {
    return this.part(this.drum, color, x, z, diameter, diameter, y, h)
  }

  // Local strips keep the same detail on each facade when a building is rotated.
  private walls(
    x: number,
    z: number,
    w: number,
    d: number,
    draw: (strip: Strip, length: number, side: boolean) => void,
  ) {
    for (const sign of [-1, 1]) {
      draw(
        (color, dx, width, y, h, thickness = 0.1) => {
          this.box(color, x + dx, z + (sign * (d + thickness)) / 2, width, thickness, y, h)
        },
        w,
        false,
      )
      draw(
        (color, dz, width, y, h, thickness = 0.1) => {
          this.box(color, x + (sign * (w + thickness)) / 2, z + dz, thickness, width, y, h)
        },
        d,
        true,
      )
    }
  }

  private parapet(x: number, z: number, w: number, d: number, y: number, h = 0.48, color = shell) {
    this.box(concrete, x, z, w, d, y, 0.12)
    for (const sign of [-1, 1]) {
      this.box(color, x, z + sign * (d / 2 - 0.14), w, 0.28, y, h)
      this.box(color, x + sign * (w / 2 - 0.14), z, 0.28, d - 0.56, y, h)
    }
  }

  private chiller(x: number, z: number, y: number, count = 2) {
    this.box(steel, x, z, 1.8 * count, 1.72, y, 0.24)
    this.box(shell, x, z, 1.8 * count + 0.16, 1.92, y + 0.24, 0.94)
    for (let i = 0; i < count; i++) {
      const u = x + (i - (count - 1) / 2) * 1.8
      this.cylinder(metal, u, z, 1.43, y + 1.18, 0.11)
      this.cylinder(steel, u, z, 1.13, y + 1.29, 0.04)
      this.cylinder(metal, u, z, 0.4, y + 1.33, 0.06)
      this.box(metal, u, z + 0.98, 1.46, 0.06, y + 0.43, 0.52)
    }
  }

  private planter(x: number, z: number, w: number, d: number, y: number) {
    this.box(shell, x, z, w, d, y, 0.38)
    this.box(0x6eb264, x, z, w - 0.22, d - 0.22, y + 0.38, 0.48)
    this.box(0x97ca60, x - w * 0.2, z, w * 0.48, d - 0.34, y + 0.86, 0.17)
  }

  private entry(x: number, z: number, y: number, trim = shell) {
    this.box(graphite, x, z + 0.12, 4.16, 0.42, y, 2.83)
    for (const sign of [-1, 1]) {
      this.box(glass[3], x + sign * 0.94, z + 0.37, 1.7, 0.1, y, 2.64)
      this.box(shell, x + sign * 0.28, z + 0.46, 0.075, 0.1, y + 0.92, 0.75)
      this.box(concrete, x + sign * 2.68, z + 1.32, 0.22, 0.22, y, 2.87)
    }
    this.box(trim, x, z + 0.85, 6.64, 1.96, y + 2.82, 0.31)
    this.box(0xffdc8d, x, z + 1.84, 5.8, 0.05, y + 2.9, 0.1)
  }

  private lobby(w: number, d: number, front: number, height: number) {
    this.box(concrete, 0, 0, w, d, 0, 0.21)
    this.box(graphite, 0, 0, w - 1.18, d - 1.18, 0.21, 0.24)
    this.box(glass[0], 0, front - (d - 2.9) / 2, w - 2.2, d - 2.9, 0.43, height - 0.43)
    this.walls(0, front - (d - 2.9) / 2, w - 2.2, d - 2.9, (strip, length) => {
      const n = Math.round(length / 2.4)
      for (let i = 0; i < n; i++) {
        const c = length * ((i + 0.5) / n - 0.5)
        strip(glass[i % 3 ? 1 : 2], c, length / n - 0.13, 0.49, height - 0.73)
        strip(concrete, c - length / (2 * n), 0.16, 0.43, height - 0.43, 0.24)
      }
    })
    this.box(shell, 0, front - (d - 2.9) / 2, w - 0.84, d - 1.55, height - 0.34, 0.42)
  }

  private stories(
    x: number,
    z: number,
    w: number,
    d: number,
    y: number,
    floors: number,
    pitch: number,
    ribbon = false,
  ) {
    const h = floors * pitch
    this.box(glass[0], x, z, w, d, y, h)
    this.walls(x, z, w, d, (strip, length, side) => {
      const bays = Math.max(3, Math.round(length / (ribbon ? 2.22 : 1.9)))
      const span = length / bays
      for (let level = 0; level < floors; level++) {
        const base = y + level * pitch
        const shade = Math.round(((level + 1) * 2) / floors) + (side ? 0 : 1)
        for (let i = 0; i < bays; i++) {
          // A staggered highlight across the tinted curtain wall.
          const glint = (i + Math.floor(level / 3)) % 4 === 1
          const tint = Math.min(5, shade + Number(glint) + Number(i === 0))
          strip(glass[tint], (i + 0.5) * span - length / 2, span - 0.085, base + 0.11, pitch - 0.22, 0.06)
        }
        if (ribbon) strip(shell, 0, length + 0.6, base, 0.81, 0.36)
        else strip(0x9cc6dc, 0, length, base, 0.095, 0.09)
      }
      if (!ribbon) {
        for (let i = 1; i < bays; i++) {
          const fin = i % 2 === 0
          strip(fin ? shell : metal, i * span - length / 2, fin ? 0.23 : 0.09, y, h, fin ? 0.31 : 0.12)
        }
      }
    })
    if (!ribbon) {
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          this.box(shell, x + sx * (w / 2 - 0.11), z + sz * (d / 2 - 0.11), 0.81, 0.81, y, h)
        }
    }
    this.box(shell, x, z, w + 0.82, d + 0.82, y + h - 0.48, 0.55)
    this.parapet(x, z, w + 0.78, d + 0.78, y + h + 0.07, 0.41)
    return y + h + 0.19
  }

  tower() {
    this.lobby(21.96, 17.96, 6.9, 4)
    this.entry(-3.3, 6.9, 0.45)
    this.planter(-8.4, 7.78, 3, 1.36, 0.45)
    this.planter(5.4, 7.78, 7.5, 1.36, 0.45)
    const top = this.stories(-3.38, -1.75, 13.2, 12.48, 4.08, 10, 3.12)
    const terrace = this.stories(6.3, 1, 7.36, 11.56, 4.08, 7, 3.12)
    this.box(shell, 9.98, -3.28, 0.83, 2.84, 4.08, 22.27)
    this.box(cobalt, 10.45, -3.26, 0.14, 0.61, 4.08, 21.78)
    this.planter(-3.84, 6.48, 10.52, 1.1, 4.08)
    this.planter(6.72, 5.83, 5.6, 1.07, terrace)
    this.chiller(6.85, -2.5, terrace)
    this.box(metal, -4.9, -3.11, 6.77, 5.65, top, 1.68)
    this.box(shell, -4.9, -3.11, 7.12, 5.94, top + 1.68, 0.24)
    this.box(steel, -4.9, -0.21, 5.52, 0.16, top + 0.64, 0.72)
    this.chiller(-4.74, 2.12, top, 3)
    this.chiller(0.91, -4.5, top, 1)
    this.chiller(0.91, -1.88, top, 1)
    this.cylinder(steel, -7, -5, 0.25, top + 1.92, 1.28)
    this.cylinder(amber, -7, -5, 0.32, top + 3.2, 0.13)
  }

  office() {
    this.lobby(19.95, 15.95, 5.94, 3.88)
    this.entry(0, 5.94, 0.45)
    const top = this.stories(0, -0.56, 18.2, 13.06, 3.96, 6, 2.8, true)
    this.box(shell, 8.74, -3.73, 1.62, 4.7, 0.45, top + 0.1)
    this.box(glass[1], 9.61, -3.73, 0.15, 2.13, 0.83, top - 0.66)
    this.box(metal, 4.1, -3.83, 6.95, 4.48, top, 1.72)
    this.box(shell, 4.1, -3.83, 7.28, 4.84, top + 1.72, 0.31)
    this.chiller(-3.71, -4.78, top, 3)
    this.box(0xcc9965, -0.3, 2.55, 14.6, 4.37, top, 0.1)
    this.planter(0, 5, 16.76, 1.33, top + 0.1)
    this.planter(-7.85, 0.68, 1.32, 6.32, top)
    this.planter(7.85, 1.79, 1.32, 4.62, top)
    for (const x of [-5.8, 0.9])
      for (const z of [0.7, 3.75]) {
        this.box(steel, x, z, 0.18, 0.18, top + 0.1, 1.71)
      }
    for (let i = 0; i < 8; i++) this.box(shell, -5.95 + i, 2.22, 0.53, 3.8, top + 1.81, 0.16)
  }

  lab() {
    this.lobby(21.96, 15.96, 6, 3.92)
    this.entry(3.34, 6, 0.45, amber)
    const top = this.stories(-5.05, -0.77, 10.26, 12.64, 4, 3, 2.8, true)
    this.chiller(-5.8, -4.39, top, 3)
    for (let i = 0; i < 4; i++) {
      this.box(metal, -5.14, -1.41 + i * 1.52, 6.96, 1.1, top, 0.17)
      this.box(glass[3], -5.14, -1.41 + i * 1.52, 6.68, 0.9, top + 0.17, 0.12)
    }
    this.stories(4.3, 0.24, 11.72, 12.66, 4.12, 2, 3)
    for (const y of [3.93, 9.69]) this.box(amber, 4.27, 0.24, 12.91, 13.91, y, 0.67)
    for (const x of [-1.85, 10.39])
      for (const z of [-6.37, 6.85]) {
        this.box(amber, x, z, 0.67, 0.69, 4.6, 5.09)
      }
    this.box(concrete, 5.14, 0.24, 9.63, 12.18, 10.36, 0.08)
    this.chiller(6.64, -3.78, 10.44)
    this.planter(5.52, 5.14, 7.55, 1.34, 10.44)
    this.planter(-6.14, 6.94, 6.74, 1.24, 0.45)
  }

  private loadingDoor(x: number, z: number, color: number) {
    this.box(graphite, x, z + 0.08, 4.24, 0.32, 0.26, 4.35)
    this.box(metal, x, z + 0.28, 3.68, 0.13, 0.26, 4.05)
    for (let i = 1; i < 9; i++) this.box(concrete, x, z + 0.37, 3.68, 0.08, 0.26 + i * 0.44, 0.061)
    for (const sign of [-1, 1]) {
      this.box(glass[0], x + sign * 0.81, z + 0.4, 1.22, 0.1, 2.56, 0.36)
      this.cylinder(safety, x + sign * 2.1, z + 0.78, 0.27, 0.26, 1.07)
      this.cylinder(graphite, x + sign * 2.1, z + 0.78, 0.29, 0.88, 0.22)
    }
    this.box(color, x, z + 0.69, 4.77, 1.46, 4.56, 0.25)
  }

  factory() {
    this.box(concrete, 0, 0, 25.96, 17.96, 0, 0.26)
    this.box(shell, 0, -0.64, 24.52, 15.32, 0.26, 8.04)
    this.walls(0, -0.64, 24.52, 15.32, (strip, length) => {
      strip(cobalt, 0, length + 0.12, 0.26, 0.68)
      strip(cobalt, 0, length + 0.12, 5.34, 0.36)
      strip(glass[1], 0, length + 0.14, 5.73, 1.74)
      const bays = Math.round(length / 2.52)
      for (let i = 0; i <= bays; i++) {
        const c = length * (i / bays - 0.5)
        strip(i % 2 ? concrete : shell, c, 0.23, 5.7, 1.83, 0.2)
        if (i % 2 === 0) strip(concrete, c, 0.34, 0.26, 5.1, 0.17)
      }
      strip(cobalt, 0, length + 0.4, 7.98, 0.41, 0.23)
    })
    for (const x of [-9.75, -4.89, 0, 4.89, 9.75]) this.loadingDoor(x, 7.02, safety)
    // North-light sawtooth roof, with glazed vertical risers and standing seams.
    const rise = 2.02
    const run = 5.11
    const pitch = -Math.atan2(rise, run)
    const diagonal = Math.hypot(rise, run)
    const gable = new THREE.Shape()
    gable.moveTo(0, 0)
    gable.lineTo(run, 0)
    gable.lineTo(0, rise)
    gable.closePath()
    const wedge = new THREE.ExtrudeGeometry(gable, { bevelEnabled: false, depth: 24.48 })
    for (let i = 0; i < 3; i++) {
      const z = 7.02 - i * run
      const roof = this.part(wedge, concrete, -12.24, z, 1, 1, 7.8, 1)
      roof.rotation.y = Math.PI / 2
      this.box(glass[2], 0, z + 0.05, 24.39, 0.13, 8.43, 1.62)
      this.box(0xfffbef, 0, z - run / 2, 25.4, diagonal + 0.28, 9.3, 0.26).rotation.x = pitch
      for (let j = -5; j <= 5; j++) {
        this.box(shell, j * 2.42, z + 0.14, 0.14, 0.13, 8.42, 1.77)
        this.box(concrete, j * 2.42, z - run / 2, 0.09, diagonal, 9.54, 0.08).rotation.x = pitch
      }
    }
    for (const x of [-9.4, -7.25, -5.1]) {
      this.cylinder(metal, x, -5.28, 1.19, 9.13, 2.37)
      this.cylinder(steel, x, -5.28, 1.28, 11.5, 0.18)
      this.cylinder(shell, x, -5.28, 1.55, 11.68, 0.22)
    }
  }

  warehouse() {
    this.box(concrete, 0, 0, 19.96, 15.96, 0, 0.26)
    this.box(concrete, 0, -0.62, 18.48, 13.88, 0.26, 6.39)
    this.walls(0, -0.62, 18.48, 13.88, (strip, length) => {
      strip(steel, 0, length + 0.16, 0.26, 0.72)
      strip(glass[1], 0, length + 0.14, 5.02, 1.02)
      strip(amber, 0, length + 0.18, 6.1, 0.26)
      const count = Math.round(length / 1.5)
      for (let i = 0; i <= count; i++) {
        strip(shell, (i / count - 0.5) * length, 0.14, 0.26, 5.83, 0.19)
      }
    })
    for (const x of [-6.08, 0, 6.08]) this.loadingDoor(x, 6.32, amber)
    const gable = new THREE.Shape()
    gable.moveTo(-9.39, 0)
    gable.lineTo(9.39, 0)
    gable.lineTo(0, 2.01)
    gable.closePath()
    const roof = new THREE.ExtrudeGeometry(gable, { depth: 14.05, bevelEnabled: false })
    this.part(roof, shell, 0, -7.66, 1, 1, 6.12, 1)
    this.box(steel, 0, -0.62, 0.44, 14.64, 8.66, 0.32)
    for (const sign of [-1, 1]) {
      const slope = -sign * Math.atan2(2, 9.41)
      this.box(0x477ba9, sign * 4.79, -0.62, 9.89, 14.55, 7.52, 0.3).rotation.z = slope
      for (let i = 0; i < 14; i++) {
        const skylight = i % 5 === 2
        this.box(
          skylight ? 0x98cce6 : 0x6391b8,
          sign * 4.79,
          -7.12 + i,
          skylight ? 6.33 : 9.79,
          skylight ? 0.95 : 0.08,
          7.79,
          0.11,
        ).rotation.z = slope
      }
    }
  }

  station() {
    this.box(concrete, 0, 0, 11.98, 9.98, 0, 0.29)
    this.box(steel, -2.19, -0.1, 6.68, 8.49, 0.29, 0.48)
    this.box(shell, -2.19, -0.1, 6.68, 8.49, 0.77, 4.31)
    this.box(amber, -2.19, -0.1, 6.91, 8.75, 4.78, 0.32)
    this.box(steel, -2.19, -0.1, 7.19, 9.12, 5.1, 0.44)
    this.parapet(-2.19, -0.1, 7.19, 9.12, 5.54, 0.38, metal)
    this.walls(-2.19, -0.1, 6.68, 8.49, (strip, length, side) => {
      const n = side ? 3 : 2
      for (let i = 0; i < n; i++) {
        const c = length * ((i + 0.5) / n - 0.5)
        strip(steel, c, 2.36, 0.84, 3.51)
        strip(metal, c, 2.17, 0.95, 3.29, 0.18)
        for (let k = 0; k < 5; k++) strip(graphite, c, 1.71, 2.76 + 0.21 * k, 0.12, 0.25)
        strip(safety, c, 0.53, 1.94, 0.43, 0.24)
      }
    })
    for (const z of [-2.17, 2.17]) {
      this.box(steel, 3.72, z, 3.48, 3.69, 0.29, 0.45)
      this.box(metal, 3.72, z, 2.75, 2.88, 0.74, 2.41)
      for (let i = -4; i <= 4; i++) this.box(steel, 3.72, z + i * 0.33, 3.36, 0.15, 0.96, 1.88)
      this.box(concrete, 3.72, z, 3.41, 3.31, 3.15, 0.24)
      for (let i = -1; i <= 1; i++) {
        const x = 3.72 + i * 1.11
        this.cylinder(graphite, x, z, 0.36, 3.39, 1.24)
        for (let j = 0; j < 4; j++) this.cylinder(steel, x, z, 0.65, 3.48 + j * 0.24, 0.12)
        this.cylinder(amber, x, z, 0.26, 4.63, 0.23)
      }
    }
  }
}

export function building(kind: string): THREE.Group {
  const a = new Architecture()
  switch (kind) {
    case 'tower':
      a.tower()
      break
    case 'office':
      a.office()
      break
    case 'lab':
      a.lab()
      break
    case 'factory':
      a.factory()
      break
    case 'warehouse':
      a.warehouse()
      break
    case 'station':
      a.station()
      break
  }
  a.model.name = kind
  return a.model
}
