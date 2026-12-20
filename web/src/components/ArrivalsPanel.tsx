import { Car, CloudFog, Plus, Trash2 } from 'lucide-react'
import { clockTime, groupResults, summaryLine, type ArrivalPlan, type LateTable, type Travel } from '../arrivals'

export function ArrivalsPanel({ plan, setPlan, groups, late, selected }: {
  plan: ArrivalPlan; setPlan: (p: ArrivalPlan) => void; groups: string[]
  late: Map<number, LateTable>; selected?: { id: number; note?: string }
}) {
  const results = groupResults(plan)
  const edit = (id: string, change: Partial<Travel>) =>
    setPlan({ ...plan, groups: plan.groups.map(g => g.id === id ? { ...g, ...change } : g) })
  const day = plan.start.slice(0, 10)
  return <section className="winter-panel arrivals-panel" aria-labelledby="arrivals-title">
    <h2 id="arrivals-title">Late arrivals</h2>
    <p className="arrivals-summary" role="status">{summaryLine(late)}</p>
    {selected && <p className="arrivals-selected">Table {selected.id}: {selected.note ?? 'everyone here arrives on time.'}</p>}
    <div className="arrivals-fields">
      <label>Wedding start
        <input type="datetime-local" value={plan.start} onChange={e => setPlan({ ...plan, start: e.target.value })}/></label>
      <label><span><CloudFog/>Your fog allowance, not a forecast</span>
        <span className="with-unit"><input type="number" min={0} max={600} inputMode="numeric" value={plan.fog}
          onChange={e => setPlan({ ...plan, fog: Math.max(0, Number(e.target.value) || 0) })}/>minutes</span></label>
    </div>
    <h3>Travelling groups</h3>
    {plan.groups.length === 0 && <small>Add each group that travels in, such as cousins arriving by train.</small>}
    {plan.groups.map((g, i) => {
      const r = results[i]
      return <fieldset key={g.id} className="travel">
        <legend className="sr-only">Travelling group {i + 1}</legend>
        <label>Guest group
          <select value={g.group} onChange={e => edit(g.id, { group: e.target.value })}>
            {groups.map(name => <option key={name}>{name}</option>)}
          </select></label>
        <label>Arrives at
          <input value={g.place} placeholder="Station, airport or town" onChange={e => edit(g.id, { place: e.target.value })}/></label>
        <label>Date and time they arrive there
          <input type="datetime-local" value={g.arrives} onChange={e => edit(g.id, { arrives: e.target.value })}/></label>
        <label><span><Car/>Drive time</span>
          <span className="with-unit"><input type="number" min={0} max={1440} inputMode="numeric" value={g.drive}
            onChange={e => edit(g.id, { drive: Math.max(0, Number(e.target.value) || 0) })}/>minutes</span></label>
        <p className={'travel-result' + (r.late ? ' late' : '')}>
          {!r.reaches ? 'Enter when they arrive.' : r.late
            ? <>Reaches the venue {clockTime(r.reaches)} · <b>{r.late} minutes late</b></>
            : <>Reaches the venue {clockTime(r.reaches)} · on time</>}
        </p>
        <button className="quiet" aria-label={'Remove travelling group ' + (i + 1)}
          onClick={() => setPlan({ ...plan, groups: plan.groups.filter(x => x.id !== g.id) })}><Trash2/>Remove</button>
      </fieldset>
    })}
    <button className="quiet" disabled={!groups.length} onClick={() => setPlan({ ...plan, groups: [...plan.groups, {
      id: 't' + Date.now().toString(36), group: groups[0], place: '', arrives: day + 'T18:30', drive: 40,
    }] })}><Plus/>Add a travelling group</button>
    <small>Shows information only. Nobody is moved.</small>
  </section>
}
