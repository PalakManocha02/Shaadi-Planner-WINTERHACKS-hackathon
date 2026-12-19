import { Matrix4, PerspectiveCamera, Quaternion, Vector3, Vector4 } from 'three'
import { initials, monogram } from '../people'
import type { Network, Point } from './layout'

export interface Display {
  labels: boolean
  photos: boolean
  connections: boolean
  flat: boolean
}

type Projected = { x: number; y: number; scale: number; r: number }
const lens = 1300
const up = new Vector3(0, 1, 0)
const right = new Vector3(1, 0, 0)
const sprites = new Map<string, HTMLCanvasElement>()

// Paint the glass bead and its halo once per group color, at high resolution.
function bead(color: string) {
  if (sprites.has(color)) return sprites.get(color)!
  const image = document.createElement('canvas')
  image.width = image.height = 144
  const ctx = image.getContext('2d')!
  const light = ctx.createRadialGradient(72, 72, 0, 72, 72, 72)
  for (const [stop, alpha] of [[0, 'cf'], [0.22, '77'], [0.38, '37'], [0.65, '0b'], [1, '00']] as const) {
    light.addColorStop(stop, color + alpha)
  }
  ctx.fillStyle = light
  ctx.fillRect(0, 0, 144, 144)
  const surface = ctx.createRadialGradient(68, 66, 1, 72, 72, 17)
  surface.addColorStop(0, '#ffffff')
  surface.addColorStop(0.36, color)
  surface.addColorStop(0.88, color)
  surface.addColorStop(1, color + 'cc')
  ctx.fillStyle = surface
  ctx.beginPath()
  ctx.arc(72, 72, 16, 0, Math.PI * 2)
  ctx.fill()
  sprites.set(color, image)
  return image
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, width = 1) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * Math.PI)
  ctx.stroke()
}

// Three.js handles the 3D camera, rotation and perspective. For 400 guests,
// a single canvas can composite photos, lines and sharp labels without a GPU
// context, a full-screen bloom pass or a React render per camera movement.
export class GuestScene {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private camera = new PerspectiveCamera(2 * Math.atan(300 / lens) * 180 / Math.PI, 1, 1, 3000)
  private rotation = new Quaternion()
  private atlases = [new Image(), new Image()]
  private couple = new Image()
  dark = false
  private frame = 0
  private width = 0
  private height = 0
  private projected: Projected[] = []
  private offset = { x: 0, y: 0 }
  private hover = -1
  private current = -1
  private observer: ResizeObserver
  zoom = 1
  network: Network
  title: string
  display: Display
  trail: number[] = []
  sample: boolean

  constructor(canvas: HTMLCanvasElement, network: Network, title: string, sample: boolean, display: Display) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.network = network
    this.display = display
    this.title = title
    this.sample = sample
    this.camera.position.z = lens
    this.camera.updateMatrixWorld()
    if (sample) {
      this.couple.onload = this.invalidate
      this.couple.src = '/couple.webp'
      this.atlases.forEach((image, i) => {
        image.onload = this.invalidate
        image.src = i ? '/family.webp' : '/people.webp'
      })
    }
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(canvas)
    document.fonts.addEventListener('loadingdone', this.invalidate)
    this.resize()
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.couple.onload = null
    for (const image of this.atlases) image.onload = null
    document.fonts.removeEventListener('loadingdone', this.invalidate)
    this.observer.disconnect()
  }

  private resize = () => {
    this.width = this.canvas.clientWidth
    this.height = this.canvas.clientHeight
    const dpr = Math.min(window.devicePixelRatio, 2, Math.sqrt(4600000 / (this.width * this.height)))
    this.canvas.width = Math.round(this.width * dpr)
    this.canvas.height = Math.round(this.height * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.invalidate()
  }

  invalidate = () => {
    if (!this.frame) this.frame = requestAnimationFrame(this.paint)
  }

  reset() {
    this.offset = { x: 0, y: 0 }
    this.rotation.identity()
    this.zoom = 1
    this.invalidate()
  }

  move(dx: number, dy: number, pan: boolean) {
    if (pan || this.display.flat) {
      this.offset.x += dx
      this.offset.y += dy
    } else {
      this.rotation.premultiply(new Quaternion().setFromAxisAngle(up, dx * 0.005))
      this.rotation.premultiply(new Quaternion().setFromAxisAngle(right, -dy * 0.005))
      this.rotation.normalize()
    }
    this.invalidate()
  }

  scale(value: number, x = this.width / 2, y = this.height / 2) {
    const next = Math.max(0.35, Math.min(value, 4))
    const factor = next / this.zoom
    this.offset.x += (x - this.width / 2 - this.offset.x) * (1 - factor)
    this.offset.y += (y - this.height / 2 - this.offset.y) * (1 - factor)
    this.zoom = next
    this.invalidate()
    return Math.round(next * 100)
  }

  pick(x: number, y: number, padding = 5) {
    let hit = -1, nearest = Infinity
    for (const [i, p] of this.projected.entries()) {
      const d = Math.hypot(x - p.x, y - p.y)
      if (this.trail.includes(i) && d < Math.max(p.r, 13) + padding) return i
      if (d < p.r + padding && d < nearest) {
        hit = i
        nearest = d
      }
    }
    return hit
  }

  focus(index: number) {
    if (this.hover === index) return
    this.hover = index
    this.canvas.style.cursor = index < 0 ? 'grab' : 'pointer'
    this.invalidate()
  }

  select(id?: string) {
    this.current = this.network.points.findIndex(p => p.guest.id === id)
    this.invalidate()
  }

  private face(index: number | undefined, p: Projected, color: string, name = '') {
    const ctx = this.ctx
    const { x, y, r } = p
    const center = index === 0
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, r + 2, 0, Math.PI * 2)
    ctx.shadowColor = color + (center ? 'cc' : '90')
    ctx.shadowBlur = center ? 30 : 13
    ctx.fillStyle = this.dark ? '#392d38' : '#fff9f5'
    ctx.fill()
    ctx.shadowBlur = 0
    ring(ctx, x, y, r + 2, color, center ? 2.3 : 1.6)
    if (center) {
      ring(ctx, x, y, r + 8, '#eac4808c')
      ring(ctx, x, y, r + 15, '#efc9742e')
    }
    ctx.beginPath()
    ctx.arc(x, y, r - 0.6, 0, Math.PI * 2)
    ctx.clip()
    const atlas = this.atlases[index && index >= 16 ? 1 : 0]
    const size = atlas.naturalWidth / 4
    if (center && this.couple.naturalWidth && this.display.photos) {
      ctx.fillStyle = '#ffe4d7'
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
      ctx.drawImage(this.couple, x - 1.24 * r, y - .9 * r, 2.48 * r, 1.86 * r)
    } else if (!center && index !== undefined && size && this.display.photos) {
      ctx.drawImage(atlas, (index % 4) * size + 2, Math.floor(index % 16 / 4) * size + 2,
        size - 4, size - 4, x - r, y - r, r * 2, r * 2)
    } else {
      ctx.fillStyle = center ? '#673949' : color + '34'
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
      const font = center ? r * 0.69 : r * 0.7
      this.caption(center ? monogram(this.title) : initials(name), x, y + font * 0.31, font, color)
    }
    ctx.restore()
  }

  private caption(text: string, x: number, y: number, size: number, color = '#f8f6ff') {
    const ctx = this.ctx
    ctx.font = `${size > 14 ? 650 : 530} ${size}px "DM Sans Variable", sans-serif`
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = this.dark ? '#211b24ea' : '#fff9f4ee'
    ctx.lineWidth = 4
    ctx.strokeText(text, x, y)
    ctx.fillStyle = this.dark ? color : '#492f42'
    ctx.fillText(text, x, y)
  }

  private paint = () => {
    this.frame = 0
    const { ctx, width, height, network: { points, edges }, display } = this
    if (!width || !height) return
    ctx.clearRect(0, 0, width, height)
    const tall = width / height < 0.92
    const sx = (width - 34) / (tall ? 600 : 1000)
    const sy = Math.max(0.2, (height - (tall ? 155 : 98)) / (tall ? 1000 : 600))
    const fit = Math.max(0.25, Math.min(sx, sy))
    const base = Math.min(1.32, Math.max(0.64, fit)) * this.zoom ** 0.52
    const center: Projected = {
      x: width / 2 + this.offset.x, y: height / 2 + this.offset.y + (tall ? -5 : 7),
      r: 44 * base, scale: 1,
    }

    const transform = new Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
    if (!display.flat) transform.multiply(new Matrix4().makeRotationFromQuaternion(this.rotation))
    const v = new Vector4()
    const isFace = (p: Point) => display.photos && (p.monogram || (p.photo !== undefined && this.atlases[p.photo >= 16 ? 1 : 0].naturalWidth))
    this.projected = points.map(p => {
      const z = display.flat ? 0 : p.z
      const spread = 1 - z / lens
      v.set((tall ? p.y : p.x) * spread, (tall ? -p.x : p.y) * spread, z, 1)
      v.applyMatrix4(transform)
      const scale = lens / v.w
      v.divideScalar(v.w)
      const radius = (p.photo || p.monogram) && !isFace(p) ? 9 : p.radius
      return {
        x: center.x + v.x * 300 * Math.min(sx, fit * 1.18) * this.zoom,
        y: center.y + v.y * 300 * Math.min(sy, fit * 1.2) * this.zoom,
        r: Math.max(2.2, radius * base * scale), scale,
      }
    })
    const coords = this.projected
    const focused = this.hover >= 0 ? this.hover : this.current
    const adjacent = new Set<number>([focused])
    const tracing = this.trail.length > 1
    if (tracing) ctx.globalAlpha = .23
    // Batch equal strokes while preserving the brighter explicit links.
    const paths = new Map<string, { path: Path2D; width: number }>()
    for (const { a, b, kind } of edges) {
      const active = focused >= 0 && (a === focused || b === focused)
      if (active) { adjacent.add(a); adjacent.add(b) }
      if (!display.connections && !active) continue
      const p = coords[a], q = b < 0 ? center : coords[b]
      const color = kind === 'link' ? (this.dark ? '#fff2d2' : '#a26419') : points[a].color
      const alpha = kind === 'circle' ? '47' : kind === 'tag' ? '2c' :
        kind === 'link' ? 'ec' : kind === 'couple' ? '61' : '50'
      const stroke = color + (active ? 'ed' : focused >= 0 ? '18' : alpha)
      let batch = paths.get(stroke)
      if (!batch) {
        batch = { path: new Path2D(), width: active || kind === 'link' ? 1.65 : .92 }
        paths.set(stroke, batch)
      }
      batch.path.moveTo(p.x, p.y)
      batch.path.lineTo(q.x, q.y)
    }
    for (const [stroke, { path, width }] of paths) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke(path)
    }
    ctx.globalAlpha = 1
    if (tracing) {
      ctx.shadowColor = '#ffb44b'
      ctx.shadowBlur = 9
      for (let i = 1; i < this.trail.length; i++) {
        const a = coords[this.trail[i - 1]], b = coords[this.trail[i]]
        if (!a || !b) continue
        // Curve around intermediate faces so a crossing never looks like a hop.
        const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1
        let bend = 0
        for (const index of this.trail) {
          const p = coords[index]
          if (!p || p === a || p === b) continue
          const along = ((p.x - a.x) * dx + (p.y - a.y) * dy) / length
          const across = ((p.x - a.x) * dy - (p.y - a.y) * dx) / length
          if (along > 0 && along < length && Math.abs(across) < Math.max(p.r, 13) + 6) {
            bend = (across > 0 ? -1 : 1) * Math.min(72, length * .5)
            break
          }
        }
        ctx.strokeStyle = this.dark ? '#ffdf9c' : '#b8681a'
        ctx.lineWidth = 2.3
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.quadraticCurveTo((a.x + b.x) / 2 + dy * bend / length, (a.y + b.y) / 2 - dx * bend / length, b.x, b.y)
        ctx.stroke()
      }
      ctx.shadowBlur = 0
    }

    const faces: number[] = []
    for (const [i, p] of coords.entries()) {
      const node = points[i]
      if (isFace(node)) { faces.push(i); continue }
      ctx.globalAlpha = tracing ? 0.22 : focused >= 0 && !adjacent.has(i) ? 0.27 : Math.min(1, p.scale)
      const r = p.r * (i === focused ? 1.45 : 1)
      ctx.drawImage(bead(node.color), p.x - r * 4.5, p.y - r * 4.5, 9 * r, 9 * r)
      if (i === focused) ring(ctx, p.x, p.y, r + 4, node.color, 1.5)
    }
    const occupied = [[center.x, center.y, center.r + 80, center.r + 55]]
    for (const i of faces) {
      const p = coords[i]
      ctx.globalAlpha = tracing ? 0.28 : focused >= 0 && !adjacent.has(i) ? 0.42 : 1
      this.face(points[i].photo, p, points[i].color, points[i].guest.name)
      if (i === focused) ring(ctx, p.x, p.y, p.r + 6, '#fff', 1.5)
      occupied.push([p.x, p.y, p.r + 3, p.r + 3])
    }
    ctx.globalAlpha = tracing ? .35 : 1
    this.face(0, center, '#f58892')
    if (this.sample && display.photos) {
      const y = center.y + center.r + 1
      const r = Math.max(8, Math.min(12, base * 10.5))
      ctx.fillStyle = '#efc974'
      ctx.beginPath()
      ctx.arc(center.x, y, r, 0, Math.PI * 2)
      ctx.fill()
      ring(ctx, center.x, y, r, '#542f37', 1.6)
      ctx.fillStyle = '#542f37'
      ctx.font = `${r * 1.23}px sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText('♥', center.x, y + r * 0.42)
    }
    const label = this.title.length > 26 ? this.title.slice(0, 25) + '…' : this.title
    this.caption(label, center.x, center.y + center.r + 34, tall ? 14 : 16)
    if (this.sample) this.caption('Fictional wedding', center.x, center.y + center.r + 52, 12, '#efca8b')
    ctx.globalAlpha = 1
    if (tracing) this.trail.forEach((i, step) => {
      const p = coords[i]
      if (!p) return
      const radius = Math.max(p.r, 13)
      const node = points[i]
      this.face(node.photo, { ...p, r: radius }, '#ffcf83', node.guest.name)
      const x = p.x + radius * .8, y = p.y - radius * .8
      ctx.fillStyle = '#ffcf83'
      ctx.beginPath()
      ctx.arc(x, y, 9, 0, 2 * Math.PI)
      ctx.fill()
      ctx.fillStyle = '#24142a'
      ctx.font = 'bold 11px "DM Sans Variable", sans-serif'
      ctx.fillText(String(step + 1), x, y + 4)
    })
    const labelSize = tall ? 11 : 12
    const indices = [...faces, ...coords.map((_, i) => i).filter(i => !faces.includes(i))]
    for (const i of indices) {
      if (tracing || i === focused || (focused >= 0 && !adjacent.has(i))) continue
      const p = coords[i]
      if (!display.labels || (!isFace(points[i]) && this.zoom < 1.45 && points.length > 16 && display.photos)) continue
      const name = points[i].guest.name
      const y = p.y + p.r + 18
      const w = name.length * labelSize * 0.27 + 5
      if (y > height - 5 || y < 12 || p.x - w < 0 || p.x + w > width) continue
      if (y > height - 76 && Math.abs(p.x - width / 2) < 98 + w) continue
      if (occupied.some(([cx, cy, rw, rh]) => Math.abs(p.x - cx) < w + rw && Math.abs(y - 4 - cy) < 7 + rh)) continue
      occupied.push([p.x, y - 4, w, 8])
      this.caption(name, p.x, y, labelSize, '#e7e4f1')
    }
    if (focused >= 0 && coords[focused]) {
      const p = coords[focused], node = points[focused]
      const x = Math.max(70, Math.min(width - 70, p.x))
      this.caption(node.guest.name, x, p.y - p.r - 13, 14, node.color)
    }
    if (!display.flat && width > 590 && height > 400) this.axes()
  }

  private axes() {
    const ctx = this.ctx
    const x = this.width - 57, y = this.height - 54
    const axes = [new Vector3(1, 0, 0), new Vector3(0, -1, 0), new Vector3(0, 0, -1)]
    axes.forEach((v, i) => {
      v.applyAxisAngle(up, 0.62).applyAxisAngle(right, 0.43).applyQuaternion(this.rotation)
      const color = ['#fb89aa', '#70dfbc', '#82a7ff'][i]
      const tx = x + v.x * 29, ty = y + v.y * 29
      ctx.strokeStyle = color + '9a'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(tx, ty)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(tx, ty, 3, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
      this.caption('XYZ'[i], tx + v.x * 12, ty + v.y * 12 + 3, 10, color)
    })
    ring(ctx, x, y, 3, '#edeafa', 2)
  }
}
