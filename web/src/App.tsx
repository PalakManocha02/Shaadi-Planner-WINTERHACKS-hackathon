import { useEffect, useState } from 'react'
import { ApiError, api } from './api'
import { Notice } from './components/Notice'
import { HallScreen } from './screens/HallScreen'
import { StartScreen } from './screens/StartScreen'
import './screens/screens.css'
import type { WeddingView } from './types'

const HASH = /^#\/w\/([A-Za-z0-9_-]{10,64})$/

export default function App() {
  const [wedding, setWedding] = useState<WeddingView | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [loading, setLoading] = useState(() => HASH.test(window.location.hash))
  const [lost, setLost] = useState<string | null>(null)

  // A wedding's link is its only key (there is no login).
  useEffect(() => {
    const m = window.location.hash.match(HASH)
    if (!m) return
    api.get(m[1])
      .then(setWedding)
      .catch((e) => {
        setLost(e instanceof ApiError ? e.message : 'Something went wrong. Try again.')
        window.location.hash = ''
      })
      .finally(() => setLoading(false))
  }, [])

  function open(w: WeddingView) {
    setWedding(w)
    setWarnings(w.warnings ?? [])
    setLost(null)
    window.location.hash = `/w/${w.id}`
  }

  function startOver() {
    setWedding(null)
    setWarnings([])
    window.location.hash = ''
  }

  if (loading) return <p className="loading" role="status">Opening the hall…</p>
  if (wedding) return <HallScreen wedding={wedding} warnings={warnings} onStartOver={startOver} />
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
