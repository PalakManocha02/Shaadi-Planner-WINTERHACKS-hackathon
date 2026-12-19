import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Dialog({ title, children, onClose, busy = false, side = false }: {
  title: string; children: ReactNode; onClose?: () => void; busy?: boolean; side?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} className={side ? 'drawer' : ''} aria-label={title}
      onCancel={e => { e.preventDefault(); if (!busy) onClose?.() }}
      onClick={e => { if (!busy && e.target === e.currentTarget) onClose?.() }}>
      <div className="dialog-body">
        <div className="dialog-heading">
          <h2>{title}</h2>
          {onClose && <button type="button" className="icon" aria-label="Close" disabled={busy} onClick={onClose}><X /></button>}
        </div>
        {children}
      </div>
    </dialog>
  )
}
