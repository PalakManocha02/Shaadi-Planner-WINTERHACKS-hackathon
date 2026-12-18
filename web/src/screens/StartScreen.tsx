import { useRef, useState } from 'react'
import { ApiError, api, type ApiErrorBody } from '../api'
import { Notice } from '../components/Notice'
import type { WeddingView } from '../types'

export function StartScreen({ onOpen }: { onOpen: (w: WeddingView) => void }) {
  const [busy, setBusy] = useState<null | 'sample' | 'upload'>(null)
  const [problem, setProblem] = useState<ApiErrorBody | null>(null)
  const [dragging, setDragging] = useState(false)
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
    if (!file) return
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      setProblem({ error: `“${file.name}” isn't a CSV file. Save your guest list as CSV and try again.` })
      return
    }
    const text = await file.text()
    run('upload', () => api.upload(text))
  }

  return (
    <main className="page start">
      <header className="start-hero">
        <h1 className="script-hero">Shaadi Planner</h1>
        <p className="start-tagline">A seat for everyone, even after the last-minute call.</p>
      </header>

      <div className="start-grid">
        <section className="card stack" aria-labelledby="sample-title">
          <h2 id="sample-title" className="heading-md">Try the sample wedding</h2>
          <p>140 guests are already seated at 15 tables. Paste a family message and see who moves.</p>
          <div>
            <button type="button" className="btn btn-primary" disabled={busy !== null}
              onClick={() => run('sample', api.openSample)}>
              {busy === 'sample' ? 'Opening the hall…' : 'Open the sample wedding'}
            </button>
          </div>
        </section>

        <section className="card stack" aria-labelledby="upload-title">
          <h2 id="upload-title" className="heading-md">Or upload your guest list</h2>
          <div
            className={`dropzone${dragging ? ' is-dragging' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files[0]) }}
          >
            <p>Drop a CSV file here, up to 150 guests.</p>
            <p className="muted small">Only name and family are required.</p>
            <input ref={fileInput} type="file" accept=".csv,text/csv" className="visually-hidden"
              id="guest-file" onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = '' }} />
            <label htmlFor="guest-file" className="btn btn-secondary"
              aria-disabled={busy !== null}>
              {busy === 'upload' ? 'Seating your guests…' : 'Choose a file'}
            </label>
          </div>
          <a href="/guest_list_template.csv" download="guest_list_template.csv">
            Download the CSV template
          </a>
        </section>
      </div>

      <div aria-live="polite">
        {problem && (
          <Notice title={problem.rows ? 'Some rows need fixing' :
            problem.too_many ? 'This list is too long' : "The list didn't load"}>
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
        This is a public demo with no login. Every guest in the sample is invented.
        Please don't upload a real guest list. Weddings are deleted after 7 days.
      </p>
    </main>
  )
}
