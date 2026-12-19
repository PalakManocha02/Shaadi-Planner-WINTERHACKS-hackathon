import { useEffect, useRef } from 'react'
import { RotateCcw } from 'lucide-react'
import { Matrix4, Vector3 } from 'three'
import { seatedAt, square } from '../seating'
import { seatColor } from './board'
import type { MapProps as Props } from './HallMap'

type Pose = { yaw: number; tilt: number }
const initial = () => ({ yaw: window.innerWidth < 720 ? -Math.PI / 2 : -0.21, tilt: 0.91 })
function createRoom(canvas: HTMLCanvasElement, props: Props) {
  const ctx = canvas.getContext('2d')!
  const buttons = canvas.parentElement!.querySelectorAll<HTMLButtonElement>('.hall-table')
  const { row: rows, col: cols } = props.tables[props.tables.length - 1]
  const width = cols * 160 + 214, depth = rows * 160 + 112
  const zones = [
    { label: 'Mandap', x: 0, z: -depth / 2 + 12, w: 320, d: 70, height: 17 },
    { label: 'Entrance', x: -width / 2 + 53, z: 0, w: 82, d: 192, height: 2 },
    { label: 'Buffet', x: width / 2 - 53, z: 0, w: 82, d: 192, height: 13 },
  ]
  const tables = props.tables.map((t, i) => ({
    table: t, button: buttons[i], seated: seatedAt(props.guests, props.assignment, t.id),
    x: (t.col - (cols + 1) / 2) * 160, z: (t.row - (rows + 1) / 2) * 160,
  }))
  const linen = ctx.createLinearGradient(-37, 0, 37, 0)
  linen.addColorStop(0, '#896f45')
  linen.addColorStop(0.26, '#554831')
  linen.addColorStop(0.8, '#392f21')
  linen.addColorStop(1, '#70603e')
  const cloth = ctx.createRadialGradient(-12, -24, 2, 0, 0, 42)
  cloth.addColorStop(0, '#426553')
  cloth.addColorStop(1, '#172d24')
  const floor = ctx.createLinearGradient(0, -280, 0, 280)
  floor.addColorStop(0, '#20332a')
  floor.addColorStop(1, '#15231e')
  const position = new Vector3()
  const matrix = new Matrix4()

  // Orthographic projection keeps the tables at a uniform scale. The scene
  // is drawn back to front, with one button per table to move in the DOM.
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
    const scale = Math.min(w / (cos * width + sin * depth + 38), h / ((sin * width + cos * depth) * squash + 62))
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
    plane(0, -28, width, depth, -9, '#0d1913', '#62573a')
    plane(0, -28, width, depth, 0, floor, '#b29c6a')
    for (const {table, x, z} of tables) {
      plane(x, z, 160, 160, 0, (table.row + table.col) % 2 ? '#345546' : '#203c32', '#233a30')
    }
    for (const zone of zones) {
      const { label, x, z, w, d, height } = zone
      plane(x, z, w, d, 0, '#0b1711', '#a79063')
      plane(x, z, w, d, height, '#413d2b', '#d1b680')
      const p = project(x, z, height)
      ctx.fillStyle = '#fff'
      ctx.font = '600 22px "DM Sans Variable", sans-serif'
      ctx.fillText(label, p.x, p.y)
    }
    const ordered = tables.map(item => ({ ...item, center: project(item.x, item.z) }))
      .sort((a, b) => a.center.depth - b.center.depth)
    for (const { table, button, seated, x, z, center } of ordered) {
      const chosen = table.id === props.selected
      button.style.transform = `translate(${left + center.x * scale}px,${top + center.y * scale}px) translate(-50%,-50%) scale(${scale},${scale * squash})`
      ctx.save()
      if (props.highlighted.size && !props.highlighted.has(table.id) && !chosen) ctx.globalAlpha = .4
      ctx.translate(center.x, center.y)
      ctx.lineWidth = 3
      disk(0, 69, '#08081155', props.highlighted.has(table.id) ? '#61dec7' : chosen ? '#f8d58e' : undefined)
      ctx.lineWidth = 1.5
      function tableTop() {
        cylinder(37, 25, linen)
        disk(-25 * lift, 37, chosen ? '#a1762c' : cloth, '#c9b686')
        ctx.font = '600 30px "DM Sans Variable", sans-serif'
        ctx.fillStyle = '#fff'
        ctx.fillText(square(table, props.tables), 0, -25 * lift)
      }
      const seats = Array.from({ length: table.capacity }, (_, i) => {
        const a = i * Math.PI * 2 / table.capacity
        const pos = project(x + 56 * Math.sin(a), z - 56 * Math.cos(a))
        return { x: pos.x - center.x, y: pos.y - center.y, guest: seated.at(i) } as const
      }).sort((a, b) => a.y - b.y)
      let behind = true
      for (const s of seats) {
        if (s.y >= 0 && behind) { tableTop(); behind = false }
        ctx.save()
        ctx.translate(s.x, s.y)
        disk(0, 12, '#0b0914')
        if (!s.guest) {
          ctx.setLineDash([3, 2])
          disk(-12 * lift, 10, seatColor(undefined, false), '#a2b9a5')
        } else {
          cylinder(10, 12, '#38493d')
          disk(-12 * lift, 11, seatColor(s.guest, props.ages))
          if (props.ages && (s.guest.age_group === 'infant' || s.guest.age_group === 'child')) disk(-12 * lift, 4.5, '#16161e')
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
            aria-label={`${square(t, props.tables)} · Table ${t.id}, ${count} guests, ${t.capacity - count} free seats`}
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
