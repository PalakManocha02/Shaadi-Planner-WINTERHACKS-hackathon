import { useEffect, useState } from 'react'
import { Check, CircleDashed, Inbox, RefreshCw, Send, X } from 'lucide-react'
import { api } from '../api'
import type { FamilyRequest, Role } from '../types'
import { SIDE_NAMES } from '../seating'
import { VoiceInput } from './VoiceInput'

const STATUS = {
  pending: { label: 'Pending', icon: CircleDashed },
  approved: { label: 'Approved', icon: Check },
  declined: { label: 'Declined', icon: X },
} as const

export function StatusChip({ status }: { status: FamilyRequest['status'] }) {
  const { label, icon: Icon } = STATUS[status]
  return <span className={'request-status ' + status}><Icon/>{label}</span>
}

function useRequests(weddingId: string) {
  const [requests, setRequests] = useState<FamilyRequest[] | null>(null)
  const [error, setError] = useState('')
  async function refresh() {
    try { setRequests((await api.requests(weddingId)).requests); setError('') }
    catch (e) { setError(e instanceof Error ? e.message : "Requests couldn't load.") }
  }
  useEffect(() => {
    let live = true
    api.requests(weddingId).then(r => { if (live) setRequests(r.requests) })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : "Requests couldn't load.") })
    return () => { live = false }
  }, [weddingId])
  return { requests, setRequests, error, setError, refresh }
}

/** A family's page: send a request to the planner and follow its status. Shows this side's requests only. */
export function FamilyRequests({ weddingId, side }: { weddingId: string; side: Exclude<Role, 'planner'> }) {
  const { requests, setRequests, error, setError, refresh } = useRequests(weddingId)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  return <section className="requests-view">
    <div className="view-heading"><div>
      <h1>Requests</h1>
      <p className="stats">{SIDE_NAMES[side]} · Only the planner can approve a request or change the seating.</p>
    </div></div>
    <form className="request-box" onSubmit={async e => {
      e.preventDefault()
      if (!text.trim() || busy) return
      setBusy(true)
      try { setRequests((await api.sendRequest(weddingId, text)).requests); setText(''); setError('') }
      catch (err) { setError(err instanceof Error ? err.message : "The request wasn't sent. Try again.") }
      finally { setBusy(false) }
    }}>
      <label htmlFor="family-request"><Send/>Send a request</label>
      <textarea id="family-request" rows={3} maxLength={1000} value={text} placeholder="Nani would like to sit near the entrance."
        onChange={e => setText(e.target.value)}/>
      <div className="request-actions">
        <small>{text.length}/1000 · The planner reviews every request.</small>
        <VoiceInput disabled={busy} onText={spoken => setText(t => ((t.trim() ? t.trim() + ' ' : '') + spoken).slice(0, 1000))}/>
        <button className="primary" disabled={!text.trim() || busy}>{busy ? 'Sending…' : 'Send request'}</button>
      </div>
    </form>
    {error && <p className="request-error" role="alert">{error}</p>}
    <div className="request-list-head"><h2>Your requests</h2>
      <button className="quiet" onClick={refresh}><RefreshCw/>Refresh</button></div>
    {requests === null ? <p>Loading…</p> : requests.length === 0 ? <p className="muted">No requests yet.</p> :
      <ul className="request-list">{[...requests].reverse().map(r => <li key={r.id}>
        <p>{r.text}</p><StatusChip status={r.status}/>
      </li>)}</ul>}
  </section>
}

/** The planner's inbox inside Plot twists: review a request in the normal flow, or decline it. */
export function RequestInbox({ weddingId, reviewing, review }: {
  weddingId: string; reviewing?: string; review: (r: FamilyRequest) => void
}) {
  const { requests, setRequests, error, setError, refresh } = useRequests(weddingId)
  const pending = (requests ?? []).filter(r => r.status === 'pending')
  const done = (requests ?? []).filter(r => r.status !== 'pending').slice(-4).reverse()
  return <section className="request-inbox" aria-label="Requests from families">
    <div className="request-list-head"><h2><Inbox/>Requests from families <span>{pending.length}</span></h2>
      <button className="quiet" onClick={refresh}><RefreshCw/>Refresh</button></div>
    {error && <p className="request-error" role="alert">{error}</p>}
    {requests !== null && !requests.length && <p className="muted">No requests yet. Families send them from their own view.</p>}
    <ul className="request-list">
      {pending.map(r => <li key={r.id} className={reviewing === r.id ? 'reviewing' : ''}>
        <span className="request-side">{SIDE_NAMES[r.side]}</span>
        <p>{r.text}</p>
        <div className="request-buttons">
          <button className="primary" onClick={() => review(r)}>{reviewing === r.id ? 'Reviewing' : 'Review'}</button>
          <button className="quiet" onClick={async () => {
            try { setRequests((await api.declineRequest(weddingId, r.id)).requests) }
            catch (e) { setError(e instanceof Error ? e.message : "That request couldn't be declined.") }
          }}>Decline</button>
        </div>
      </li>)}
      {done.map(r => <li key={r.id} className="done">
        <span className="request-side">{SIDE_NAMES[r.side]}</span><p>{r.text}</p><StatusChip status={r.status}/>
      </li>)}
    </ul>
  </section>
}
