import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Armchair, CalendarDays, Camera, Check, ChevronDown, ChevronsUpDown, Clapperboard, Eye, FileUp, Inbox,
  Menu, Moon, Network, PanelLeft, Plus, Search, Settings2, Snowflake, Sun, Tags, Users, UsersRound, X } from 'lucide-react'
import { Avatar } from '../components/Avatar'
import { Dialog } from '../components/Dialog'
import { SeatPass } from '../components/SeatPass'
import { SmallWorld } from '../graph/SmallWorld'
import { paths, pickPair, type Pair } from '../graph/connections'
import { circles, colorOf, groupOf, matches, monogram, sampleTitle, tagName } from '../people'
import type { Role, WeddingView } from '../types'
import { api, getViewAs, setViewAs } from '../api'
import { FamilyRequests } from '../components/Requests'
import { GuestForm, Profile } from './Profile'
import { StartScreen } from './StartScreen'
import { PlannerStart, type StartChoice } from './Welcome'
import { GuestList, Seating } from './Views'
import { draft, type Scenario } from '../twists/scenarios'
import { heaterNear, layoutOf, type Heater } from '../winter'
import { sideOf } from '../seating'
import './screens.css'
import './board.css'

const Graph = lazy(() => import('../graph/Graph').then(m => ({ default: m.Graph })))
const Twists = lazy(() => import('../twists/Twists').then(m => ({ default: m.Twists })))

const tabs = [
  ['map', 'Seating plan', Armchair], ['list', 'Guest list', UsersRound], ['graph', 'Guest graph', Network],
  ['twists', 'Plot twists', Clapperboard], ['requests', 'Requests', Inbox], ['relay', 'Photo relay', Camera],
] as const
type View = typeof tabs[number][0]
type Modal = 'import' | 'settings' | 'edit' | 'new' | 'pass' | null

function weddingInfo(w: WeddingView) {
  const name = w.sample ? sampleTitle : 'My wedding'
  return {
    name: localStorage.getItem('name:' + w.id) || name,
    date: localStorage.getItem('date:' + w.id) ?? (w.sample ? '2027-02-14' : ''),
  }
}

function ThemeSwitch({ dark, change }: { dark: boolean; change: (dark: boolean) => void }) {
  function choose(isDark: boolean) {
    const mode = isDark ? 'dark' : 'light'
    document.documentElement.dataset.theme = mode
    localStorage.setItem('shaadi-theme', mode)
    change(isDark)
  }
  return <div role="group" aria-label="Appearance" className="theme-switch">
    <button aria-pressed={!dark} onClick={() => choose(false)}><Sun/> Light</button>
    <button aria-pressed={dark} onClick={() => choose(true)}><Moon/> Dark</button>
  </div>
}

function FilterMenu({ label, choices, current, select, all, tags = false }: {
  label: string; choices: Map<string, number>; current: string; select: (value: string) => void; all: number; tags?: boolean
}) {
  const [shown, setShown] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const title = (v: string) => tags ? tagName(v) : v
  return <div className="anchor filter" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setShown(false)
  }} onKeyDown={e => {
    if (e.key === 'Escape') { setShown(false); toggle.current?.focus() }
  }}>
    <button className="quiet" ref={toggle} aria-expanded={shown} aria-label={label + (current ? ', ' + title(current) : '')}
      title={current ? title(current) : label} data-active={!!current} onClick={() => setShown(!shown)}>
      {tags ? <Tags/> : <Users/>}<span>{current ? title(current) : label}</span><ChevronDown/>
    </button>
    {shown && <div className="popover filters">
      <h3>{label}</h3>
      {['', ...choices.keys()].map(value => <button key={value} aria-pressed={current === value}
        onClick={() => { select(current === value ? '' : value); setShown(false); toggle.current?.focus() }}>
        {value && !tags && <i className="dot" style={{ background: colorOf(value) }}/>}
        <span>{value ? title(value) : tags ? 'All tags' : 'All guests'}</span>
        {current === value && <Check/>}<small>{value ? choices.get(value) : all}</small>
      </button>)}
    </div>}
  </div>
}

export function Workspace({ wedding, onOpen, onUpdate }: {
  wedding: WeddingView; onOpen: (w: WeddingView) => void; onUpdate: (w: WeddingView) => void
}) {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const [event, setEvent] = useState(() => weddingInfo(wedding))
  // Set by the Welcome screen: open this role's start screen once.
  const [startFor] = useState(() => sessionStorage.getItem('start-screen'))
  useEffect(() => { sessionStorage.removeItem('start-screen') }, [])
  const [view, setView] = useState<View>(startFor === 'bride' || startFor === 'groom' ? 'requests' : 'map')
  const [planStart, setPlanStart] = useState(startFor === 'planner')
  const shown = planStart ? null : view
  const [role, setRole] = useState<Role>(getViewAs)
  const family = role !== 'planner'
  const [expanded, setExpanded] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [shortSearch, setShortSearch] = useState(() => window.innerWidth <= 740)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [group, setGroup] = useState('')
  const [tag, setTag] = useState('')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [table, setTable] = useState<number | null>(() => startFor ? null
    : wedding.tables.find(t => Object.values(wedding.plan.assignment).includes(t.id))?.id ?? null)
  const [modal, setModal] = useState<Modal>(null)
  const [passFor, setPassFor] = useState<string>()
  const [session, setSession] = useState(0)
  // Requests from families waiting for the planner. Refreshed whenever the planner changes screen.
  const [waiting, setWaiting] = useState(0)
  useEffect(() => {
    if (role !== 'planner') return
    let live = true
    api.requests(wedding.id).then(r => { if (live) setWaiting(r.requests.filter(x => x.status === 'pending').length) })
      .catch(() => {})
    return () => { live = false }
  }, [role, view, planStart, session, wedding.id, wedding.plan.version])
  const [start, setStart] = useState<Scenario>()
  const [pair, setPair] = useState<Pair>()
  const [winter, setWinter] = useState(() => sessionStorage.getItem('seat-colors') === 'warmth')
  const [mapKey, setMapKey] = useState(0)
  /** Open the seating plan coloured by warmth, optionally with a heater placed beside one table. */
  function openWinter(near?: number) {
    sessionStorage.setItem('seat-colors', 'warmth')
    if (near !== undefined) {
      const storeKey = 'heaters-' + wedding.id
      const heaters: Heater[] = JSON.parse(sessionStorage.getItem(storeKey) ?? '[]')
      const layout = layoutOf(wedding.tables, sideOf(wedding.tables, 'near_entrance') ?? 'left')
      const spot = heaterNear(layout, near, heaters)
      if (spot) sessionStorage.setItem(storeKey, JSON.stringify([...heaters, { id: 'near' + Date.now().toString(36), ...spot }]))
    }
    setTable(near ?? null)
    setWinter(true)
    setPlanStart(false)
    setMapKey(k => k + 1)
    setPair(undefined); setGroup(''); setTag('')
    setMobileMenu(false)
    setView('map')
  }
  const [message, setMessage] = useState(wedding.warnings?.length ? 'Possible duplicates — ' + wedding.warnings.join(' · ') : '')
  const search = useRef<HTMLInputElement>(null)
  const guests = useMemo(() => wedding.guests.filter(g => g.status === 'coming'), [wedding])
  const { groups, tags } = useMemo(() => {
    const count = (values: string[]) => {
      const counts = new Map<string, number>()
      for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
      return counts
    }
    const tally = { groups: count(guests.map(groupOf)), tags: count(guests.flatMap(g => g.tags)) }
    return {
      groups: new Map([...tally.groups].sort(([a], [b]) => circles.indexOf(a) - circles.indexOf(b))),
      tags: new Map([...tally.tags].sort(([a], [b]) => Number(b === 'vip') - Number(a === 'vip') || a.localeCompare(b))),
    }
  }, [guests])
  const visible = useMemo(() => guests.filter(g => (!group || groupOf(g) === group) && (!tag || g.tags.includes(tag))), [guests, group, tag])
  const trail = useMemo(() => pair ? paths(visible, pair.from, pair.tablemates ? wedding.plan.assignment : undefined)
    .get(pair.to) ?? [] : undefined, [pair, visible, wedding.plan.assignment])
  const guest = guests.find(g => g.id === selected)
  const recipient = guests.find(g => g.id === passFor)
  const lookup = query.trim().toUpperCase()
  const destination = wedding.tables.find(t => t.id === Number(lookup.match(/^(?:TABLE\s*)?#?(\d+)$/)?.[1]))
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
    const onResize = () => {
      setShortSearch(window.innerWidth <= 740)
      if (window.innerWidth > 900) setMobileMenu(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (modal || selected) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setExpanded(false)
        setMobileMenu(false)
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
    if ((view === 'twists' || view === 'relay') && (nextGroup || nextTag)) setView('map')
    setGroup(nextGroup)
    setTag(nextTag)
    if (view === 'map' || view === 'twists' || view === 'relay') {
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

  function startWith(choice: StartChoice) {
    setPlanStart(false)
    if (choice === 'winter') return openWinter()
    if (choice === 'map' && winter) {
      sessionStorage.setItem('seat-colors', 'group')
      setWinter(false)
      setMapKey(k => k + 1)
    }
    if (choice === 'twists') {
      if (!session) setSession(1)
      // The Plot twists view loads on demand: put the cursor in the message box once it appears.
      let tries = 0
      const focus = () => {
        const box = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Family message"]')
        if (box) box.focus()
        else if (tries++ < 60) setTimeout(focus, 50)
      }
      setTimeout(focus, 0)
    }
    setView(choice === 'twists' ? 'twists' : 'map')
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
      <aside className="sidebar" aria-label="Wedding workspace">
        <div className="brand">
          <a className="brand-link" href="#/welcome" title="Back to the welcome screen"><img src="/favicon.svg" alt="" />Shaadi Planner</a>
          <button className="icon desktop" title="Collapse sidebar" aria-label="Collapse sidebar" onClick={() => setCollapsed(true)}><PanelLeft /></button>
          <button className="icon mobile" aria-label="Close menu" onClick={() => setMobileMenu(false)}><X /></button>
        </div>
        <button className="event" title={family ? undefined : 'Switch or import a wedding'} disabled={family} onClick={() => show('import')}>
          {wedding.sample ? <img src="/couple.webp" alt=""/> : <span className="avatar seal">{monogram(event.name)}</span>}
          <strong>{event.name} <ChevronsUpDown/></strong>
          <small>{event.date && <CalendarDays/>}{date}</small>
        </button>
        <label className="view-as"><span><Eye/>View as</span>
          <select value={role} onChange={async e => {
            const next = e.target.value as Role
            setViewAs(next); setRole(next); setSession(0); setSelected(undefined); show(null)
            setPlanStart(next === 'planner'); setView(next === 'planner' ? 'map' : 'requests'); setTable(null)
            try { onUpdate(await api.get(wedding.id)) }
            catch (err) { setMessage(err instanceof Error ? err.message : "That view couldn't load.") }
          }}>
            <option value="planner">Planner</option><option value="bride">Bride's side</option><option value="groom">Groom's side</option>
          </select>
        </label>
        {family && <p className="view-note">View only. Send requests to the planner from <b>Requests</b>.</p>}
        <nav aria-label="Workspace views">
          <h3>Workspace</h3>
          {tabs.map(([id, label, Icon]) => {
            if (id === 'relay' && new Set(Object.values(wedding.plan.assignment)).size < 2) return null
            if ((id === 'twists' && family) || (id === 'requests' && !family)) return null
            const tab = <button key={id} aria-pressed={shown === id && !(id === 'map' && winter)} onClick={() => {
              if (id === 'twists' || id === 'relay') filter()
              if (id === 'twists' && !session) setSession(1)
              if (id === 'map' && winter) {
                sessionStorage.setItem('seat-colors', 'group')
                setWinter(false)
                setMapKey(k => k + 1)
              }
              setMobileMenu(false)
              setPlanStart(false)
              setView(id)
            }}><Icon/>{label}{id === 'twists' && waiting > 0 && <span className="nav-count" aria-hidden="true"
              title={waiting + ' waiting'}>{waiting}</span>}</button>
            return tab
          })}
        </nav>
        <div className="side-group" role="group" aria-labelledby="season-heading">
          <h3 id="season-heading">Season</h3>
          <button aria-pressed={shown === 'map' && winter} onClick={() => openWinter()}><Snowflake/>Winter comfort</button>
        </div>
        <footer>
          {!family && <button onClick={() => show('import')}><FileUp />Import guests</button>}
          {!family && <button onClick={() => show('settings')}><Settings2 />Wedding settings</button>}
          <ThemeSwitch dark={dark} change={setDark}/>
        </footer>
      </aside>
      <header className={searching ? 'searching' : ''} inert={mobileMenu}>
        <button className="icon mobile" aria-label="Open menu" onClick={() => setMobileMenu(true)}><Menu /></button>
        {collapsed && <button className="icon desktop" aria-label="Open sidebar" onClick={() => setCollapsed(false)}><PanelLeft /></button>}
        <div className="search anchor" onBlur={e => {
          if (!e.currentTarget.contains(e.relatedTarget)) { setSearching(false); setQuery('') }
        }}>
          <Search />
          <input ref={search} type="search" onFocus={() => setSearching(true)}
            placeholder={shortSearch && !searching ? 'Search…' : 'Search guests or tables…'} aria-label="Search guests" value={query} autoComplete="off"
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { if (destination) jump(); else if (results.length) open(results[0].id) } }}/>
          {!query && <kbd>{/Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>}
          {searching && query.trim() && <div className="popover results">
            {destination && <button className="person match" onClick={jump}><Armchair/>
              Table {destination.id}<small>Show on map</small></button>}
            {results.map(g => (
              <button key={g.id} className="person match" onClick={() => open(g.id)}>
                <Avatar guest={g} sample={wedding.sample} /><span>{g.name}{g.known_as && <small>{g.known_as}</small>}</span>
                <small>Table {wedding.plan.assignment[g.id]}</small>
              </button>
            ))}
            {!destination && !results.length && <p>No matching guests.</p>}
          </div>}
        </div>
        <div className="spacer"/>
        <FilterMenu label="Guest groups" choices={groups} current={group} all={guests.length} select={g => filter(g)}/>
        {tags.size > 0 && <FilterMenu tags label="Tags" choices={tags} current={tag} all={guests.length} select={t => filter('', t)}/>}
        {!family && <button className="primary add" aria-label="Add guest" onClick={() => show('new')}><Plus /><span>Add guest</span></button>}
      </header>
      <div className="content" inert={mobileMenu}>
        <Suspense fallback={<p className="loading">Opening view…</p>}>
        {planStart && !family && <PlannerStart choose={startWith} waiting={waiting} review={() => {
          setPlanStart(false)
          if (!session) setSession(1)
          setView('twists')
          requestAnimationFrame(() => document.querySelector('.request-inbox')?.scrollIntoView({ block: 'start' }))
        }}/>}
        {shown === 'graph' && <div className={'network-view' + (pair ? ' tracing' : '')}>
          <Graph dark={dark} guests={visible} sample={wedding.sample} title={event.name} trail={trail} trace={() => trace()}
            selected={selected} onOpen={open} expanded={expanded} onExpand={() => setExpanded(!expanded)} />
          {pair && <SmallWorld guests={visible} wedding={wedding} pair={pair} setPair={setPair}
            trail={trail ?? []} open={open} rehearse={rehearse} />}
        </div>}
        {shown === 'list' && <GuestList wedding={wedding} visible={visible} open={open} />}
        {(shown === 'map' || shown === 'relay') && <Seating key={view + wedding.plan.version + '-' + mapKey} onColors={c => setWinter(c === 'warmth')} playing={view === 'relay'} endRelay={() => setView('map')} wedding={wedding} visible={visible} open={open} tableId={table} selectTable={setTable}
          title={event.name} date={event.date ? date : ''} filterName={group || (tag && '# ' + tagName(tag))} clear={() => filter()}
          expanded={expanded} expand={() => setExpanded(!expanded)}
          update={w => { onUpdate(w); setSession(0); setStart(undefined) }} readOnly={family} />}
        {shown === 'requests' && family && <div className="requests-start">
          <button className="quiet see-plan" onClick={() => setView('map')}><Armchair/>See the seating plan</button>
          <FamilyRequests key={role} weddingId={wedding.id} side={role}/>
        </div>}
        {session > 0 && <div className="twist-host" hidden={shown !== 'twists'}>
          <Twists key={session} wedding={wedding} guests={guests} pass={seatPass} start={start}
            onUpdate={w => { onUpdate(w); filter() }} warmNear={family ? undefined : openWinter} />
        </div>}
        </Suspense>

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
        edit={() => show('edit')} readOnly={family} open={open} close={() => setSelected(undefined)}
        table={() => {
          setTable(wedding.plan.assignment[guest.id])
          setExpanded(false)
          setView('map')
          setSelected(undefined)
        }} />}
    </main>
  )
}
