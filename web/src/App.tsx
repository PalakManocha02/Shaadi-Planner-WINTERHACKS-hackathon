import { useEffect, useState } from 'react'
import { ApiError, api } from './api'
import { Notice } from './components/Notice'
import { HallScreen } from './screens/HallScreen'
import { StartScreen } from './screens/StartScreen'
import './screens/screens.css'
import type { WeddingView } from './types'

const HASH = /^#\/w\/([A-Za-z0-9_-]{10,64})$/

function currentWeddingId() {
  return window.location.hash.match(HASH)?.[1] ?? null
}

export default function App() {
  const [id, setId] = useState(currentWeddingId)
  const [wedding, setWedding] = useState<WeddingView | null>(null)
  const [lost, setLost] = useState<string | null>(null)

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
    if (!id || wedding) return
    let active = true
    api.get(id)
      .then((w) => { if (active) setWedding(w) })
      .catch((e) => {
        if (!active) return
        setLost(e instanceof ApiError ? e.message : 'Something went wrong. Try again.')
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
        setId(null)
      })
    return () => { active = false }
  }, [id, wedding])

  function open(w: WeddingView) {
    if (currentWeddingId()) return
    setWedding(w)
    setLost(null)
    window.location.hash = `/w/${w.id}`
  }

  function startOver() {
    window.location.hash = ''
  }

  if (wedding) return <HallScreen wedding={wedding} warnings={wedding.warnings ?? []} onStartOver={startOver} />
  if (id) return <p className="loading" role="status">Opening the hall…</p>
  return (
    <>
      {lost && (
        <div className="page">
          <Notice title="That wedding couldn't be opened"><p>{lost}</p></Notice>
        </div>
      )}
      <StartScreen onOpen={open} />
    </>
  )
}
