import { useEffect, useRef, useState } from 'react'
import { ApiError, api, setViewAs } from './api'
import { Welcome } from './screens/Welcome'
import { Workspace } from './screens/Workspace'
import { StartScreen } from './screens/StartScreen'
import type { Role, WeddingView } from './types'

const HASH = /^#\/w\/([A-Za-z0-9_-]{10,64})$/

const onWelcome = () => window.location.hash === '#/welcome'

function currentWeddingId() {
  return window.location.hash.match(HASH)?.[1] ?? null
}

export default function App() {
  const [id, setId] = useState(currentWeddingId)
  const [welcome, setWelcome] = useState(onWelcome)
  const [choosing, setChoosing] = useState<Role | null>(null)
  const [welcomeError, setWelcomeError] = useState('')
  const [wedding, setWedding] = useState<WeddingView | null>(null)
  const [lost, setLost] = useState<string | null>(null)
  const sample = useRef<Promise<WeddingView> | null>(null)

  useEffect(() => {
    function syncLink() {
      const next = currentWeddingId()
      setWelcome(onWelcome())
      setId(next)
      // Keep the creation response (including CSV warnings) when opening a new hall.
      setWedding((w) => w?.id === next ? w : null)
      setLost(null)
    }
    window.addEventListener('hashchange', syncLink)
    return () => window.removeEventListener('hashchange', syncLink)
  }, [])

  useEffect(() => {
    if (wedding || lost || welcome) return
    let active = true
    const load = id ? api.get(id) : (sample.current ??= api.openSample())
    load
      .then((w) => {
        if (!active) return
        if (!id) {
          sample.current = null
          sessionStorage.setItem('sample-wedding', w.id)
          window.history.replaceState(null, '', '#/w/' + w.id)
          setId(w.id)
        }
        setWedding(w)
      })
      .catch((e) => {
        if (!active) return
        setLost(e instanceof ApiError ? e.message : 'Something went wrong. Try again.')
      })
    return () => { active = false }
  }, [id, wedding, lost, welcome])

  /** A role from the Welcome screen: open a fresh sample in that role's start screen. Back returns to Welcome. */
  function choose(role: Role) {
    setChoosing(role)
    setWelcomeError('')
    setViewAs('planner')
    // Reuse this browser session's sample, so requests sent as a family are there for the planner.
    const kept = sessionStorage.getItem('sample-wedding')
    const sample = kept ? api.get(kept).catch(() => api.openSample()) : api.openSample()
    sample.then(async planned => {
      sessionStorage.setItem('sample-wedding', planned.id)
      setViewAs(role)
      const w = role === 'planner' ? planned : await api.get(planned.id)
      sessionStorage.setItem('start-screen', role)
      setWelcome(false)
      open(w)
    }).catch(e => setWelcomeError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.'))
      .finally(() => setChoosing(null))
  }

  function open(w: WeddingView) {
    setWedding(w)
    setLost(null)
    setId(w.id)
    window.location.hash = `/w/${w.id}`
  }

  function update(next: WeddingView) {
    // A seating change may finish after the planner navigates to another wedding.
    if (currentWeddingId() === next.id) setWedding(next)
  }

  if (welcome) return <Welcome choose={choose} busy={choosing} error={welcomeError}/>
  if (wedding) return <Workspace key={wedding.id} wedding={wedding} onOpen={open} onUpdate={update} />
  if (lost) return <StartScreen onOpen={open} reason={lost} />
  return <p className="loading" role="status">Opening the wedding…</p>
}
