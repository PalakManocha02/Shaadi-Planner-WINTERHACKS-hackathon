import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import { sideOf } from '../seating'
import { Dialog } from './Dialog'
import type { Guest, Table, WeddingView } from '../types'

const themes = [
  { name: 'Marigold', paper: '#ffe7b5', ink: '#491934', accent: '#d44232', bloom: '#ffb223' },
  { name: 'Rose', paper: '#ffdae5', ink: '#401637', accent: '#bd2557', bloom: '#ff8c6e' },
  { name: 'Mint', paper: '#c9f3e8', ink: '#0e3341', accent: '#116661', bloom: '#ffbe4a' },
]
type Design = {
  sample: boolean; title: string; date: string; name: string; table: Table; tables: Table[]; version: number
}

function directions(t: Table) {
  return 'Row ' + t.row + ' from the mandap · Column ' + t.col + ' from the left'
}

// The same drawing is used on screen and in the PNG. Only public wayfinding
// details enter the artwork, with no wedding URL or other guests' names.
function draw(canvas: HTMLCanvasElement, info: Design, theme: typeof themes[number]) {
  const { title, date, name, table, tables, version } = info
  const { paper, ink, bloom, accent } = theme
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(2, 0, 0, 2, 0, 0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, 540, 700)

  function type(value: string, y: number, size: number, serif = false, color = ink, width = 448) {
    ctx.font = (serif ? '580 ' : '640 ') + size + 'px "' + (serif ? 'Fraunces' : 'DM Sans') + ' Variable", sans-serif'
    ctx.fillStyle = color
    ctx.fillText(value, 270, y, width)
  }

  function dot(x: number, y: number, radius: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  function flower(x: number, y: number, size: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size, size)
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6)
      ctx.fillStyle = i % 2 ? bloom : accent
      ctx.beginPath()
      ctx.ellipse(0, 12, 5, 11, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    dot(0, 0, 9, ink)
    dot(0, 0, 4, paper)
    ctx.restore()
  }

  ctx.strokeStyle = ink
  for (const inset of [12, 19]) {
    ctx.lineWidth = inset === 12 ? 2 : .8
    ctx.strokeRect(inset, inset, 540 - inset * 2, 700 - inset * 2)
  }
  for (const x of [26, 514]) for (const y of [26, 674]) flower(x, y, 1)
  for (let i = 0; i < 9; i++) {
    const offset = Math.abs(4 - i)
    flower(270 + (i - 4) * 44, 58 + offset * 6, i === 4 ? 1 : .65 - offset * .06)
  }
  type(title, 112, 34, true)
  type(info.sample ? 'FICTIONAL WEDDING' + (date ? ' · ' + date : '') : date || 'W E D D I N G   D A Y', 147, 16, false, accent)
  type('R E S E R V E D   F O R', 197, 12)
  type(name, 233, 37, true)
  type('Table ' + table.id, 305, 55, true, accent)
  type(directions(table), 355, 16)

  ctx.setLineDash([4, 6])
  ctx.beginPath()
  ctx.moveTo(20, 391)
  ctx.lineTo(520, 391)
  ctx.stroke()
  ctx.setLineDash([])
  for (const x of [0, 540]) dot(x, 391, 21, ink)
  type('M A N D A P', 422, 13)
  const { row: rows, col: cols } = tables[tables.length - 1]
  const marker = Math.min(1, 5 / rows, 9 / cols)
  for (const t of tables) {
    const x = 270 + (t.col - (cols + 1) / 2) * (390 / cols), y = 536 + (t.row - (rows + 1) / 2) * (190 / rows)
    const target = table.id === t.id
    if (target) flower(x, y, .91 * marker)
    else dot(x, y, 17 * marker, ink + '1a')
    if (target) dot(x, y, 16 * marker, ink)
    ctx.font = '700 ' + Math.max(10, 14 * marker) + 'px "DM Sans Variable", sans-serif'
    ctx.fillStyle = target ? paper : ink
    ctx.fillText(String(t.id), x, y + 1)
  }
  for (const [side, label] of [[sideOf(tables, 'near_entrance'), 'ENTRANCE'], [sideOf(tables, 'near_food'), 'BUFFET']] as const) {
    if (side === 'back') {
      type(label, 637, 11)
      continue
    }
    ctx.save()
    ctx.translate(side === 'left' ? 54 : 486, 528)
    ctx.rotate(side === 'left' ? -Math.PI / 2 : Math.PI / 2)
    ctx.fillStyle = ink
    ctx.font = '650 13px "DM Sans Variable", sans-serif'
    ctx.fillText(label, 0, 0)
    ctx.restore()
  }
  type('SEAT PASS     /     PLAN ' + String(version).padStart(2, '0'), 657, 13, false, accent)
}

export function SeatPass({ wedding, guest, title, date, close }: {
  wedding: WeddingView; guest: Guest; title: string; date: string; close: () => void
}) {
  const table = wedding.tables.find(t => t.id === wedding.plan.assignment[guest.id])!
  const canvas = useRef<HTMLCanvasElement>(null)
  const [theme, setTheme] = useState(themes[0])
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const [ready, setReady] = useState(false)
  const message = (wedding.sample ? 'Fictional wedding · ' : '') + 'Hi ' + guest.name + '! Your seat for ' + title + (date ? ' on ' + date : '') +
    ' is at Table ' + table.id + '. ' + directions(table) + '. See you there!'
  useEffect(() => {
    let mounted = true
    const details = { sample: wedding.sample, title, date, name: guest.name, table, tables: wedding.tables, version: wedding.plan.version }
    void Promise.allSettled([document.fonts.load('580 37px "Fraunces Variable"'), document.fonts.ready]).then(() => {
      if (!mounted) return
      draw(canvas.current!, details, theme)
      setReady(true)
    })
    return () => { mounted = false }
  }, [title, date, guest.name, table, wedding, theme])

  function download() {
    const link = document.createElement('a')
    link.href = canvas.current!.toDataURL('image/png')
    link.download = 'seat-pass-' + guest.name.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 64) + '-table-' + table.id + '.png'
    link.click()
  }

  return <Dialog title="Seat pass" onClose={close}>
    <div className="seat-pass">
      <canvas ref={canvas} width="1080" height="1400" aria-label={message} role="img" />
      <div className="ink-picker">{themes.map(t => <button key={t.name} aria-pressed={theme.name === t.name}
        onClick={() => { if (theme !== t) { setReady(false); setTheme(t) } }}>
        <i className="dot" style={{ background: t.paper }}/>{t.name}</button>)}</div>
      <div className="actions">
        <button className="quiet" onClick={async () => {
          try { await navigator.clipboard.writeText(message); setCopied(true) }
          catch { setManual(true) }
        }}>{copied ? <Check/> : <Copy/>}{copied ? 'Copied' : 'Copy directions'}</button>
        <button className="primary" disabled={!ready} onClick={download}><Download/>Save PNG</button>
      </div>
      {manual && <textarea readOnly aria-label="Directions" rows={3} onFocus={e => e.target.select()} value={message} />}
    </div>
  </Dialog>
}
