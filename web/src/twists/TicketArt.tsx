export function TicketArt({ index }: { index: number }) {
  return <span className="ticket-art" aria-hidden="true">
    <i style={{ backgroundPosition: index * 50 + '% center' }} />
  </span>
}
