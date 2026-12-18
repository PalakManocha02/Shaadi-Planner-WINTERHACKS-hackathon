import type { ReactNode } from 'react'

/** Problems are solid maroon with a clear heading; red never signals an error. */
export function Notice({ kind = 'problem', title, children }: {
  kind?: 'problem' | 'info'
  title: string
  children?: ReactNode
}) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'problem' ? 'alert' : 'status'}>
      <h3>{title}</h3>
      {children}
    </div>
  )
}
