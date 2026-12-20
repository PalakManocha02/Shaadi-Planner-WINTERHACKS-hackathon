import { ArrowRight, Armchair, ClipboardList, Flower2, Inbox, MessageCircle, Snowflake, Sparkles } from 'lucide-react'
import { sampleTitle } from '../people'
import type { Role } from '../types'
import './welcome.css'

const ROLES: { role: Role; title: string; line: string; Icon: typeof Sparkles }[] = [
  { role: 'planner', title: 'Planner', line: 'Plan the seating, read family messages and keep everyone warm.', Icon: ClipboardList },
  { role: 'bride', title: "Bride's side", line: "See where the bride's family sits and send requests to the planner.", Icon: Flower2 },
  { role: 'groom', title: "Groom's side", line: "See where the groom's family sits and send requests to the planner.", Icon: Sparkles },
]

export function Welcome({ choose, busy, error }: { choose: (role: Role) => void; busy: Role | null; error?: string }) {
  return <main className="welcome">
    <div className="welcome-inner">
      <img className="welcome-art" src="/couple.webp" alt="Illustrated bride and groom"/>
      <p className="welcome-brand"><img src="/favicon.svg" alt=""/>Shaadi Planner</p>
      <h1>{sampleTitle}</h1>
      <p className="welcome-line">Seat every guest happily, and keep them warm this winter.</p>
      <h2>Who are you?</h2>
      <div className="welcome-cards">
        {ROLES.map(({ role, title, line, Icon }) => <button key={role} className="welcome-card" disabled={!!busy}
          onClick={() => choose(role)}>
          <Icon className="welcome-icon"/>
          <span><b>{title}</b><small>{line}</small></span>
          <ArrowRight className="welcome-go"/>
        </button>)}
      </div>
      {busy && <p role="status" className="welcome-note">Opening the wedding…</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <p className="welcome-note">Sample wedding with invented guests. No login needed.</p>
    </div>
  </main>
}

export type StartChoice = 'twists' | 'winter' | 'map'

export function PlannerStart({ choose, waiting = 0, review }: {
  choose: (c: StartChoice) => void; waiting?: number; review?: () => void
}) {
  const cards: { id: StartChoice; title: string; line: string; Icon: typeof Sparkles }[] = [
    { id: 'twists', title: 'Read a family message', line: 'Turn a WhatsApp-style message into seating changes you approve.', Icon: MessageCircle },
    { id: 'winter', title: 'Check winter comfort', line: 'See cold tables and place heaters for elders and infants.', Icon: Snowflake },
    { id: 'map', title: 'See the seating plan', line: 'Every guest at every table in the hall.', Icon: Armchair },
  ]
  return <section className="welcome start">
    <div className="welcome-inner">
      <h1>What would you like to do?</h1>
      {waiting > 0 && review && <div className="waiting-requests" role="status">
        <Inbox/><span><b>{waiting} {waiting === 1 ? 'request' : 'requests'} from families {waiting === 1 ? 'is' : 'are'} waiting.</b>
          <small>Review one to see the new seating before you approve it, or decline it.</small></span>
        <button className="primary" onClick={review}>Review requests<ArrowRight/></button>
      </div>}
      <div className="welcome-cards">
        {cards.map(({ id, title, line, Icon }) => <button key={id} className="welcome-card" onClick={() => choose(id)}>
          <Icon className="welcome-icon"/>
          <span><b>{title}</b><small>{line}</small></span>
          <ArrowRight className="welcome-go"/>
        </button>)}
      </div>
    </div>
  </section>
}
