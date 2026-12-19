import { useState } from 'react'
import { clearHistory } from '../../db/week'
import { useT } from '../../i18n'
import { Confirm } from '../recipes/ui'

/** Settings row: Clear history, with a confirmation step and a short confirmation text. */
export function ClearHistory() {
  const { t } = useT()
  const [asking, setAsking] = useState(false)
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null)
  const clear = async () => {
    setAsking(false)
    try {
      await clearHistory()
      setMsg({ text: t('history.clear.done') })
    } catch {
      setMsg({ text: t('history.error'), error: true })
    }
  }
  return (
    <section className="field">
      <span>{t('history.recipe.title')}</span>
      <small>{t('history.clear.hint')}</small>
      <button type="button" className="btn btn-quiet h-clear" onClick={() => { setMsg(null); setAsking(true) }}>{t('history.clear.button')}</button>
      <small role="status" className={msg?.error ? 'h-error' : undefined}>{msg?.text ?? ''}</small>
      {asking && <Confirm title={t('history.clear.title')} body={t('history.clear.body')} confirm={t('history.clear.confirm')} cancel={t('history.clear.cancel')} onCancel={() => setAsking(false)} onConfirm={() => void clear()} />}
    </section>
  )
}
