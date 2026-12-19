import { ArrowRight, ArrowLeftRight, X } from 'lucide-react'
import { useState } from 'react'
import { api, ApiError } from '../api'
import { address } from '../seating'
import type { Guest, Preview, WeddingView } from '../types'
import { Dialog } from './Dialog'

export function useSwap(wedding: WeddingView, update: (w: WeddingView) => void, select: (id: number | null) => void) {
  const [source, setSource] = useState<Guest>()
  const [candidate, setCandidate] = useState<Preview>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [stale, setStale] = useState(false)
  const { plan, tables } = wedding
  const where = (id: number) => address(id, tables)
  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { await action() }
    catch (e) {
      setStale(e instanceof ApiError && e.status === 409)
      setError(e instanceof Error ? e.message : 'Could not change tables.')
    } finally { setBusy(false) }
  }
  function cancel() {
    setSource(undefined)
    setCandidate(undefined)
    setError('')
  }
  function pick(guest: Guest) {
    if (busy) return
    if (!source) {
      setSource(guest)
      setError('')
    } else void run(async () => setCandidate(await api.swap(wedding, source.id, guest.id)))
  }
  const problem = error && <div role="alert" className="error">{error}
    {stale && <button className="quiet" onClick={() => location.reload()}>Reload wedding</button>}
  </div>
  const banner = <>
    {source && <div className="swap-hint" role="status"><ArrowLeftRight/>
      <span><b>{source.name} · {where(plan.assignment[source.id])}</b> Choose another table, then use the swap button beside a guest.</span>
      <button className="icon" disabled={busy} aria-label="Cancel swap" onClick={cancel}><X/></button>
    </div>}
    {!candidate && problem}
    {candidate && <Dialog title="Review table swap" onClose={cancel} busy={busy}>
      {candidate.wedding.plan.moves.map(m => <p className="swap-row" key={m.guest_id}>
        <b>{m.name}</b>{where(m.from_table)}<ArrowRight/>{where(m.to_table)}</p>)}
      <p>Everyone else stays at their table. Reissue both seat passes after the swap.</p>
      {problem}
      <div className="actions">
        <button className="quiet" disabled={busy} onClick={cancel}>Cancel</button>
        <button className="primary" disabled={busy || stale} onClick={() => run(async () => {
          const saved = await api.apply(wedding, candidate.token)
          update(saved)
          cancel()
        })}>Confirm swap</button>
      </div>
    </Dialog>}
  </>
  const undo = plan.swapped && !source && <button className="quiet" disabled={busy} onClick={() => run(async () => {
    const restored = await api.undo(wedding)
    select(plan.moves[0].from_table)
    update(restored)
  })}>Undo swap</button>
  return { source, pick, banner, undo }
}
