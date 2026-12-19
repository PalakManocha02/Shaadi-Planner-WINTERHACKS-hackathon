import { useEffect, useState } from 'react'
import type { WeddingView } from '../types'

type Round = { order: number[]; done: number[]; current: number; offset: number }

function deal(occupied: number[], count: number): Round {
  const order = [...occupied]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const item = order[i]
    order[i] = order[j]
    order[j] = item
  }
  return { order, done: [], current: 0, offset: Math.floor(Math.random() * count) }
}

export function usePhotoRelay(wedding: WeddingView, count: number, playing: boolean) {
  const key = 'photo-relay:' + wedding.id
  const occupied = [...new Set(Object.values(wedding.plan.assignment))].sort((a,b) => a - b)
  const [round, setRound] = useState<Round>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (saved && [...saved.order].sort((a,b) => a - b).join() === occupied.join()) return saved
    } catch { /* Missing browser storage just makes this round temporary. */ }
    return deal(occupied, count)
  })
  const [temporary, setTemporary] = useState(false)
  const { order, done, current, offset } = round
  // Each table hosts once and passes the challenge to the next table in a
  // shuffled circle. Two tables only need a single joint challenge.
  const total = order.length === 2 ? 1 : order.length
  const finished = done.length === total
  useEffect(() => {
    if (!playing) return
    try { localStorage.setItem(key, JSON.stringify(round)) }
    catch {
      // Only a failed write can tell us storage is unavailable or full.
      // oxlint-disable-next-line react/set-state-in-effect
      setTemporary(true)
    }
  }, [playing, key, round])
  function advance(complete: boolean) {
    const completed = complete ? [...done, current] : done
    for (let i = 1; i <= total; i++) {
      const next = (current + i) % total
      if (!completed.includes(next)) return setRound({ ...round, done: completed, current: next })
    }
    setRound({ ...round, done: completed })
  }
  return {
    total, done, finished, temporary,
    pair: finished ? [] : [order[current], order[(current + 1) % order.length]],
    index: (current + offset) % count,
    complete: () => advance(true), skip: () => advance(false),
    restart: () => setRound(deal(occupied, count)),
    undo: () => setRound({ ...round, done: done.slice(0, -1), current: done[done.length - 1] }),
  }
}
