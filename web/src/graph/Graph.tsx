import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Box, Focus, Layers2, Maximize, Minimize, Minus, Mouse, Plus, Rotate3d, Route, SlidersHorizontal } from 'lucide-react'
import type { Hop } from './connections'
import { buildNetwork } from './layout'
import type { Guest } from '../types'
import { GuestScene, type Display } from './scene'

type Location = { x: number; y: number }

// One tiny, static texture. The background doesn't participate in redraws.
function sky() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 768
  const c = tile.getContext('2d')!
  let seed = 13
  const rand = () => ((seed = seed * 16807 % 2147483647) / 2147483647)
  for (let i = 0; i < 860; i++) {
    const x = rand() * tile.width, y = rand() * tile.height
    c.globalAlpha = 0.08 + rand() ** 3 * 0.52
    c.fillStyle = ['#e2e2ff', '#b7b9fd', '#cea9ff'][i % 3]
    c.beginPath()
    c.arc(x, y, 0.38 + rand() ** 4 * 0.85, 0, 2 * Math.PI)
    c.fill()
  }
  return 'url(' + tile.toDataURL() + ')'
}
const skyTexture = sky()

function span(pointers: Map<number, Location>) {
  const [p, q] = [...pointers.values()]
  return Math.hypot(p.x - q.x, p.y - q.y)
}

interface GraphProps {
  guests: Guest[]
  dark: boolean
  sample: boolean
  title: string
  selected?: string
  onOpen: (id: string) => void
  expanded: boolean
  onExpand: () => void
  trail?: Hop[]
  trace: () => void
}

export function Graph({ dark, guests, sample, title, selected, onOpen, expanded, onExpand, trail, trace }: GraphProps) {
  const network = useMemo(() => buildNetwork(guests, sample), [guests, sample])
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<GuestScene | null>(null)
  const [zoom, setZoom] = useState(100)
  const [display, setDisplay] = useState<Display>({ labels: true, photos: true, connections: true, flat: false })
  const [options, setOptions] = useState(false)
  const popover = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, Location>())
  const start = useRef<Location | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const el = canvas.current!
    const view = new GuestScene(el, network, title, sample, display)
    scene.current = view
    function wheel(event: WheelEvent) {
      event.preventDefault()
      const speed = event.deltaMode === 1 ? 0.05 : 0.0011
      setZoom(view.scale(view.zoom * Math.exp(-event.deltaY * speed), event.offsetX, event.offsetY))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', wheel)
      view.dispose()
      scene.current = null
    }
    // All subsequent view changes reuse this scene and its camera.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  useEffect(() => {
    const view = scene.current!
    if (view.network !== network) {
      view.focus(-1)
      view.network = network
      view.reset()
      setZoom(100)
    }
    view.dark = dark
    view.title = title
    view.display = display
    view.trail = trail?.map(hop => network.points.findIndex(p => p.guest.id === hop.guest.id)) ?? []
    view.select(selected)
  }, [network, display, title, selected, trail, dark])

  useEffect(() => {
    if (!options) return
    function close(e: Event) {
      if (!popover.current?.contains(e.target as Node)) setOptions(false)
    }
    function escape(e: KeyboardEvent) { if (e.key === 'Escape') setOptions(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [options])

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const pos = { x: e.clientX, y: e.clientY }
    pointers.current.set(e.pointerId, pos)
    start.current = pointers.current.size === 1 ? pos : null
    scene.current?.focus(-1)
    setDragging(true)
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    const view = scene.current!
    const all = pointers.current
    const last = all.get(e.pointerId)
    const x = e.clientX, y = e.clientY
    if (!last) {
      if (e.pointerType === 'mouse') view.focus(view.pick(e.nativeEvent.offsetX, e.nativeEvent.offsetY))
      return
    }
    const before = all.size === 2 ? span(all) : 0
    all.set(e.pointerId, { x, y })
    if (start.current && Math.hypot(x - start.current.x, y - start.current.y) < 4) return
    start.current = null
    if (before) {
      setZoom(view.scale(view.zoom * span(all) / before))
    } else {
      view.move(x - last.x, y - last.y, e.shiftKey || e.buttons === 2)
    }
  }

  function up(e: PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(e.pointerId)
    if (!pointers.current.size) setDragging(false)
    if (start.current && e.type === 'pointerup' && e.button === 0) {
      const i = scene.current!.pick(e.nativeEvent.offsetX, e.nativeEvent.offsetY, e.pointerType === 'mouse' ? 5 : 11)
      if (i >= 0) onOpen(network.points[i].guest.id)
    }
    start.current = null
  }

  function reset() {
    scene.current!.reset()
    setZoom(100)
  }
  function step(direction: number) {
    const view = scene.current!
    setZoom(view.scale(view.zoom + direction * 0.2))
  }

  return (
    <section className="graph" aria-label="Interactive guest network">
      <div className="sky" style={{ backgroundImage: skyTexture }} />
      <canvas ref={canvas} className={dragging ? 'dragging' : ''} tabIndex={0}
        aria-label="Guest graph. Use arrow keys to rotate, plus and minus to zoom, Home to reset. Open the guest list to browse all profiles."
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onPointerLeave={() => scene.current?.focus(-1)} onContextMenu={e => e.preventDefault()}
        onDoubleClick={reset}
        onKeyDown={e => {
          if (e.key.startsWith('Arrow')) {
            e.preventDefault()
            scene.current!.move(e.key === 'ArrowRight' ? 28 : e.key === 'ArrowLeft' ? -28 : 0,
              e.key === 'ArrowDown' ? 28 : e.key === 'ArrowUp' ? -28 : 0, e.shiftKey)
          }
          if (e.key === 'Home') reset()
          if (e.key === '+' || e.key === '=') step(1)
          if (e.key === '-') step(-1)
        }} />
      <div className="view-heading">
        <div>
          <h1>Guest graph</h1>
          <div className="stats">{network.points.length} {network.points.length === 1 ? 'guest' : 'guests'} <b>·</b> {network.edges.length} connections</div>
        </div>
        <div className="graph-tools">
          {!trail && network.points.length > 1 && <button className="control trace" aria-label="Small world"
            title="Trace a connection between two guests" onClick={trace}><Route/><span>Small world</span></button>}
          <div className="segment">
            {[false, true].map(flat => (
              <button key={String(flat)} aria-pressed={display.flat === flat}
                onClick={() => setDisplay({ ...display, flat })}>
                {flat ? <Layers2 /> : <Box />}{flat ? '2D' : '3D'}
              </button>
            ))}
          </div>
          <div ref={popover} className="anchor">
            <button className="icon control" title="Graph settings" aria-label="Graph settings"
              aria-expanded={options} onClick={() => setOptions(!options)}><SlidersHorizontal /></button>
            {options && <div className="popover options">
              <h3>Graph display</h3>
              {(['labels', 'photos', 'connections'] as const).map(k =>
                <label key={k}>{k[0].toUpperCase() + k.slice(1)}
                  <input type="checkbox" checked={display[k]} onChange={() => setDisplay({ ...display, [k]: !display[k] })} />
                </label>)}
              <p>Lines show shared groups, families and tags. Bright gold lines are links you add.</p>
              <p>Shift + drag to pan. Double-click the background to reset.</p>
            </div>}
          </div>
          {!trail && <button className="icon control" title={expanded ? 'Exit focus mode' : 'Focus mode'}
            aria-label={expanded ? 'Exit focus mode' : 'Focus mode'} onClick={onExpand}>
            {expanded ? <Minimize /> : <Maximize />}
          </button>}
        </div>
      </div>
      <div className="hints">
        <span><Rotate3d /> Drag to {display.flat ? 'pan' : 'rotate'}</span><span><Mouse /> Scroll to zoom</span>
      </div>
      <div className="zoom">
        <button className="icon" aria-label="Zoom out" disabled={zoom <= 35} onClick={() => step(-1)}><Minus /></button>
        <button className="percent" title="Reset zoom" onClick={() => setZoom(scene.current!.scale(1))}>{zoom}%</button>
        <button className="icon" aria-label="Zoom in" disabled={zoom >= 400} onClick={() => step(1)}><Plus /></button>
        <i />
        <button className="icon" title="Reset view" aria-label="Reset view" onClick={reset}><Focus /></button>
      </div>
    </section>
  )
}
