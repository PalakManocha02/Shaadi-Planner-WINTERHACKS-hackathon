import { useEffect, useRef } from 'react'
import { RotateCcw } from 'lucide-react'
import { Matrix4, Vector3 } from 'three'
import { colorOf, groupOf } from '../people'
import { describeTable, seatedAt, sideOf, type SeatKind } from '../seating'
import type { MapProps as Props } from './HallMap'

type Pose = { yaw: number; tilt: number }
const initial = () => ({ yaw: window.innerWidth < 720 ? -Math.PI / 2 : -0.21, tilt: 0.91 })
const seat: Record<SeatKind, string> = { adult: '#8371bf', elder: '#d0baff', infant: '#fba0be', child: '#5edbc5', free: '#16161e' }
// The dance floor sits between the stage and the first row of tables.
const DANCE = 90
// All tables share a tilt. Cache each small chair drawing at the current
// angle instead of redrawing three ellipses and a cylinder for every seat.
function chair(kind: SeatKind, tilt: number, group?: string) {
  const color = group ?? seat[kind], vacant = kind === 'free', small = kind === 'infant' || kind === 'child'
  const image = document.createElement('canvas')
  image.width = 52
  image.height = 72
  const ctx = image.getContext('2d')!
  ctx.setTransform(2, 0, 0, 2, 26, 46)
  const height = 12 * Math.cos(tilt)
  function disk(y: number, r: number, fill: string) {
    ctx.beginPath()
    ctx.ellipse(0, y, r, r * Math.sin(tilt), 0, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
  }
  disk(0, 12, '#0b0914')
  if (vacant) {
    disk(-height, 10, color)
    ctx.strokeStyle = '#635f7b'
    ctx.setLineDash([3, 2])
    ctx.stroke()
  } else {
    disk(0, 10, '#484057')
    ctx.fillRect(-10, -height, 20, height)
    disk(-height, 11, color)
    if (small) disk(-height, 4.5, '#16161e')
    else if (group && kind === 'elder') disk(-height, 4, '#fff')
  }
  return image
}

// Room for a food or entrance counter along the back wall, when the hall has one there.
const backDepth = (tables: Props['tables']) =>
  [sideOf(tables, 'near_entrance'), sideOf(tables, 'near_food')].includes('back') ? 110 : 0

function place(t: Props['tables'][number], tables: Props['tables']) {
  const { row: rows, col: cols } = tables[tables.length - 1]
  return { x: (t.col - (cols + 1) / 2) * 160, z: (t.row - (rows + 1) / 2) * 160 + DANCE / 2 - backDepth(tables) / 2 }
}

function createRoom(canvas: HTMLCanvasElement, props: Props) {
  const ctx = canvas.getContext('2d')!
  const targets = canvas.parentElement!.querySelector<HTMLDivElement>('.hall-targets')!
  const { row: rows, col: cols } = props.tables[props.tables.length - 1]
  const back = backDepth(props.tables)
  const width = cols * 160 + 214, depth = rows * 160 + 112 + DANCE + back
  const middle = DANCE / 2 - back / 2
  const wall = (label: string, side: string | null, height: number) => side === 'back'
    ? { label, x: 0, z: -28 + depth / 2 - 50, w: 360, d: 70, height }
    : { label, x: (side === 'right' ? 1 : -1) * (width / 2 - 53), z: middle, w: 82, d: 192, height }
  const zones = [
    { label: 'Stage', x: 0, z: -depth / 2 + 9, w: 320, d: 70, height: 17 },
    wall('Entrance', sideOf(props.tables, 'near_entrance') ?? 'left', 2),
    wall('Food', sideOf(props.tables, 'near_food') ?? 'right', 13),
  ]
  const tables = props.tables.map(t => ({
    table: t, ...place(t, props.tables), seated: seatedAt(props.guests, props.assignment, t.id),
  }))
  const near = tables.filter(t => t.table.near_dance_floor)
  const dance = near.length ? {
    x: (Math.min(...near.map(t => t.x)) + Math.max(...near.map(t => t.x))) / 2,
    w: Math.max(...near.map(t => t.x)) - Math.min(...near.map(t => t.x)) + 140,
    z: Math.min(...near.map(t => t.z)) - 69 - DANCE / 2 - 8, d: DANCE + 6,
  } : null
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
  const chairs = new Map<string, HTMLCanvasElement>()
  let lastTilt = 0
  const position = new Vector3()
  const matrix = new Matrix4()

  // The same orthographic projection positions all keyboard targets in one transform.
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
    targets.style.transform = `translate(${left}px,${top}px) scale(${scale},${scale * squash}) rotate(${-yaw}rad)`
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
    plane(0, -28, width, depth, -9, '#11111b', '#373145')
    plane(0, -28, width, depth, 0, floor, '#625677')
    ctx.beginPath()
    for (let i = -width / 2 + 50; i < width / 2; i += 50) {
      const a = project(i, -28 - depth / 2), b = project(i, -28 + depth / 2)
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y)
    }
    for (let i = -depth / 2 + 50; i < depth / 2; i += 50) {
      const c = project(-width / 2, i - 28), d = project(width / 2, i - 28)
      ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y)
    }
    ctx.strokeStyle = '#8476a81a'
    ctx.stroke()
    if (dance) {
      // Parquet squares, then the label: the floor is named, not only coloured.
      plane(dance.x, dance.z, dance.w, dance.d, 1, '#2f2648', '#b39adf')
      const nx = Math.round(dance.w / 40), nz = Math.round(dance.d / 40)
      const sx = dance.w / nx, sz = dance.d / nz
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        if ((i + j) % 2) plane(dance.x - dance.w / 2 + sx * (i + .5), dance.z - dance.d / 2 + sz * (j + .5), sx, sz, 1.5, '#453870', '#453870')
      }
      const p = project(dance.x, dance.z, 2)
      ctx.fillStyle = '#fff'
      ctx.font = '600 26px "DM Sans Variable", sans-serif'
      ctx.fillText('Dance floor', p.x, p.y)
    }
    for (const zone of zones) {
      const { label, x, z, w, d, height } = zone
      plane(x, z, w, d, 0, '#0c0b15', '#6f5c99')
      plane(x, z, w, d, height, '#393051', '#b39adf')
      const p = project(x, z, height)
      ctx.fillStyle = '#fff'
      ctx.font = '600 26px "DM Sans Variable", sans-serif'
      ctx.fillText(label, p.x, p.y)
    }
    const angle = Math.round(tilt * 32) / 32
    if (angle !== lastTilt) { chairs.clear(); lastTilt = angle }
    const count = props.tables[0].capacity
    const seats = Array.from({ length: count }, (_, i) => {
      const a = i * Math.PI * 2 / count
      return { ...project(56 * Math.sin(a), -56 * Math.cos(a)), i }
    }).sort((a, b) => a.y - b.y)
    const ordered = tables.map(item => ({ ...item, center: project(item.x, item.z) }))
      .sort((a, b) => a.center.depth - b.center.depth)
    for (const { table, seated, center } of ordered) {
      const chosen = table.id === props.selected
      ctx.save()
      if (props.highlighted.size && !props.highlighted.has(table.id) && !chosen) ctx.globalAlpha = .4
      ctx.translate(center.x, center.y)
      ctx.lineWidth = 3
      disk(0, 69, '#08081155', props.highlighted.has(table.id) ? '#61dec7' : chosen ? '#ceb7ff' : undefined)
      ctx.lineWidth = 1.5
      function tableTop() {
        cylinder(37, 25, linen)
        disk(-25 * lift, 37, chosen ? '#8164bc' : cloth, '#a58dd3')
        ctx.font = '600 28px "DM Sans Variable", sans-serif'
        ctx.fillStyle = '#fff'
        ctx.fillText(String(table.id), 0, -25 * lift)
      }
      let behind = true
      for (const { x, y, i } of seats) {
        if (y >= 0 && behind) { tableTop(); behind = false }
        const guest = seated[i]
        const kind: SeatKind = guest?.age_group ?? 'free'
        const group = props.byGroup && guest ? colorOf(groupOf(guest)) : undefined
        const key = kind + (group ?? '')
        if (!chairs.has(key)) chairs.set(key, chair(kind, angle, group))
        ctx.drawImage(chairs.get(key)!, x - 13, y - 23, 26, 36)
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
        <div className="hall-targets">{props.tables.map(t => {
          const { x, z } = place(t, props.tables)
          return <button key={t.id} className="hall-table" style={{ left: x - 69, top: z - 69 }} aria-pressed={props.selected === t.id}
            aria-label={describeTable(t, seatedAt(props.guests, props.assignment, t.id))}
            onClick={e => { if (!e.detail || !drag.current?.moved) props.onSelect(t.id) }} />
        })}</div>
      </div>
      <div className="orbit-hint">Drag to rotate and tilt <button onClick={() => {
        pose.current = initial()
        refresh.current()
      }}><RotateCcw />Reset view</button></div>
    </div>
  )
}
