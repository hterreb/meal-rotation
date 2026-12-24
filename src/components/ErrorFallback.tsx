import { db, StorageError } from '../db/db'
import { APP_NAME, detectLanguage, translate } from '../i18n'

// Crash screen for the Sentry error boundary. It uses the browser language, not the settings hook:
// the crash may come from the settings store itself.
export function ErrorFallback({ error }: { error?: unknown }) {
  const lang = detectLanguage()
  const t = (key: 'error.title' | 'error.body' | 'error.reload' | 'error.storage.title' | 'error.storage.body') => translate(lang, key, { appName: APP_NAME })
  // hasFailed: a live query can report the failed open before the gate does.
  const storage = error instanceof StorageError || db.hasFailed()
  return (
    <main role="alert" style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center', gap: 12, padding: 24, textAlign: 'center', background: 'var(--enamel, #EDF1F0)', color: 'var(--ink, #1c2321)' }}>
      <h1 style={{ margin: 0, fontSize: 'calc(22rem / 17)' }}>{t(storage ? 'error.storage.title' : 'error.title')}</h1>
      <p style={{ margin: 0, maxWidth: '32ch' }}>{t(storage ? 'error.storage.body' : 'error.body')}</p>
      <button type="button" onClick={() => window.location.reload()} style={{ minHeight: 44, borderRadius: 999, border: 0, padding: '0 24px', font: 'inherit', background: 'var(--ink, #1c2321)', color: 'var(--on-ink, #fff)', cursor: 'pointer' }}>{t('error.reload')}</button>
    </main>
  )
}
