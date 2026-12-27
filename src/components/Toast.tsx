import { useEffect, useState, type ReactNode } from 'react'
import { useT } from '../i18n'

const TOAST_MS = 5000

/**
 * One message above the tab bar, with Undo when the change can be taken back. Returns the toast to render and the function that shows it.
 * The Week tab has its own state for the same look, because its toast follows the dock.
 */
export function useToast(): [ReactNode, (text: string, undo?: () => Promise<unknown>) => void] {
  const { t } = useT()
  const [toast, setToast] = useState<{ text: string; undo?: () => Promise<unknown> } | null>(null)
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(id)
  }, [toast])
  const onUndo = () => {
    setToast(null)
    toast?.undo?.().catch(() => setToast({ text: t('week.error') }))
  }
  return [
    toast && (
      <div className="toast toast--tab" role="status">
        <span>{toast.text}</span>
        {toast.undo && <button type="button" onClick={onUndo}>{t('week.undo')}</button>}
      </div>
    ),
    (text, undo) => setToast({ text, undo }),
  ]
}
