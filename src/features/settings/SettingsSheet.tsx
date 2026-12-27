import { useEffect, useRef, useState } from 'react'
import { closeFeedback, feedbackEnabled, openFeedback } from '../../monitoring/feedback'
import { updateSettings, useSettings } from '../../db/settings'
import type { Settings, Weekday } from '../../db/types'
import { useSheet } from '../../components/sheetStack'
import { useT, weekdayName } from '../../i18n'
import { SheetHeader } from '../../components/SheetHeader'
import { FridgeChips } from './FridgeChips'
import { TimeBudgetChips } from './TimeBudgetChips'
import { BackupSection } from './BackupSection'
import { isIos, isStandalone } from './platform'
import { ClearHistory } from '../history'
import { NutritionSettingsBlock } from '../nutrition'
import { LegalSheet, type LegalPage } from '../legal'
import { imprintReady } from '../../config/legal'
import './settings.css'

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

// Chrome fires beforeinstallprompt once, at page load: catch it at module load, long before Settings opens.
let deferredPrompt: InstallPromptEvent | null = null
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferredPrompt = e as InstallPromptEvent
})
window.addEventListener('appinstalled', () => { deferredPrompt = null })

export function SettingsButton({ onClick }: { onClick: () => void }) {
  const { t } = useT()
  return (
    <button type="button" className="gear" aria-label={t('settings.open')} onClick={onClick}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {/* Sliders: three tracks with knobs (settings, not brightness). */}
        <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h10M18 18h2" />
        <circle cx="15" cy="6" r="2" />
        <circle cx="9" cy="12" r="2" />
        <circle cx="16" cy="18" r="2" />
      </svg>
    </button>
  )
}

const FEEDBACK_TEXTS = [
  'formTitle', 'messageLabel', 'messagePlaceholder', 'emailLabel', 'emailPlaceholder', 'isRequiredLabel',
  'submitButtonLabel', 'cancelButtonLabel', 'successMessageText', 'errorEmptyMessageText', 'errorNoClientText',
  'errorTimeoutText', 'errorForbiddenText', 'errorGenericText',
] as const

/** Opens Sentry's feedback form (a native modal dialog above the sheet). Hidden when Sentry is off (no DSN in the build). */
function FeedbackSection() {
  const { t } = useT()
  useEffect(() => closeFeedback, []) // the Back gesture can close Settings while the form is open
  if (!feedbackEnabled()) return null
  const open = () => void openFeedback(Object.fromEntries(FEEDBACK_TEXTS.map((k) => [k, t(`settings.feedback.${k}`)])))
  return (
    <section className="field">
      <span>{t('settings.feedback')}</span>
      <button type="button" className="btn" onClick={open}>{t('settings.feedback.button')}</button>
    </section>
  )
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { t, plural, lang } = useT()
  const s = useSettings()
  const [persisted, setPersisted] = useState<boolean | undefined>()
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(deferredPrompt)
  const [legal, setLegal] = useState<LegalPage | null>(null)

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
    const onPrompt = () => setPrompt(deferredPrompt) // the module listener runs first and stores it
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  const dialogRef = useRef<HTMLDivElement>(null)
  useSheet(dialogRef, onClose)

  const stored = s.language ?? 'auto'
  const standalone = isStandalone()
  const install = standalone ? (
    <small>{t('settings.install.done')}</small>
  ) : prompt ? (
    <button type="button" className="btn" onClick={() => void prompt.prompt().then(() => { deferredPrompt = null; setPrompt(null) })}>{t('settings.install.button')}</button>
  ) : isIos() ? (
    <small>{t('settings.install.ios')}</small>
  ) : null
  return (
    <div className="sheet" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <SheetHeader title={t('settings.title')} titleId="settings-title" onClose={onClose} />
      {s.loaded && (
      <div className="sheet-body">
        <label className="field">
          <span>{t('settings.language')}</span>
          <select value={stored} onChange={(e) => void updateSettings({ language: e.target.value === 'auto' ? undefined : (e.target.value as 'en' | 'de') })}>
            <option value="auto">{t('settings.language.auto')}</option>
            <option value="en">{t('settings.language.en')}</option>
            <option value="de">{t('settings.language.de')}</option>
          </select>
        </label>
        <label className="field">
          <span>{t('settings.planningDay')}</span>
          <select value={s.planningDay} onChange={(e) => void updateSettings({ planningDay: Number(e.target.value) as Weekday })}>
            {([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((d) => (
              <option key={d} value={d}>{weekdayName(lang, d)}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('settings.shopWeeks')}</span>
          <select value={s.shopWeeks} onChange={(e) => void updateSettings({ shopWeeks: Number(e.target.value) as Settings['shopWeeks'] })}>
            {([1, 2, 3, 4] as const).map((n) => (
              <option key={n} value={n}>{plural('list.weeks.count', n)}</option>
            ))}
          </select>
        </label>
        <label className="field field-row">
          <span>
            {t('settings.suggestions')}
            <small>{t('settings.suggestions.hint')}</small>
          </span>
          <input type="checkbox" role="switch" checked={s.suggestionsOn} onChange={(e) => void updateSettings({ suggestionsOn: e.target.checked })} />
        </label>
        <label className="field field-row">
          <span>
            {t('settings.ai')}
            <small>{t('settings.ai.hint')}</small>
          </span>
          <input type="checkbox" role="switch" checked={s.aiOnSave !== false} onChange={(e) => void updateSettings({ aiOnSave: e.target.checked })} />
        </label>
        <section className="field">
          <span>{t('settings.budgets')}</span>
          <TimeBudgetChips />
        </section>
        <section className="field">
          <span id="fridge-label">{t('settings.fridge')}</span>
          <FridgeChips value={s.fridgeDays} labelledBy="fridge-label" />
          <small>{t(`settings.fridge.note.${s.fridgeDays}`)} {t('leftovers.disclaimer')}</small>
        </section>
        <NutritionSettingsBlock />
        <ClearHistory />
        {install && (
          <section className="field">
            <span>{t('settings.install')}</span>
            {install}
          </section>
        )}
        {persisted !== undefined && (
          <section className="field">
            <span>{t('settings.storage')}</span>
            <small>
              {t(persisted ? 'settings.storage.yes' : 'settings.storage.no')}
              {!persisted && !standalone && ` ${t('settings.storage.install')}`}
            </small>
          </section>
        )}
        <BackupSection lastBackupAt={s.lastBackupAt} />
        <FeedbackSection />
        <p className="fine">{t('settings.privacy')}</p>
        <button type="button" className="btn legal-link" onClick={() => setLegal('privacy')}>{t('legal.privacy.link')}</button>
        {imprintReady() && <button type="button" className="btn legal-link" onClick={() => setLegal('imprint')}>{t('legal.imprint.link')}</button>}
        <p className="fine">{t('settings.version', { version: __APP_VERSION__ })}</p>
      </div>
      )}
      {legal && <LegalSheet page={legal} onClose={() => setLegal(null)} />}
    </div>
  )
}
