import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { size, type Item, catalog, footprint, isTile } from './park'

function shadowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(20,58,80,.48)')
  grad.addColorStop(0.55, 'rgba(25,58,72,.25)')
  grad.addColorStop(1, 'rgba(25,45,65,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}

const ao = new T.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
const plane = new T.PlaneGeometry().rotateX(-Math.PI / 2)
export function contact(it: Item) {
  if (isTile(it.kind) || it.y > 0) return
  const { w, d } = footprint(it)
  const large = catalog[it.kind][1] === '建筑' || ['parking', 'station', 'pond'].includes(it.kind)
  const mesh = new T.Mesh(plane, ao)
  mesh.position.set(it.x, 0.155, it.z)
  mesh.scale.set(w * (large ? 1.58 : 1.48), 1, d * (large ? 1.65 : 1.48))
  if (it.kind === 'wind') mesh.scale.set(6, 1, 6)
  return mesh
}

export function makeTerrain(scene: T.Scene) {
  function layer(color: number, w: number, h: number, d: number, y: number, r: number) {
    const obj = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), new T.MeshLambertMaterial({ color }))
    obj.position.y = y
    obj.receiveShadow = true
    scene.add(obj)
  }
  layer(0x889ca9, size.x - 0.4, 1.8, size.z - 0.4, -1.43, 0.5)
  layer(0xe1e8e9, size.x, 0.92, size.z, -0.85, 0.25)
  layer(0xa1d677, size.x, 0.46, size.z, -0.23, 0.17)

  const ground = new T.Mesh(
    plane,
    new T.ShaderMaterial({
      uniforms: { grid: { value: 1 } },
      vertexShader: `
      varying vec2 p;
      void main() {
        vec4 pos=modelMatrix*vec4(position,1.);
        p=pos.xz;
        gl_Position=projectionMatrix*viewMatrix*pos;
      }
    `,
      fragmentShader: `
      varying vec2 p;
      uniform float grid;
      void main(){
        vec2 q=p/8.;
        vec2 line=abs(fract(q-.5)-.5)/max(fwidth(q),vec2(.0001));
        float a=1.-smoothstep(0.,1.,min(line.x,line.y));
        float b=1.-smoothstep(.4,1.5,length(line));
        float shade=1.-smoothstep(32.,188.,length(p));
        vec3 col=mix(vec3(.765,.845,.940),vec3(.86,.922,.99),shade);
        col-=vec3(.15,.125,.09)*(.6*a+.48*b)*grid*shade;
        vec2 border=max(abs(p-vec2(1.7,-1.5))-vec2(64.,48.),0.);
        float dist=length(border);
        col*=1.-(.22*exp(-dist*.13)+.25*exp(-dist*.42));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
    }),
  )
  ground.scale.set(2200, 1, 2200)
  ground.position.y = -2.36
  scene.add(ground)

  // Crop a square lattice instead of stretching its cells on the rectangular plot.
  const pts = []
  for (let x = -size.x / 2; x <= size.x / 2; x += 2) pts.push(x, 0, -size.z / 2, x, 0, size.z / 2)
  for (let z = -size.z / 2; z <= size.z / 2; z += 2) pts.push(-size.x / 2, 0, z, size.x / 2, 0, z)
  const lines = new T.BufferGeometry()
  lines.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  const lattice = new T.LineSegments(
    lines,
    new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48, depthWrite: false }),
  )
  lattice.position.y = 0.16
  scene.add(lattice)
  return (visible: boolean, building: boolean) => {
    ground.material.uniforms.grid.value = visible ? 1 : 0
    lattice.visible = visible && building
  }
}
