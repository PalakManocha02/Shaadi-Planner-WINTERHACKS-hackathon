import { sampleTitle } from '../people'
import { useRef, useState } from 'react'
import { GUEST_LIMIT } from '../seating'
import { ApiError, api, type ApiErrorBody } from '../api'
import { Notice } from '../components/Notice'
import { Dialog } from '../components/Dialog'
import { HallSetup } from '../components/HallSetup'
import { FileUp } from 'lucide-react'
import type { HallSpec, WeddingView } from '../types'

export function StartScreen({ onOpen, close, reason }: { onOpen: (w: WeddingView) => void; close?: () => void; reason?: string }) {
  const [busy, setBusy] = useState<null | 'sample' | 'upload'>(null)
  const [problem, setProblem] = useState<ApiErrorBody | null>(null)
  const [dragging, setDragging] = useState(false)
  const [hall, setHall] = useState<HallSpec | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  async function run(kind: 'sample' | 'upload', job: () => Promise<WeddingView>) {
    setBusy(kind)
    setProblem(null)
    try {
      onOpen(await job())
    } catch (e) {
      setProblem(e instanceof ApiError ? e.body : { error: 'Something went wrong. Try again.' })
    } finally {
      setBusy(null)
    }
  }

  async function loadFile(file: File | undefined) {
    if (!file || busy) return
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      setProblem({ error: `“${file.name}” isn't a CSV file. Save your guest list as CSV and try again.` })
      return
    }
    run('upload', async () => api.upload(await file.text(), hall ?? undefined))
  }

  return (
    <Dialog title="Open a wedding" busy={!!busy} onClose={close}>
      {reason && <p className="error" role="alert">{reason}</p>}
      <HallSetup hall={hall} onChange={setHall} disabled={!!busy} />
      <div className="start-grid">
        <section className="card stack" aria-labelledby="sample-title">
          <h3 id="sample-title">{sampleTitle}</h3>
          <p>Explore a fresh copy of the {GUEST_LIMIT}-guest wedding.</p>
          <div>
            <button type="button" className="quiet" disabled={busy !== null}
              onClick={() => run('sample', () => api.openSample(hall ?? undefined))}>
              {busy === 'sample' ? 'Opening the hall…' : 'Open the sample wedding'}
            </button>
          </div>
        </section>

        <section className="card stack" aria-labelledby="upload-title">
          <h3 id="upload-title">Import a guest list as a new wedding</h3>
          <div
            className={`dropzone${dragging ? ' is-dragging' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files[0]) }}
          >
            <FileUp />
            <p>Drop a CSV file here, up to {GUEST_LIMIT} guests.</p>
            <p className="muted small">Only name and family are required.</p>
            <input ref={fileInput} disabled={!!busy} type="file" accept=".csv,text/csv" hidden
              id="guest-file" onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = '' }} />
            <button className="primary" disabled={!!busy} onClick={() => fileInput.current?.click()}>
              {busy === 'upload' ? 'Seating your guests…' : 'Choose a file'}
            </button>
          </div>
          <a href="/guest_list_template.csv" download="guest_list_template.csv">
            Download the CSV template
          </a>
        </section>
      </div>

      <div aria-live="polite">
        {problem && (
          <Notice title={problem.rows ? 'Some rows need fixing' :
            problem.too_many ? 'This list is too long' : problem.clash ? "The guests don't fit this hall" : "The list didn't load"}>
            <p>{problem.too_many ? problem.error + ' Nothing was loaded.' : problem.error}</p>
            {problem.rows && (
              <ul>
                {problem.rows.slice(0, 20).map((r) => (
                  <li key={r.line}>Line {r.line}: {r.reason}</li>
                ))}
                {problem.rows.length > 20 && <li>…and {problem.rows.length - 20} more rows</li>}
              </ul>
            )}
          </Notice>
        )}
      </div>

      <p className="privacy muted small">
        Anyone with the wedding link can view and edit the guest list. The sample uses invented names.
        Please don't upload a real guest list.
      </p>
    </Dialog>
  )
}
