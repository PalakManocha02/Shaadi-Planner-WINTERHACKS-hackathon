import { ChessBishop, ChessKing, ChessKnight, ChessQueen, ChessRook } from 'lucide-react'
import { colorOf, groupOf } from '../people'
import { ageColors } from '../seating'
import type { Guest } from '../types'

export const pieces = [ChessRook, ChessKnight, ChessBishop, ChessQueen, ChessKing, ChessBishop, ChessKnight, ChessRook]
export const pieceNames = ['Rook', 'Knight', 'Bishop', 'Queen', 'King', 'Bishop', 'Knight', 'Rook']

export function seatColor(guest: Guest | undefined, ages: boolean) {
  return !guest ? ageColors.free : ages ? ageColors[guest.age_group] : colorOf(groupOf(guest))
}
