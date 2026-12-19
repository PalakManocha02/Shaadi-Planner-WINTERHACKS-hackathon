import { address } from '../seating'
import type { Table } from '../types'
import type { usePhotoRelay } from './usePhotoRelay'
import { ArrowRight, Camera, Check, PartyPopper, RotateCcw, Shuffle, Undo2, X } from 'lucide-react'

const prompts = [
  ['Baraat freeze', 'Freeze halfway through your best baraat dance move. Bonus points for a flying dupatta.'],
  ['The big reveal', 'One side whispers a secret. The other reacts like the wedding date just changed.'],
  ['Album cover', 'Form a band for one photo. Strike the pose for your debut album.'],
  ['Chai break', 'Toast with imaginary cups of chai. Pinkies up.'],
  ['Two halves', 'Make half a heart with each group. Line them up for one photo.'],
  ['Dhol duel', 'One group plays air dhol. The other group becomes the dance floor.'],
  ['Paparazzi', 'One group poses like stars. The other plays the press with imaginary cameras.'],
  ['Copy paste', 'Pick a pose. Have someone from the other table mirror it exactly.'],
  ['Wedding weather', 'One group makes it rain confetti with their fingers. The other celebrates underneath.'],
  ['Movie poster', 'Pose for the most dramatic wedding comedy of the year. Give it a title.'],
  ['The invisible rope', 'Play tug of war with an invisible rope. Capture the winning moment.'],
  ['Big entrance', 'Frame a grand entrance with two raised arms. Someone else takes the spotlight.'],
  ['The lost joota', 'Pretend the groom’s shoe just vanished. Everyone points at a different suspect.'],
  ['Family portrait', 'Pose like an old formal portrait. Exactly one person gets to smile.'],
  ['Standing ovation', 'One group takes a bow. The other gives them a round of applause.'],
]

export const CHALLENGES = prompts.length

export function PhotoRelay({ relay, close, tables }: { tables: Table[]; relay: ReturnType<typeof usePhotoRelay>; close: () => void }) {
  const { done, total, finished, pair } = relay
  const challenge = prompts[relay.index]
  return <section className="photo-relay" aria-label="Photo relay">
    <div className="relay-head">
      <Camera/><h2>Photo relay</h2>
      <button className="icon" aria-label="Close relay" onClick={close}><X/></button>
    </div>
    <p>Invite volunteers from both tables for a photo. No uploads, just a shot on your own camera.</p>
    <div aria-live="polite">
      <div className="film" key={done.length + '-' + pair[0]}>
        {finished ? <><PartyPopper/><h2>That’s a wrap!</h2><p>Every occupied table took a turn.</p></> :
          <><small>TABLES {pair[0]} &amp; {pair[1]}</small>
            <div className="relay-pair">{address(pair[0], tables)}<ArrowRight/>{address(pair[1], tables)}</div>
            <h2>{challenge[0]}</h2><p>{challenge[1]}</p></>}
      </div>
      <div className="relay-score">{done.length} of {total} photos</div>
      <progress value={done.length} max={total} aria-label="Photo challenges completed"/>
    </div>
    {finished ? <button className="primary full" onClick={relay.restart}><Shuffle/>New round</button> :
      <button className="primary full" onClick={relay.complete}><Check/>Got the shot</button>}
    <div className="relay-controls">
      {done.length > 0 && <button onClick={relay.undo}><Undo2/>Undo</button>}
      {total - done.length > 1 && <button onClick={relay.skip}><RotateCcw/>Skip for now</button>}
    </div>
    <p>{relay.temporary ? 'Progress lasts until you leave this view.' : 'Progress saved in this browser.'}</p>
  </section>
}
