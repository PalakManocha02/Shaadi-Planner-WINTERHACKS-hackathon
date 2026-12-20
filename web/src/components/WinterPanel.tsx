import { useState } from 'react'
import { Flame, Shirt, BedDouble, Plus, Sparkles, Trash2, TriangleAlert } from 'lucide-react'
import type { HeaterControls } from './HeaterLayer'
import type { Estimate } from '../winter'
import { MAX_EXTRA_HEATERS } from '../winter'

const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many)

/** Winter estimate: shawls, blankets and heaters, each with the reason behind the number. */
type Score = { warm: number; total: number; percent: number } | null

export function WinterPanel({ estimate: e, controls, before, after, autoPlace, readOnly }: {
  estimate: Estimate; controls: HeaterControls; before: Score; after: Score
  /** Greedily add up to n heaters; returns how many were placed. */
  autoPlace: (n: number) => number
  readOnly?: boolean
}) {
  const [count, setCount] = useState(String(Math.max(1, e.extraHeaters)))
  const [result, setResult] = useState('')
  const n = Math.round(Number(count))
  const valid = Number.isFinite(n) && n >= 1 && n <= MAX_EXTRA_HEATERS
  const { heaters, setHeaters, placing, setPlacing } = controls
  const heaterReason = e.allWarm ? 'Every table with elders or infants is already Warm.'
    : e.enough ? `Places ${plural(e.extraHeaters, 'heater')} so every table with elders or infants is Warm.`
    : `Even ${MAX_EXTRA_HEATERS} heaters can't warm every table with elders or infants. Consider moving them to warmer tables.`
  const items = [
    { icon: <Shirt/>, label: 'Shawls', value: e.shawls,
      reason: e.shawlElders ? `${plural(e.shawlElders, 'elder')} at ${plural(e.shawlTables, 'cold or cool table')}, plus 10% spare.`
        : 'No elders at cold or cool tables.' },
    { icon: <BedDouble/>, label: 'Blankets', value: e.blankets,
      reason: e.infants + e.coldElders ? [e.infants && plural(e.infants, 'infant'), e.coldElders && plural(e.coldElders, 'elder') + ' at cold tables']
        .filter(Boolean).join(' and ') + ', plus 10% spare.'
        : 'No infants, and no elders at cold tables.' },
    { icon: <Flame/>, label: 'Extra heaters', value: e.enough ? e.extraHeaters : MAX_EXTRA_HEATERS + '+', reason: heaterReason },
  ]
  return <section className="winter-panel" aria-label="Winter estimate">
    <h2>Winter estimate</h2>
    <div className="warmth-score">
      <span className="winter-label">Warmth score</span>
      {before && after ? controls.heaters.length ? <>
        <strong>{before.percent}% <span aria-label="to">→</span> {after.percent}%</strong>
        <small>Elders and infants at Warm tables: {before.warm} of {before.total} with no heaters,
          {' '}{after.warm} of {after.total} with {plural(controls.heaters.length, 'heater')}.</small>
      </> : <>
        <strong>{before.percent}%</strong>
        <small>{before.warm} of {before.total} elders and infants are at Warm tables. Add heaters to raise it.</small>
      </> : <small>No elders or infants to check.</small>}
    </div>
    <div className="winter-stats">
      {items.map(i => <div key={i.label} className="winter-stat">
        <span className="winter-label">{i.icon}{i.label}</span>
        <strong>{i.value}</strong>
        <small>{i.reason}</small>
      </div>)}
    </div>
    {readOnly ? <p className="view-note">Heaters are placed by the planner.</p> : <div className="heater-controls">
      <h3>Heaters <span>{heaters.length}</span></h3>
      <div className="heater-buttons">
        <button className={placing ? 'quiet' : 'primary'} aria-pressed={placing} onClick={() => setPlacing(!placing)}>
          {placing ? 'Cancel' : <><Plus/>Add heater</>}</button>
        <button className="quiet" disabled={!heaters.length} onClick={() => { setHeaters([]); setPlacing(false); setResult('') }}>
          <Trash2/>Remove all</button>
      </div>
      <form className="auto-place" onSubmit={ev => {
        ev.preventDefault()
        if (!valid) return
        const placed = autoPlace(n)
        setResult(placed === 0 ? (e.allWarm ? 'Every table with elders or infants is already Warm.' : 'No spot left that helps. Try moving guests to warmer tables.')
          : `Placed ${plural(placed, 'heater')}` + (placed < n ? ` of ${n}. That was enough to warm every table with elders or infants.` : '.'))
      }}>
        <label htmlFor="auto-count">How many</label>
        <input id="auto-count" type="number" min={1} max={MAX_EXTRA_HEATERS} inputMode="numeric" value={count}
          onChange={ev => { setCount(ev.target.value); setResult('') }} aria-invalid={!valid}/>
        <button className="quiet" disabled={!valid}><Sparkles/>Place heaters for me</button>
      </form>
      {!valid && <small className="auto-error">Enter a number from 1 to {MAX_EXTRA_HEATERS}.</small>}
      {result && <small role="status">{result}</small>}
      <small>{placing ? 'Tap a gap in the hall to place it.' : heaters.length ?
        'Drag a heater to move it. Tap it, then × to remove it.' : 'Add heaters to see how the warmth changes.'}</small>
      <p className="heater-safety"><TriangleAlert/>Keep heaters clear of fabric, children and walkways. Never burn coal in a closed tent.</p>
    </div>}
  </section>
}
