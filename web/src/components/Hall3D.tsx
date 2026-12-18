import { useEffect, useRef, type ComponentProps } from 'react'
import { RotateCcw } from 'lucide-react'
import { Matrix4, Vector3 } from 'three'
import { seatedAt } from '../seating'
import type { HallMap } from './HallMap'

type Props = ComponentProps<typeof HallMap>
type Pose = { yaw: number; tilt: number }
const initial = () => ({ yaw: window.innerWidth < 720 ? -Math.PI / 2 : -0.21, tilt: 0.91 })
const zones = [
  { label: 'Stage', x: 0, z: -266, w: 250, d: 60, height: 17 },
  { label: 'Entrance', x: -455, z: 0, w: 62, d: 180, height: 2 },
  { label: 'Food', x: 455, z: 0, w: 62, d: 180, height: 13 },
]
const seat = { adult: '#8371bf', elder: '#d0baff', infant: '#fba0be', child: '#5edbc5', free: '#16161e' }

function createRoom(canvas: HTMLCanvasElement, props: Props) {
  const ctx = canvas.getContext('2d')!
  const buttons = canvas.parentElement!.querySelectorAll<HTMLButtonElement>('.hall-table')
  const tables = props.tables.map((t, i) => ({
    table: t, button: buttons[i], seated: seatedAt(props.guests, props.assignment, t.id),
    x: (t.col - 3) * 160, z: (t.row - 2) * 155,
  }))
  const linen = ctx.createLinearGradient(-37, 0, 37, 0)
  linen.addColorStop(0, '#59467e')
  linen.addColorStop(0.26, '#393053')
  linen.addColorStop(0.8, '#261f36')
  linen.addColorStop(1, '#443459')
  const cloth = ctx.createRadialGradient(-12, -24, 2, 0, 0, 42)
  cloth.addColorStop(0, '#675492')
  cloth.addColorStop(1, '#413465')
  const floor = ctx.createLinearGradient(0, -280, 0, 280)
  floor.addColorStop(0, '#282638')
  floor.addColorStop(1, '#13131d')
  const position = new Vector3()
  const matrix = new Matrix4()

  // Orthographic projection keeps the tables at a uniform scale. The scene
  // is drawn back to front, with only 15 real buttons to move in the DOM.
  return function draw({ yaw, tilt }: Pose) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    const dpr = Math.min(2, window.devicePixelRatio, Math.sqrt(4600000 / (w * h)))
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    matrix.makeRotationX(tilt).multiply(new Matrix4().makeRotationY(yaw))
    const project = (x: number, z: number, height = 0) => {
      const p = position.set(x, height, z).applyMatrix4(matrix)
      return { x: p.x, y: -p.y, depth: p.z }
    }
    const squash = Math.sin(tilt), lift = Math.cos(tilt)
    const cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw))
    const scale = Math.min(w / (cos * 1000 + sin * 570 + 38), h / ((sin * 1000 + cos * 570) * squash + 62))
    const mid = project(0, -28, 10)
    const left = w / 2 - mid.x * scale, top = h / 2 - mid.y * scale
    ctx.translate(left, top)
    ctx.scale(scale, scale)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    function plane(x: number, z: number, width: number, depth: number, height: number, fill: string | CanvasGradient, stroke: string) {
      ctx.beginPath()
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = project(x + a * width / 2, z + b * depth / 2, height)
        ctx.lineTo(p.x, p.y)
      }
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
      ctx.strokeStyle = stroke
      ctx.stroke()
    }
    function disk(y: number, radius: number, fill: string | CanvasGradient, stroke?: string) {
      ctx.beginPath()
      ctx.ellipse(0, y, radius, radius * squash, 0, 0, Math.PI * 2)
      ctx.fillStyle = fill
      ctx.fill()
      if (stroke) { ctx.strokeStyle = stroke; ctx.stroke() }
    }
    function cylinder(r: number, height: number, fill: string | CanvasGradient) {
      disk(0, r, fill)
      ctx.fillRect(-r, -height * lift, r * 2, height * lift)
    }
    plane(0, -28, 1000, 570, -9, '#11111b', '#373145')
    plane(0, -28, 1000, 570, 0, floor, '#625677')
    ctx.beginPath()
    for (let i = -450; i <= 450; i += 50) {
      const a = project(i, -313), b = project(i, 257)
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y)
      if (Math.abs(i) < 280) {
        const c = project(-500, i - 28), d = project(500, i - 28)
        ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y)
      }
    }
    ctx.strokeStyle = '#8476a81a'
    ctx.stroke()
    for (const zone of zones) {
      const { label, x, z, w, d, height } = zone
      plane(x, z, w, d, 0, '#0c0b15', '#6f5c99')
      plane(x, z, w, d, height, '#393051', '#b39adf')
      const p = project(x, z, height)
      ctx.fillStyle = '#fff'
      ctx.font = '600 17px "DM Sans Variable", sans-serif'
      ctx.fillText(label, p.x, p.y)
    }
    const ordered = tables.map(item => ({ ...item, center: project(item.x, item.z) }))
      .sort((a, b) => a.center.depth - b.center.depth)
    for (const { table, button, seated, x, z, center } of ordered) {
      const chosen = table.id === props.selected
      button.style.transform = `translate(${left + center.x * scale}px,${top + center.y * scale}px) translate(-50%,-50%) scale(${scale},${scale * squash})`
      ctx.save()
      ctx.translate(center.x, center.y)
      ctx.lineWidth = 3
      disk(0, 69, '#08081155', props.highlighted.has(table.id) ? '#61dec7' : chosen ? '#ceb7ff' : undefined)
      ctx.lineWidth = 1.5
      function tableTop() {
        cylinder(37, 25, linen)
        disk(-25 * lift, 37, chosen ? '#8164bc' : cloth, '#a58dd3')
        ctx.font = '600 26px "DM Sans Variable", sans-serif'
        ctx.fillStyle = '#fff'
        ctx.fillText(String(table.id), 0, -25 * lift)
      }
      const seats = Array.from({ length: table.capacity }, (_, i) => {
        const a = i * Math.PI * 2 / table.capacity
        const pos = project(x + 56 * Math.sin(a), z - 56 * Math.cos(a))
        return { x: pos.x - center.x, y: pos.y - center.y, kind: seated.at(i)?.age_group ?? 'free' } as const
      }).sort((a, b) => a.y - b.y)
      let behind = true
      for (const s of seats) {
        if (s.y >= 0 && behind) { tableTop(); behind = false }
        ctx.save()
        ctx.translate(s.x, s.y)
        disk(0, 12, '#0b0914')
        if (s.kind === 'free') {
          ctx.setLineDash([3, 2])
          disk(-12 * lift, 10, seat.free, '#635f7b')
        } else {
          cylinder(10, 12, '#484057')
          disk(-12 * lift, 11, seat[s.kind])
          if (s.kind === 'infant' || s.kind === 'child') disk(-12 * lift, 4.5, '#16161e')
        }
        ctx.restore()
      }
      ctx.restore()
    }
  }
}

export function Hall3D(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pose = useRef(initial())
  const drag = useRef<{ x: number; y: number; pose: Pose; moved: boolean } | null>(null)
  const refresh = useRef<() => void>(() => {})
  useEffect(() => {
    const el = canvas.current!
    const draw = createRoom(el, props)
    let frame = 0
    refresh.current = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(pose.current) })
    }
    const observer = new ResizeObserver(refresh.current)
    observer.observe(el)
    refresh.current()
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [props])

  return (
    <div className="model">
      <div className="hall-map" role="group" aria-label="3D seating map"
        onPointerDown={e => {
          drag.current = { x: e.clientX, y: e.clientY, pose: pose.current, moved: false }
          const target = e.target as Element
          target.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e => {
          const d = drag.current
          if (!e.buttons || !d) return
          const dx = e.clientX - d.x, dy = e.clientY - d.y
          if (!d.moved && Math.hypot(dx, dy) < 5) return
          d.moved = true
          pose.current = { yaw: d.pose.yaw + dx * 0.006, tilt: Math.min(1.43, Math.max(0.55, d.pose.tilt + dy * 0.006)) }
          refresh.current()
        }}
        onKeyDown={e => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            pose.current.yaw += e.key === 'ArrowLeft' ? -0.12 : 0.12
            refresh.current()
          }
        }}>
        <canvas ref={canvas} aria-hidden="true" />
        {props.tables.map(t => {
          const count = seatedAt(props.guests, props.assignment, t.id).length
          return <button key={t.id} className="hall-table" aria-pressed={props.selected === t.id}
            aria-label={`Table ${t.id}, ${count} guests, ${t.capacity - count} free seats`}
            onClick={e => { if (!e.detail || !drag.current?.moved) props.onSelect(t.id) }} />
        })}
      </div>
      <div className="orbit-hint">Drag to rotate and tilt <button onClick={() => {
        pose.current = initial()
        refresh.current()
      }}><RotateCcw />Reset view</button></div>
    </div>
  )
}
