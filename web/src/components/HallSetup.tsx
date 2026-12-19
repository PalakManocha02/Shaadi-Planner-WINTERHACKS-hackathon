import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Box, Camera, ImagePlus, Layers2, LoaderCircle, Sparkles, X } from 'lucide-react'
import { ApiError, api } from '../api'
import '../screens/hall.css'
import { HallMap } from './HallMap'
import type { HallDraft, HallSide, HallSpec, Table } from '../types'

const Hall3D = lazy(() => import('./Hall3D').then(m => ({ default: m.Hall3D })))

const STANDARD_HALL: HallSpec = { rows: 5, columns: 8, seats_per_table: 10, entrance: 'left', food: 'right', dance_floor: true }
const MAX_PHOTOS = 4
const sides: [HallSide, string][] = [['left', 'Left wall'], ['right', 'Right wall'], ['back', 'Back wall']]

/** Shrink a photo in the browser so only a small JPEG is sent; the original never leaves the device. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(file.name)) }
    img.src = url
  })
}

export function HallSetup({ hall, onChange, disabled }: {
  hall: HallSpec | null; onChange: (hall: HallSpec | null) => void; disabled?: boolean
}) {
  const [photos, setPhotos] = useState<string[]>([])
  const [reading, setReading] = useState(false)
  const [draft, setDraft] = useState<HallDraft>()
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<{ tables: Table[]; seats: number }>()
  const [previewError, setPreviewError] = useState('')
  const [spatial, setSpatial] = useState(true)
  const input = useRef<HTMLInputElement>(null)
  const custom = hall !== null

  useEffect(() => {
    if (!hall) return
    let active = true
    const timer = setTimeout(() => {
      api.previewHall(hall).then(p => { if (active) { setPreview(p); setPreviewError('') } })
        .catch(e => { if (active) setPreviewError(e instanceof ApiError ? e.message : 'The preview could not load.') })
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [hall])

  async function addPhotos(files: FileList | null) {
    if (!files) return
    setError('')
    const room = MAX_PHOTOS - photos.length
    const chosen = [...files].filter(f => f.type.startsWith('image/')).slice(0, room)
    if (files.length > room) setError(`Up to ${MAX_PHOTOS} photos; the first ${room} were added.`)
    try {
      const shrunk = await Promise.all(chosen.map(shrink))
      setPhotos(p => [...p, ...shrunk])
    } catch (e) {
      setError(`“${(e as Error).message}” couldn't be opened as a photo.`)
    }
  }

  async function read() {
    setReading(true)
    setError('')
    try {
      const d = await api.readHall(photos)
      setDraft(d)
      onChange(d.hall)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'The photos could not be read. Describe the hall below instead.')
    } finally {
      setReading(false)
    }
  }

  function set<K extends keyof HallSpec>(key: K, value: HallSpec[K]) {
    if (hall) onChange({ ...hall, [key]: value })
  }
  const unsure = (key: 'entrance' | 'food') => draft?.unsure.includes(key)
  const MapView = spatial ? Hall3D : HallMap

  return (
    <section className="card stack hall-setup" aria-labelledby="hall-title">
      <h3 id="hall-title">Hall</h3>
      <div className="segment hall-choice" role="group" aria-label="Hall">
        <button type="button" aria-pressed={!custom} disabled={disabled} onClick={() => onChange(null)}>Standard hall · 40 tables of 10</button>
        <button type="button" aria-pressed={custom} disabled={disabled} onClick={() => onChange(hall ?? STANDARD_HALL)}>My hall</button>
      </div>
      {custom && <>
        <div className="hall-photos">
          <p className="muted small">Add up to {MAX_PHOTOS} photos taken from the back of the room, facing the stage.
            Amazon Nova drafts the layout; you check every number. Photos are read once and never stored.</p>
          <div className="thumbs">
            {photos.map((src, i) => <figure key={i}>
              <img src={src} alt={`Hall photo ${i + 1}`} />
              <button type="button" className="icon" aria-label={`Remove photo ${i + 1}`}
                onClick={() => setPhotos(p => p.filter((_, j) => j !== i))}><X /></button>
            </figure>)}
            {photos.length < MAX_PHOTOS && <button type="button" className="add-photo" disabled={disabled}
              onClick={() => input.current?.click()}><ImagePlus />Add photos</button>}
          </div>
          <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Hall photos"
            onChange={e => { void addPhotos(e.target.files); e.target.value = '' }} />
          <button type="button" className="primary" disabled={!photos.length || reading || disabled} onClick={read}>
            {reading ? <><LoaderCircle className="spin" />Reading the photos…</> : <><Sparkles />Draft the layout from photos</>}
          </button>
          {error && <p className="error" role="alert">{error}</p>}
          {draft && <div className="draft-notes" role="status">
            <p><Camera /> Amazon Nova counted about <b>{draft.visible_tables} tables</b> and drafted
              {' '}{draft.hall.rows} rows × {draft.hall.columns} tables. Counts from photos are estimates: check them below.</p>
            {!!draft.notes.length && <ul>{draft.notes.map(n => <li key={n}>{n}</li>)}</ul>}
          </div>}
        </div>

        <div className="hall-fields">
          <label>Rows of tables<input type="number" min={1} max={10} value={hall.rows}
            onChange={e => set('rows', Number(e.target.value))} /></label>
          <label>Tables per row<input type="number" min={1} max={12} value={hall.columns}
            onChange={e => set('columns', Number(e.target.value))} /></label>
          <label>Seats per table<input type="number" min={4} max={12} value={hall.seats_per_table}
            onChange={e => set('seats_per_table', Number(e.target.value))} /></label>
          <label className={unsure('entrance') ? 'unsure' : ''}>Entrance
            <select value={hall.entrance} onChange={e => set('entrance', e.target.value as HallSide)}>
              {sides.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            {unsure('entrance') && <small>Not visible in the photos. Please choose.</small>}
          </label>
          <label className={unsure('food') ? 'unsure' : ''}>Food
            <select value={hall.food} onChange={e => set('food', e.target.value as HallSide)}>
              {sides.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            {unsure('food') && <small>Not visible in the photos. Please choose.</small>}
          </label>
          <label className="check"><input type="checkbox" checked={hall.dance_floor}
            onChange={e => set('dance_floor', e.target.checked)} />Dance floor in front of the stage</label>
        </div>

        <div className="hall-preview">
          <div className="preview-head">
            <span>{previewError || (preview ? `${preview.tables.length} tables · ${preview.seats} seats` : 'Preparing preview…')}</span>
            <div className="segment">
              <button type="button" aria-pressed={spatial} onClick={() => setSpatial(true)}><Box />3D</button>
              <button type="button" aria-pressed={!spatial} onClick={() => setSpatial(false)}><Layers2 />2D</button>
            </div>
          </div>
          {preview && !previewError && <div className="hall-sample">
            <Suspense fallback={<p>Opening hall…</p>}>
              <MapView tables={preview.tables} guests={[]} assignment={{}} selected={null}
                highlighted={new Set()} matches={new Set()} ages={false} onSelect={() => {}} />
            </Suspense>
          </div>}
        </div>
      </>}
    </section>
  )
}
