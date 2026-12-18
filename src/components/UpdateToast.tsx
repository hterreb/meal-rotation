import { useRegisterSW } from 'virtual:pwa-register/react'
import { useT } from '../i18n'

// Prompt-mode update: the new service worker waits until the user taps Reload, so it never reloads mid-drag.
export function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true })
  const { t } = useT()
  if (!needRefresh) return null
  return (
    <div className="update-toast" role="status" aria-live="polite">
      <span>{t('app.update.ready')}</span>
      <button type="button" onClick={() => void updateServiceWorker(true)}>{t('app.update.reload')}</button>
      <button type="button" className="update-toast__x" aria-label={t('app.update.dismiss')} onClick={() => setNeedRefresh(false)}>×</button>
    </div>
  )
}
