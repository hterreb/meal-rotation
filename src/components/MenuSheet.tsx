import { useEffect, useRef, type ReactNode } from 'react'
import { useSheetEscape } from './sheetStack'

/** Bottom action sheet. Escape or a tap on the scrim closes it; focus goes in and returns to the opener. */
export function MenuSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    return () => opener?.focus?.()
  }, [])
  useSheetEscape(onClose)
  return (
    <div className="menu-scrim" onClick={onClose}>
      <div className="menu-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={(e) => e.stopPropagation()}>
        <h2 className="menu-title">{title}</h2>
        {children}
      </div>
    </div>
  )
}
