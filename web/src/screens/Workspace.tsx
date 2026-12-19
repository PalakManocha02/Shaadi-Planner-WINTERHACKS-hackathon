import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Grid2X2, Check, ChevronDown, ChevronsUpDown, Clapperboard, FileUp, Hash, List, Menu, Network,
  PanelLeft, Plus, Search, Settings2, Users, X } from 'lucide-react'
import { Avatar } from '../components/Avatar'
import { Dialog } from '../components/Dialog'
import { SeatPass } from '../components/SeatPass'
import { SmallWorld } from '../graph/SmallWorld'
import { paths, pickPair, type Pair } from '../graph/connections'
import { square } from '../seating'
import { circles, colorOf, groupOf, matches, monogram, sampleTitle, tagName } from '../people'
import type { WeddingView } from '../types'
import { GuestForm, Profile } from './Profile'
import { StartScreen } from './StartScreen'
import { GuestList, Seating } from './Views'
import { draft, type Scenario } from '../twists/scenarios'
import './screens.css'
import './board.css'

const Graph = lazy(() => import('../graph/Graph').then(m => ({ default: m.Graph })))
const Twists = lazy(() => import('../twists/Twists').then(m => ({ default: m.Twists })))

const tabs = [
  ['map', 'Seating board', Grid2X2], ['list', 'Guest list', List], ['graph', 'Graph view', Network],
  ['twists', 'Plot twists', Clapperboard],
] as const
type View = typeof tabs[number][0]
type Modal = 'import' | 'settings' | 'edit' | 'new' | 'pass' | null

function weddingInfo(w: WeddingView) {
  const name = w.sample ? sampleTitle : 'My wedding'
  return {
    name: localStorage.getItem('name:' + w.id) || name,
    date: localStorage.getItem('date:' + w.id) ?? '',
  }
}

export function Workspace({ wedding, onOpen, onUpdate }: {
  wedding: WeddingView; onOpen: (w: WeddingView) => void; onUpdate: (w: WeddingView) => void
}) {
  const [event, setEvent] = useState(() => weddingInfo(wedding))
  const [view, setView] = useState<View>('map')
  const [expanded, setExpanded] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [group, setGroup] = useState('')
  const [tag, setTag] = useState('')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [table, setTable] = useState<number | null>(() => wedding.tables.find(t => Object.values(wedding.plan.assignment).includes(t.id))?.id ?? null)
  const [modal, setModal] = useState<Modal>(null)
  const [passFor, setPassFor] = useState<string>()
  const [session, setSession] = useState(0)
  const [start, setStart] = useState<Scenario>()
  const [pair, setPair] = useState<Pair>()
  const [message, setMessage] = useState(wedding.warnings?.length ? 'Possible duplicates — ' + wedding.warnings.join(' · ') : '')
  const search = useRef<HTMLInputElement>(null)
  const guests = useMemo(() => wedding.guests.filter(g => g.status === 'coming'), [wedding])
  const { groups, tags, tally } = useMemo(() => {
    const count = (values: string[]) => {
      const counts = new Map<string, number>()
      for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
      return counts
    }
    const tally = { groups: count(guests.map(groupOf)), tags: count(guests.flatMap(g => g.tags)) }
    return {
      groups: [...tally.groups.keys()].sort((a, b) => circles.indexOf(a) - circles.indexOf(b)),
      tags: [...tally.tags.keys()].sort((a, b) => Number(b === 'vip') - Number(a === 'vip') || a.localeCompare(b)),
      tally,
    }
  }, [guests])
  const visible = useMemo(() => guests.filter(g => (!group || groupOf(g) === group) && (!tag || g.tags.includes(tag))), [guests, group, tag])
  const trail = useMemo(() => pair ? paths(visible, pair.from, pair.tablemates ? wedding.plan.assignment : undefined)
    .get(pair.to) ?? [] : undefined, [pair, visible, wedding.plan.assignment])
  const guest = guests.find(g => g.id === selected)
  const recipient = guests.find(g => g.id === passFor)
  const lookup = query.trim().toUpperCase()
  const destination = wedding.tables.find(t => square(t, wedding.tables) === lookup ||
    'TABLE ' + t.id === lookup || String(t.id) === lookup)
  const results = searching && lookup ? guests.filter(g => matches(g, query)) : []
  function jump() {
    if (!destination) return
    filter()
    setTable(destination.id)
    setView('map')
    setSearching(false)
    setQuery('')
    search.current?.blur()
  }
  const date = event.date ? new Date(event.date + 'T00:00:00').toLocaleDateString('en-GB',
    { day: 'numeric', month: 'long', year: 'numeric' }) : 'Wedding workspace'

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (modal || selected) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setExpanded(false)
        setSearching(true)
        search.current?.focus()
        if (document.activeElement !== search.current) requestAnimationFrame(() => search.current?.focus())
      }
      if (e.key === 'Escape') {
        search.current?.blur()
        setSearching(false)
        setQuery('')
        setMobileMenu(false)
        setPair(undefined)
        setExpanded(false)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal, selected])

  function filter(nextGroup = '', nextTag = '') {
    setPair(undefined)
    if (view === 'twists' && (nextGroup || nextTag)) setView('map')
    setGroup(nextGroup)
    setTag(nextTag)
    if (view === 'map' || view === 'twists') {
      const first = guests.find(g => (!nextGroup || groupOf(g) === nextGroup) && (!nextTag || g.tags.includes(nextTag)))
      setTable(first ? wedding.plan.assignment[first.id] : null)
    }
    setMobileMenu(false)
  }
  function open(id: string) {
    setQuery('')
    setSearching(false)
    if (!visible.some(g => g.id === id)) filter()
    setSelected(id)
    if (view === 'map') setTable(wedding.plan.assignment[id])
  }
  function show(next: Modal) {
    setModal(next)
    setMobileMenu(false)
  }
  function seatPass(id: string) {
    setPassFor(id)
    show('pass')
  }

  function trace(id?: string) {
    if (id) filter()
    const list = id ? guests : visible
    setPair(pickPair(list, id ?? list[0].id, wedding.plan.assignment))
    setSelected(undefined)
    setExpanded(false)
    setView('graph')
  }

  function rehearse(type: 'together' | 'apart') {
    if (!pair) return
    setStart({
      title: type === 'together' ? 'Together at last' : 'A little distance',
      caption: 'Preview the ripple effect of this pairing.',
      rules: [draft(type, pair.from, pair.to)],
    })
    setSession(n => n + 1)
    filter()
    setView('twists')
  }

  return (
    <main className={`workspace ${expanded ? 'expanded' : ''} ${collapsed ? 'collapsed' : ''} ${mobileMenu ? 'menu-open' : ''}`}>
      {mobileMenu && <button aria-label="Dismiss sidebar" className="scrim" onClick={() => setMobileMenu(false)}/>}
      <aside className="sidebar">
        <div className="brand">
          <img src="/favicon.svg" alt="" />Shaadi Planner
          <button className="icon desktop" title="Collapse sidebar" aria-label="Collapse sidebar" onClick={() => setCollapsed(true)}><PanelLeft /></button>
          <button className="icon mobile" aria-label="Close menu" onClick={() => setMobileMenu(false)}><X /></button>
        </div>
        <button className="event" title="Switch or import a wedding" onClick={() => show('import')}>
          <span className="avatar seal">{monogram(event.name)}</span>
          <span>{event.name}<small>{wedding.sample ? 'Fictional wedding' : date}</small></span><ChevronsUpDown />
        </button>
        <div className="filters">
          <details open>
            <summary>Guest groups<ChevronDown /></summary>
            <button aria-pressed={!group && !tag} onClick={() => filter()}>
              <Users />All guests<small>{guests.length}</small>
            </button>
            {groups.map(s => (
              <button key={s} aria-pressed={group === s} onClick={() => filter(group === s ? '' : s)}>
                <i className="dot" style={{ background: colorOf(s) }} /><span>{s}</span>
                <small>{tally.groups.get(s)}</small>
              </button>
            ))}
          </details>
          {!!tags.length && <details open>
            <summary>Tags<ChevronDown /></summary>
            {tags.map(s => (
              <button key={s} aria-pressed={tag === s} onClick={() => filter('', tag === s ? '' : s)}>
                <Hash /><span>{tagName(s)}</span><small>{tally.tags.get(s)}</small>
              </button>
            ))}
          </details>}
        </div>
        <footer>
          <button onClick={() => show('import')}><FileUp />Import guests</button>
          <button onClick={() => show('settings')}><Settings2 />Wedding settings</button>
        </footer>
      </aside>
      <header className={searching ? 'searching' : ''}>
        <button className="icon mobile" aria-label="Open menu" onClick={() => setMobileMenu(true)}><Menu /></button>
        {collapsed && <button className="icon desktop" aria-label="Open sidebar" onClick={() => setCollapsed(false)}><PanelLeft /></button>}
        <nav aria-label="Workspace views">
          {tabs.map(([id, label, Icon]) => <button key={id} className={'nav-' + id} title={label} aria-label={label} aria-pressed={view === id}
            onClick={() => {
              if (id === 'twists') { filter(); if (!session) setSession(1) }
              setView(id)
            }}>
            <Icon /><span>{label}</span></button>)}
        </nav>
        <div className="spacer" />
        <div className="search anchor" onBlur={e => {
          if (!e.currentTarget.contains(e.relatedTarget)) { setSearching(false); setQuery('') }
        }}>
          <Search />
          <input ref={search} type="search" onFocus={() => setSearching(true)}
            placeholder="Guest or square…" aria-label="Search guests" value={query} autoComplete="off"
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { if (destination) jump(); else if (results.length) open(results[0].id) } }}/>
          {!query && <kbd>{/Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>}
          {searching && query.trim() && <div className="popover results">
            {destination && <button className="person match" onClick={jump}><Grid2X2/>
              {square(destination, wedding.tables)} · Table {destination.id}<small>Show on board</small></button>}
            {results.map(g => (
              <button key={g.id} className="person match" onClick={() => open(g.id)}>
                <Avatar guest={g} sample={wedding.sample} /><span>{g.name}{g.known_as && <small>{g.known_as}</small>}</span>
                <small>{square(wedding.tables[wedding.plan.assignment[g.id] - 1], wedding.tables)} · Table {wedding.plan.assignment[g.id]}</small>
              </button>
            ))}
            {!destination && !results.length && <p>No matching guests.</p>}
          </div>}
        </div>
        <button className="primary add" aria-label="Add guest" onClick={() => show('new')}><Plus /><span>Add guest</span></button>
      </header>
      <div className="content">
        <Suspense fallback={<p className="loading">Opening view…</p>}>
        {view === 'graph' && <div className={'network-view' + (pair ? ' tracing' : '')}>
          <Graph guests={visible} sample={wedding.sample} title={event.name} trail={trail} trace={() => trace()}
            selected={selected} onOpen={open} expanded={expanded} onExpand={() => setExpanded(!expanded)} />
          {pair && <SmallWorld guests={visible} wedding={wedding} pair={pair} setPair={setPair}
            trail={trail ?? []} open={open} rehearse={rehearse} />}
        </div>}
        {view === 'list' && <GuestList wedding={wedding} visible={visible} open={open} />}
        {view === 'map' && <Seating key={wedding.plan.version} wedding={wedding} visible={visible} open={open} tableId={table} selectTable={setTable}
          title={event.name} date={event.date ? date : ''} filterName={group || (tag && '# ' + tagName(tag))} clear={() => filter()}
          expanded={expanded} expand={() => setExpanded(!expanded)}
          update={w => { onUpdate(w); setSession(0); setStart(undefined) }} />}
        {session > 0 && <div className="twist-host" hidden={view !== 'twists'}>
          <Twists key={session} wedding={wedding} guests={guests} pass={seatPass} start={start}
            onUpdate={w => { onUpdate(w); filter() }} />
        </div>}
        </Suspense>
        {view !== 'map' && (group || tag) && <button className="active-filter" onClick={() => filter()}>{group || '# ' + tagName(tag)} <X /></button>}
        {message && <div className="toast" role="status">{message}<button className="icon" aria-label="Dismiss" onClick={() => setMessage('')}><X /></button></div>}
      </div>
      {modal === 'import' && <StartScreen onOpen={onOpen} close={() => show(null)} />}
      {modal === 'settings' && <Dialog title="Wedding settings" onClose={() => show(null)}>
        <form onSubmit={e => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const name = String(data.get('name')).trim(), date = String(data.get('date'))
          if (!name) return
          localStorage.setItem('name:' + wedding.id, name)
          localStorage.setItem('date:' + wedding.id, date)
          setEvent({ name, date })
          show(null)
        }}>
          <fieldset>
            <label>Wedding name<input name="name" maxLength={42} required defaultValue={event.name} /></label>
            <label>Wedding date<input name="date" type="date" defaultValue={event.date} /></label>
            <p>These display settings are saved in this browser. The guest list stays on the local server until it restarts.</p>
          </fieldset>
          <div className="actions"><button className="primary"><Check /> Save settings</button></div>
        </form>
      </Dialog>}
      {(modal === 'edit' || modal === 'new') && <GuestForm guest={modal === 'edit' ? guest : undefined}
        wedding={wedding} guests={guests} group={group} tag={tag} close={() => show(null)}
        onSaved={(w, id) => {
          onUpdate(w)
          setSession(view === 'twists' ? session + 1 : 0)
          setStart(undefined)
          filter()
          setSelected(id)
          setTable(w.plan.assignment[id])
          show(null)
        }} />}
      {modal === 'pass' && recipient && <SeatPass wedding={wedding} guest={recipient}
        title={event.name} date={event.date ? date : ''} close={() => show(null)} />}
      {guest && !modal && <Profile key={guest.id} guest={guest} guests={guests} wedding={wedding}
        trace={() => trace(guest.id)}
        pass={() => seatPass(guest.id)}
        edit={() => show('edit')} open={open} close={() => setSelected(undefined)}
        table={() => {
          setTable(wedding.plan.assignment[guest.id])
          setExpanded(false)
          setView('map')
          setSelected(undefined)
        }} />}
    </main>
  )
}
