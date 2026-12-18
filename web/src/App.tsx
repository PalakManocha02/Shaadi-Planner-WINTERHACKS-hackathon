import { useEffect, useRef, useState } from 'react'
import { ApiError, api } from './api'
import { Workspace } from './screens/Workspace'
import { StartScreen } from './screens/StartScreen'
import type { WeddingView } from './types'

const HASH = /^#\/w\/([A-Za-z0-9_-]{10,64})$/

function currentWeddingId() {
  return window.location.hash.match(HASH)?.[1] ?? null
}

export default function App() {
  const [id, setId] = useState(currentWeddingId)
  const [wedding, setWedding] = useState<WeddingView | null>(null)
  const [lost, setLost] = useState<string | null>(null)
  const sample = useRef<Promise<WeddingView> | null>(null)

  useEffect(() => {
    function syncLink() {
      const next = currentWeddingId()
      setId(next)
      // Keep the creation response (including CSV warnings) when opening a new hall.
      setWedding((w) => w?.id === next ? w : null)
      setLost(null)
    }
    window.addEventListener('hashchange', syncLink)
    return () => window.removeEventListener('hashchange', syncLink)
  }, [])

  useEffect(() => {
    if (wedding || lost) return
    let active = true
    const load = id ? api.get(id) : (sample.current ??= api.openSample())
    load
      .then((w) => {
        if (!active) return
        if (!id) {
          sample.current = null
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
  }, [id, wedding, lost])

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

  if (wedding) return <Workspace key={wedding.id} wedding={wedding} onOpen={open} onUpdate={update} />
  if (lost) return <StartScreen onOpen={open} reason={lost} />
  return <p className="loading" role="status">Opening the wedding…</p>
}
