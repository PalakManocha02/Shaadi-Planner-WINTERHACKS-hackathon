import { useState, type FormEvent } from 'react'
import { Armchair, ChevronRight, Pencil, Plus, X, Link2, Check, Ticket, Route } from 'lucide-react'
import { api } from '../api'
import { Avatar } from '../components/Avatar'
import { Dialog } from '../components/Dialog'
import { circles, colorOf, groupOf, matches, tagName } from '../people'
import { address, SEAT_WORDS } from '../seating'
import type { Guest, WeddingView } from '../types'

export function Profile({ guest, guests, wedding, edit, open, table, close, pass, trace }: {
  guest: Guest; guests: Guest[]; wedding: WeddingView; edit: () => void
  open: (id: string) => void; table: () => void; close: () => void; pass: () => void
  trace: () => void
}) {
  const linked = guests.filter(g => guest.links.includes(g.id))
  const family = guests.filter(g => g.family.toLowerCase() === guest.family.toLowerCase() && g.id !== guest.id)
  const group = groupOf(guest)
  return (
    <Dialog title="Guest details" onClose={close} side>
      <div className="identity">
        <Avatar guest={guest} sample={wedding.sample} />
        <div><h2>{guest.name}</h2><p>{guest.known_as || guest.family + ' family'}</p></div>
      </div>
      <div className="profile-tools">
        <button className="primary" onClick={edit}><Pencil /> Edit guest</button>
        <button className="quiet" onClick={pass}><Ticket /> Seat pass</button>
      </div>
      <button className="table-link" onClick={table}><Armchair /> Table {wedding.plan.assignment[guest.id]} · {address(wedding.plan.assignment[guest.id], wedding.tables)}<ChevronRight /></button>
      {guests.length > 1 && <button className="table-link trace-link" onClick={trace}><Route/> Trace a connection<ChevronRight/></button>}
      <dl>
        <dt>Group</dt><dd><i className="dot" style={{ background: colorOf(group) }}/>{group}</dd>
        <dt>Family</dt><dd>{guest.family}</dd>
        <dt>Side</dt><dd>{tagName(guest.side) || 'Unspecified'}</dd>
        <dt>Age group</dt><dd>{SEAT_WORDS[guest.age_group]}</dd>
        <dt>Access</dt><dd>{guest.mobility_need ? 'Step-free required' : 'Standard'}</dd>
        <dt>Tags</dt><dd>{guest.tags.map(t => <span className="tag" key={t}># {tagName(t)}</span>)}{!guest.tags.length && '—'}</dd>
      </dl>
      {guest.notes && <div className="notes"><h3>Notes</h3><p>{guest.notes}</p></div>}
      {[linked, family].map((people, i) => (
        <section className="connections" key={i}>
          <h3>{i ? 'Family' : 'Linked guests'} <span>{people.length}</span>
            {!i && <button className="icon" title="Manage links" aria-label="Manage links" onClick={edit}><Link2 /></button>}</h3>
          {people.map(g => (
            <button key={g.id} className="person" onClick={() => open(g.id)}>
              <Avatar guest={g} sample={wedding.sample} /><span>{g.name}</span>
              <small>Table {wedding.plan.assignment[g.id]}</small><ChevronRight />
            </button>
          ))}
          {!i && !people.length && <button className="quiet" onClick={edit}><Plus /> Link a guest</button>}
        </section>
      ))}
    </Dialog>
  )
}

export function GuestForm({ guest, wedding, guests, group, tag, onSaved, close }: {
  guest?: Guest; wedding: WeddingView; guests: Guest[]; group: string; tag: string
  onSaved: (w: WeddingView, id: string) => void; close: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [links, setLinks] = useState(guest?.links.filter(id => guests.some(g => g.id === id)) ?? [])
  const [tags, setTags] = useState(guest?.tags ?? (tag ? [tag] : []))
  const [draft, setDraft] = useState('')
  const groups = [...new Set([...circles, ...guests.map(groupOf)])]
  const suggestions = [...new Set(guests.flatMap(g => g.tags))].filter(t => !tags.includes(t))
  const results = guests.filter(g => g.id !== guest?.id && !links.includes(g.id) && matches(g, query))
  const addTags = () => [...new Set([...tags, ...draft.split(/[;,|]/).map(t => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean)])]

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const field = (key: string) => String(data.get(key) || '').trim()
    if (!field('name') || !field('family')) { setError('Name and family are required.'); return }
    setBusy(true)
    setError('')
    try {
      const w = await api.saveGuest(wedding, {
        id: guest?.id ?? '', name: field('name'), family: field('family'), known_as: field('known_as'),
        age_group: field('age') as Guest['age_group'], mobility_need: data.has('access'),
        group: field('group'), side: field('side'), notes: field('notes'), tags: addTags(), links, status: 'coming',
      })
      onSaved(w, guest?.id ?? w.plan.added[0])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Please retry.')
      setBusy(false)
    }
  }

  return (
    <Dialog title={guest ? 'Edit guest' : 'Add guest'} onClose={close} busy={busy}>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="form-grid">
            <label>Full name<input name="name" required autoFocus defaultValue={guest?.name} placeholder="Full name" /></label>
            <label>Family<input name="family" required defaultValue={guest?.family} list="families" placeholder="Family name" /></label>
            <datalist id="families">{[...new Set(guests.map(g => g.family))].map(s => <option key={s}>{s}</option>)}</datalist>
            <label>Known as<input name="known_as" defaultValue={guest?.known_as} placeholder="Nickname" /></label>
            <label>Guest group<input name="group" list="groups" placeholder="Choose or type a group"
              defaultValue={guest ? groupOf(guest) : group} /></label>
            <datalist id="groups">{groups.map(s => <option key={s}>{s}</option>)}</datalist>
            <label>Side<select name="side" defaultValue={guest?.side ?? ''}>
              <option value="">Unspecified</option><option value="bride">Bride</option><option value="groom">Groom</option>
              {guest?.side && !['bride', 'groom'].includes(guest.side) && <option value={guest.side}>{guest.side}</option>}
            </select></label>
            <label>Age group<select name="age" defaultValue={guest?.age_group ?? 'adult'}>
              {['adult', 'elder', 'child', 'infant'].map(s => <option value={s} key={s}>{tagName(s)}</option>)}
            </select></label>
          </div>
          <label className="check"><input type="checkbox" name="access" defaultChecked={guest?.mobility_need} />Needs step-free access</label>
          <label>Tags<input placeholder="Add a tag and press Enter" list="suggestions" value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); setTags(addTags()); setDraft('') } }}
            onBlur={() => { setTags(addTags()); setDraft('') }} /></label>
          <datalist id="suggestions">{suggestions.map(t => <option key={t}>{tagName(t)}</option>)}</datalist>
          <div className="chips">{tags.map(t => <button key={t} type="button" className="tag" onClick={() => setTags(tags.filter(s => s !== t))}>
            {tagName(t)} <X /></button>)}</div>
          <label>Linked guests<input type="search" placeholder="Find someone to link" autoComplete="off" value={query}
            onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} /></label>
          {query.trim() && <div className="link-results">
            {results.map(g => <button type="button" className="person" key={g.id}
              onClick={() => { setLinks([...links, g.id]); setQuery('') }}>
              <Avatar guest={g} sample={wedding.sample}/><span>{g.name}</span><small>Table {wedding.plan.assignment[g.id]}</small><Plus />
            </button>)}
            {!results.length && <p>No other guests found.</p>}
          </div>}
          <div className="chips">{links.map(id => <button key={id} type="button" className="tag" onClick={() => setLinks(links.filter(s => s !== id))}>
            {guests.find(g => g.id === id)?.name} <X /></button>)}</div>
          <label>Notes<textarea name="notes" defaultValue={guest?.notes} rows={2} placeholder="Anything to remember?" /></label>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="quiet" disabled={busy} onClick={close}>Cancel</button>
          <button className="primary" disabled={busy}><Check />{busy ? 'Saving…' : guest ? 'Save changes' : 'Add guest'}</button>
        </div>
      </form>
    </Dialog>
  )
}
