import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Clapperboard, Dice5, History, LoaderCircle,
  Flame, MessageCircle, Plus, RotateCcw, ShieldCheck, Undo2 } from 'lucide-react'
import { VoiceInput } from '../components/VoiceInput'
import { capacity, SIDE_NAMES } from '../seating'
import { api, ApiError } from '../api'
import { RequestInbox } from '../components/Requests'
import type { Guest, MessageReading, Preview, WeddingView } from '../types'
import { Holds, RulesEditor } from './Editor'
import { Ripple } from './Ripple'
import { TicketArt } from './TicketArt'
import { activeRules, complete, describe, draft, fromMessage, stories, toRule, type Scenario } from './scenarios'
import './twists.css'

const example = 'Chachaji’s family of 6 isn’t coming. Mehra ji ke saath 5 log aur aa rahe hain. Keep the Sharmas away from the Vermas.'

interface Props {
  wedding: WeddingView
  guests: Guest[]
  onUpdate: (w: WeddingView) => void
  pass: (id: string) => void
  start?: Scenario
  /** Open the Warmth view with a heater placed near this table. Nobody is re-seated. */
  warmNear?: (table: number) => void
}

export function Twists({ wedding: w, guests, onUpdate, pass, start, warmNear }: Props) {
  const [scene, setScene] = useState<Scenario | undefined>(start)
  const [receipt, setReceipt] = useState(false)
  const [held, setHeld] = useState<string[]>([])
  const [release, setRelease] = useState<string[]>([])
  const [takes, setTakes] = useState<Preview[]>([])
  const [current, setCurrent] = useState(0)
  const [text, setText] = useState('')
  const [reviewing, setReviewing] = useState<{ id: string; side: 'bride' | 'groom' }>()
  const [inboxKey, setInboxKey] = useState(0)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [heaterTable, setHeaterTable] = useState<number | null>(null)
  const [short, setShort] = useState(0)
  const [stale, setStale] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [notice, setNotice] = useState('')
  const [nothing, setNothing] = useState<MessageReading | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const result = useRef<HTMLDivElement>(null)
  const sorted = useMemo(() => [...guests].sort((a,b) => a.name.localeCompare(b.name)), [guests])
  const cards = useMemo(() => guests.length ? stories(w, guests) : [], [w, guests])
  const live = activeRules(w)
  const take = takes[current]
  const requests = scene?.rules.filter(r => r.enabled) ?? []
  const ready = (requests.length > 0 || release.length > 0) && requests.every(complete)
  const showingReceipt = receipt && w.previous_assignment

  function resetTakes() {
    setTakes([])
    setCurrent(0)
    setError('')
    setShort(0)
  }

  function open(next?: Scenario, summary = false) {
    resetTakes()
    setRelease([])
    setHeld([])
    setConfirm(false)
    setReceipt(summary)
    setScene(next)
    setNotice('')
    root.current?.scrollTo(0, 0)
  }

  async function run(label: string, job: () => Promise<void>) {
    setBusy(label)
    setError('')
    setShort(0)
    try { await job() }
    catch (e) {
      setError(e instanceof Error ? e.message : 'Could not complete the request.')
      setHeaterTable(e instanceof ApiError && e.body.clash?.kind === 'access_away' ? e.body.clash.heater_table ?? null : null)
      if (e instanceof ApiError && e.body.clash?.kind === 'seats_short') setShort(e.body.clash.seats_short ?? 0)
      if (e instanceof ApiError && e.status === 409) setStale(true)
      if (e instanceof ApiError && e.status === 410) setTakes([])
    } finally { setBusy('') }
  }

  function preview(locks: string[], nextRequests = requests) {
    void run('Finding seats…', async () => {
      const next = await api.preview(w, nextRequests.map(r => toRule(r, w.guests)), locks, release)
      setHeld(locks)
      setTakes(takes.length ? [takes[0], next] : [next])
      setCurrent(takes.length ? 1 : 0)
      requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'start' }))
    })
  }

  const additions = requests.filter(r => r.type === 'add')
  const fit = additions.length === 1 && short > 0 ? additions[0].count - short : 0
  const alert = (error || stale) && <div role="alert" className="error">
    {error || 'The live wedding changed.'} {error && heaterTable && warmNear && <button className="quiet" onClick={() => warmNear(heaterTable)}>
      <Flame/>Add a heater near Table {heaterTable}</button>} {stale && <button className="quiet" onClick={() => location.reload()}>Reload wedding</button>}
    {scene && fit > 0 && <button className="quiet" onClick={() => {
      const rules = scene.rules.map(r => r === additions[0] ? { ...r, count: fit } : r)
      setScene({ ...scene, rules })
      preview(held, rules.filter(r => r.enabled))
    }}>Try with {fit} extra {fit === 1 ? 'guest' : 'guests'}</button>}
  </div>
  const progress = <><LoaderCircle className="spinner"/>{busy}</>
  if (w.previous_assignment === undefined) return <div className="twists">
    <p>This server is running an earlier version of Shaadi Planner. Open the updated local app to rehearse seating changes.</p>
  </div>

  return <div className="twists" ref={root}>
    <div className="twist-inner">
      {!scene && !showingReceipt && <>
        <div className="twist-heading">
          <div><h1>Plot twists</h1>
            <p>Rehearse a last-minute change. You decide what goes live.</p></div>
          <div className="twist-tools">
            {w.previous_assignment && <button className="quiet" onClick={() => open(undefined, true)}><History/>Last change</button>}
            {guests.length > 0 && <button className="primary" onClick={() => open({
              title: 'Your rehearsal', caption: 'Build your own seating requests.', rules: [draft('together')],
            })}><Plus/>Custom twist</button>}
          </div>
        </div>
        {notice && <p className="restored" role="status"><Check/>{notice}</p>}
        <RequestInbox key={inboxKey} weddingId={w.id} reviewing={reviewing?.id} review={r => {
          setText(r.text); setReviewing({ id: r.id, side: r.side }); setError(''); setNothing(null)
          root.current?.querySelector('textarea')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        }}/>
        {cards.length > 0 ? <>
          <div className="deck-label"><span><Clapperboard/> Pick a scene</span>
            <button onClick={() => open(cards[Math.floor(Math.random() * cards.length)])}><Dice5/>Surprise me</button>
          </div>
          <div className="tickets">{cards.slice(0,3).map((s,i) =>
            <button className={'ticket print-' + i} key={s.title} onClick={() => open(s)}>
              <span className="print-no">SCENE 0{i+1}<i/> <ArrowUpRight/></span>
              <TicketArt index={i}/>
              <strong>{s.title}</strong><span className="stub">{s.caption}</span>
            </button>)}</div>
          <div className="producers">
            <div className="message-box">
              <h2><MessageCircle/>From the family chat</h2>
              <p>Try short English or Hinglish requests, one per sentence.</p>
              {reviewing && <p className="reviewing-note">Reviewing a request from the {SIDE_NAMES[reviewing.side].toLowerCase()}.
                {' '}Applying the plan marks it approved.
                <button className="quiet" onClick={() => setReviewing(undefined)}>Stop reviewing</button></p>}
              <textarea aria-label="Family message" rows={3} maxLength={1000} value={text}
                placeholder={w.sample ? 'Riya and Nani together. Add 2 to Mehra.' : guests[0].name + ' near the entrance.'}
                onChange={e => { setText(e.target.value); setError(''); setNothing(null) }}/>
              <div className="voice-row">
                <VoiceInput label="Dictate by voice" disabled={!!busy}
                  onText={spoken => { setText(t => ((t.trim() ? t.trim() + ' ' : '') + spoken).slice(0, 1000)); setError(''); setNothing(null) }}/>
              </div>
              {alert}
              {nothing && <div className="no-change" role="status">
                <p><strong>I didn't find a seating change here.</strong> Nothing was changed.</p>
                {readBy(nothing) && <p className="read-by">{readBy(nothing)}</p>}
                {!!nothing.not_handled?.length && <NotHandledList items={nothing.not_handled}/>}
                {!!nothing.examples?.length && <>
                  <p>Try a message like one of these:</p>
                  <ul className="examples">{nothing.examples.map(x => <li key={x}>
                    <button className="quiet" onClick={() => { setText(x); setNothing(null) }}>“{x}”</button>
                  </li>)}</ul>
                </>}
              </div>}
              <div className="message-actions">
                <button onClick={() => setText(cards[0].rules.length === 3 ? example :
                  guests[0].name + ' near the entrance. Add 2 to ' + guests[0].family + '.')}>Try an example</button>
                <button className="quiet" disabled={!text.trim() || !!busy} onClick={() => run('Reading…', async () => {
                  const reading = await api.interpret(w, text)
                  if (reading.unreadable) throw new Error((reading.error ?? "I couldn't read this message.") + ' Nothing was changed.')
                  if (!reading.drafts.length) { setNothing(reading); return }
                  open({ title: 'Family chat', caption: 'Check each request. Answer any questions, and uncheck anything you want to skip.',
                    rules: reading.drafts.map(fromMessage), notHandled: reading.not_handled, readBy: readBy(reading) })
                })}>{busy ? progress : <>Review requests<ArrowRight/></>}</button>
              </div>
            </div>
            <div className="house">
              <h2><ShieldCheck/>House rules</h2>
              <p>Plan {w.plan.version} · {guests.length} seated · {capacity(w.tables) - guests.length} seats left</p>
              {live.length ? <><ul>{live.map(r => <li key={r.id}>{describe(r, w.guests)}</li>)}</ul>
                <button onClick={() => open({ title: 'House rules', caption: 'Uncheck any rules you want to release.', rules: [] })}>
                  Manage rules<ArrowRight/></button></> :
                <p>Approved seating requests stay in force for future changes. Protected seats last one rehearsal.</p>}
            </div>
          </div>
        </> : <p>Everyone has cancelled. Undo the last change or add a guest to start again.</p>}
      </>}
      {(scene || showingReceipt) && <>
        <button className="back-deck" disabled={!!busy} onClick={() => open()}><ArrowLeft/>All plot twists</button>
        <div className="twist-heading">
          <div><h1>{showingReceipt ? 'Seating updated' : scene?.title}</h1>
            <p>{showingReceipt ? 'Plan ' + w.plan.version + ' is live. Open a seat pass to give a guest their directions.' : scene?.caption}</p></div>
          <span className={'state-label' + (showingReceipt ? ' saved' : '')}>{showingReceipt ? 'Live plan' : 'Rehearsal only'}</span>
        </div>
        {showingReceipt ? <div className="studio">
          <div className="review-panel">
            <h2><Check/>Approved changes</h2>
            {w.rules.filter(r => w.plan.rules_applied.includes(r.id) || w.plan.released.includes(r.id))
              .map(r => <p key={r.id}>{w.plan.released.includes(r.id) && 'Released · '}{describe(r, w.guests)}</p>)}
            {!!w.plan.protected.length && <p>{w.plan.protected.length} {w.plan.protected.length === 1 ? 'seat' : 'seats'} protected for this change.</p>}
            <div className="undo-section">
              {confirm ? <>
                <p>Restore the previous roster, seating and rules? Any new seat passes will be out of date.</p>
                <button className="quiet" disabled={!!busy} onClick={() => setConfirm(false)}>Keep plan</button>
                <button className="primary" disabled={!!busy || stale} onClick={() => run('Restoring…', async () => {
                  const restored = await api.undo(w)
                  onUpdate(restored)
                  open()
                  setNotice('Previous guests, tables and rules restored.')
                })}>{busy ? progress : 'Restore plan'}</button>
              </> : <button className="quiet" onClick={() => setConfirm(true)}><Undo2/>Undo change</button>}
              {alert}
            </div>
          </div>
          <div className="projection"><Ripple wedding={w} pass={pass}/></div>
        </div> : scene && <div className="studio">
          <div className="review-panel">
            {scene.readBy && <p className="read-by">{scene.readBy}</p>}
            {!!scene.notHandled?.length && <NotHandledList items={scene.notHandled}/>}
            <fieldset disabled={!!busy}>
              <RulesEditor guests={sorted} wedding={w} rules={scene.rules}
                change={rules => { resetTakes(); setScene({ ...scene, rules }) }}
                release={release} setRelease={ids => { resetTakes(); setRelease(ids) }}/>
              <Holds guests={sorted} wedding={w} held={held} setHeld={ids => {
                resetTakes(); setHeld(ids)
              }}/>
            </fieldset>
            {!ready && <p>Complete or uncheck unfinished requests. Include at least one change.</p>}
          </div>
          <div ref={result} className="projection">
            {!take && <div className="preview-action">
              <button className="primary full" disabled={!!busy || !ready || stale}
                onClick={() => preview(held)}>{busy ? progress : <>Preview changes<ArrowRight/></>}</button>
              {alert}
            </div>}
            {take && <>
              <div className="take-bar">
                {takes.length > 1 && <div className="segment">{takes.map((t,i) =>
                  <button key={t.token} disabled={!!busy} aria-pressed={i === current} onClick={() => {
                    setCurrent(i); setHeld(t.wedding.plan.protected); setError('')
                  }}>Take {i ? 'B' : 'A'} · {t.wedding.plan.moves.length} moved</button>)}</div>}
                <button className="icon" aria-label="Run again" title="Run again" disabled={!!busy || stale}
                  onClick={() => preview(held)}><RotateCcw/></button>
                <button className="primary" disabled={!!busy || stale} onClick={() => run('Applying…', async () => {
                  const updated = await api.apply(w, take.token, reviewing?.id)
                  setReviewing(undefined); setInboxKey(k => k + 1)
                  onUpdate(updated)
                  open(undefined, true)
                  setText('')
                })}>{busy ? progress : <><Check/>Apply this plan</>}</button>
              </div>
              {alert}
              {take.wedding.plan.moves.length > 0 && <p className="protect-tip">Select a name to trace their move. Use the lock to keep their seat and compare another take.</p>}
            </>}
            {!take && <p className="protect-tip"><RotateCcw/>Your live plan stays untouched until you apply a preview.</p>}
            <Ripple key={take?.token ?? 'live'} wedding={take?.wedding ?? { ...w, previous_assignment: null,
              plan: { ...w.plan, protected: held } }} protect={take && !busy && !stale ? id => preview([...held, id]) : undefined}/>
          </div>
        </div>}
      </>}
    </div>
  </div>
}

function NotHandledList({ items }: { items: { source: string; reason: string }[] }) {
  return <div className="not-handled">
    <h3>Not handled</h3>
    <ul>{items.map(n => <li key={n.source}><span className="quote">“{n.source}”</span> {n.reason}</li>)}</ul>
  </div>
}

function readBy(r: MessageReading) {
  if (r.reader === 'bedrock') return 'Read by Amazon Nova on AWS Bedrock. You approve every rule before anything moves.'
  if (r.fallback) return r.fallback
  return r.reader === 'phrasebook' ? 'Read offline by the phrasebook.' : ''
}
