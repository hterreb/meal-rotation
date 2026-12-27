import { useEffect, useRef, type ReactNode } from 'react'
import { useSheet } from './sheetStack'

/** Bottom action sheet. Escape or a tap on the scrim closes it; focus goes in and returns to the opener. */
export function MenuSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useSheet(ref, onClose)
  // After useSheet: it notes the focused element first, to give focus back on close.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus()
  }, [])
  return (
    <div className="menu-scrim" onClick={onClose}>
      <div className="menu-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={(e) => e.stopPropagation()}>
        <h2 className="menu-title">{title}</h2>
        {children}
      </div>
    </div>
  )
}
