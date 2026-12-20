import { useRef, useState } from 'react'
import { Flame, X } from 'lucide-react'
import { blockedReason, HEATER_REACH, type Heater, type Layout, type Point } from '../winter'

export interface HeaterControls {
  heaters: Heater[]
  setHeaters: (h: Heater[]) => void
  placing: boolean
  setPlacing: (on: boolean) => void
}

const newId = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

/**
 * Heaters drawn over the 2D floor. Tap the floor to place one (when placing), drag to move,
 * tap a heater to select it, then × or Delete to remove it. Arrow keys nudge a selected heater.
 */
export function HeaterLayer({ layout, controls, readOnly }: { layout: Layout; controls: HeaterControls; readOnly?: boolean }) {
  const { heaters, setHeaters, placing, setPlacing } = controls
  const layer = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [message, showMessage] = useState('')
  const timer = useRef<number | undefined>(undefined)
  function setMessage(text: string) {
    showMessage(text)
    window.clearTimeout(timer.current)
    if (text) timer.current = window.setTimeout(() => showMessage(''), 3500)
  }
  const [drag, setDrag] = useState<{ id: string; start: Point; moved: boolean; blocked: boolean } | null>(null)

  function toHall(e: { clientX: number; clientY: number }): Point {
    const r = layer.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width * layout.cols, y: (e.clientY - r.top) / r.height * layout.rows }
  }
  const pct = (p: Point) => ({ left: p.x / layout.cols * 100 + '%', top: p.y / layout.rows * 100 + '%' })
  const move = (id: string, p: Point) => setHeaters(heaters.map(h => h.id === id ? { ...h, ...p } : h))
  const remove = (id: string) => { setHeaters(heaters.filter(h => h.id !== id)); setSelected(null); setMessage('Heater removed.') }

  function place(e: React.MouseEvent) {
    const p = toHall(e)
    const why = blockedReason(layout, p)
    if (why) { setMessage(why); return }
    const h = { id: newId(), ...p }
    setHeaters([...heaters, h])
    setSelected(h.id)
    setPlacing(false)
    setMessage('Heater placed. Drag it to move it.')
  }

  if (readOnly) return <div className="heater-layer">
    {heaters.map((h, i) => <div key={h.id} className="heater-spot" style={pct(h)}>
      <span className="heater" role="img" aria-label={'Heater ' + (i + 1)}><Flame/></span></div>)}
  </div>
  return <div ref={layer} className={'heater-layer' + (placing ? ' placing' : '')}>
    {placing && <button className="heater-catch" aria-label="Tap the hall to place a heater" onClick={place}/>}
    {heaters.map((h, i) => {
      const active = selected === h.id || drag?.id === h.id
      return <div key={h.id} className="heater-spot" style={pct(h)}>
        {active && <span className="heater-reach" aria-hidden="true"
          style={{ width: 2 * HEATER_REACH / layout.cols * 100 + 'cqw' }}/>}
        <button className={'heater' + (active ? ' active' : '') + (drag?.id === h.id && drag.blocked ? ' blocked' : '')}
          aria-label={`Heater ${i + 1}. Drag or use arrow keys to move, Delete to remove`}
          aria-pressed={selected === h.id}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId)
            setDrag({ id: h.id, start: { x: h.x, y: h.y }, moved: false, blocked: false })
          }}
          onPointerMove={e => {
            if (!drag || drag.id !== h.id) return
            const p = toHall(e)
            const far = Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 0.08
            if (!drag.moved && !far) return
            setDrag({ ...drag, moved: true, blocked: !!blockedReason(layout, p) })
            move(h.id, p)
          }}
          onPointerUp={e => {
            if (!drag) return
            if (!drag.moved) setSelected(selected === h.id ? null : h.id)
            else {
              const why = blockedReason(layout, toHall(e))
              if (why) { move(h.id, drag.start); setMessage(why + ' The heater went back.') }
              else setMessage('')
            }
            setDrag(null)
          }}
          onPointerCancel={() => { if (drag) move(h.id, drag.start); setDrag(null) }}
          onKeyDown={e => {
            if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(h.id); return }
            const step = { ArrowRight: [0.25, 0], ArrowLeft: [-0.25, 0], ArrowDown: [0, 0.25], ArrowUp: [0, -0.25] }[e.key]
            if (!step) return
            e.preventDefault()
            const p = { x: h.x + step[0], y: h.y + step[1] }
            const why = blockedReason(layout, p)
            if (why) setMessage(why)
            else move(h.id, p)
          }}>
          <Flame/>
        </button>
        {selected === h.id && !drag && <button className="heater-remove" aria-label={`Remove heater ${i + 1}`}
          onClick={() => remove(h.id)}><X/></button>}
      </div>
    })}
    <p className="heater-message" role="status">{placing ? message || 'Tap a gap in the hall to place the heater.' : message}</p>
  </div>
}
