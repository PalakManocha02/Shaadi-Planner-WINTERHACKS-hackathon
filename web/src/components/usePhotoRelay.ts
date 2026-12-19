import { useState } from 'react'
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

export function usePhotoRelay(wedding: WeddingView, count: number) {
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
  function save(next: Round) {
    setRound(next)
    try { localStorage.setItem(key, JSON.stringify(next)) }
    catch { setTemporary(true) }
  }
  function advance(complete: boolean) {
    const completed = complete ? [...done, current] : done
    for (let i = 1; i <= total; i++) {
      const next = (current + i) % total
      if (!completed.includes(next)) return save({ ...round, done: completed, current: next })
    }
    save({ ...round, done: completed })
  }
  return {
    available: occupied.length > 1, total, done, finished, temporary,
    pair: finished ? [] : [order[current], order[(current + 1) % order.length]],
    index: (current + offset) % count,
    begin: () => save(round),
    complete: () => advance(true), skip: () => advance(false),
    restart: () => save(deal(occupied, count)),
    undo: () => save({ ...round, done: done.slice(0, -1), current: done[done.length - 1] }),
  }
}
