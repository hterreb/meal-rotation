import { useEffect, useRef, useState } from 'react'
import { updateSettings, useSettings } from '../../db/settings'
import type { Weekday } from '../../db/types'
import { useSheet } from '../../components/sheetStack'
import { useT, weekdayName } from '../../i18n'
import { TimeBudgetChips } from './TimeBudgetChips'
import { LegalSheet, type LegalPage } from '../legal'
import { imprintReady } from '../../config/legal'
import './settings.css'

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches

export function SettingsButton({ onClick }: { onClick: () => void }) {
  const { t } = useT()
  return (
    <button type="button" className="gear" aria-label={t('settings.open')} onClick={onClick}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
      </svg>
    </button>
  )
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { t, lang } = useT()
  const s = useSettings()
  const [persisted, setPersisted] = useState<boolean | undefined>()
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null)
  const [legal, setLegal] = useState<LegalPage | null>(null)

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setPrompt(e as InstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  const dialogRef = useRef<HTMLDivElement>(null)
  useSheet(dialogRef, onClose)

  const stored = s.language ?? 'auto'
  return (
    <div className="sheet" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <header className="sheet-head">
        <h2 id="settings-title" className="sheet-title">{t('settings.title')}</h2>
        <button type="button" className="sheet-close" onClick={onClose}>{t('settings.close')}</button>
      </header>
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
        <label className="field field-row">
          <span>
            {t('settings.suggestions')}
            <small>{t('settings.suggestions.hint')}</small>
          </span>
          <input type="checkbox" role="switch" checked={s.suggestionsOn} onChange={(e) => void updateSettings({ suggestionsOn: e.target.checked })} />
        </label>
        <section className="field">
          <span>{t('settings.budgets')}</span>
          <TimeBudgetChips />
        </section>
        <section className="field">
          <span>{t('settings.install')}</span>
          {isStandalone() ? (
            <small>{t('settings.install.done')}</small>
          ) : prompt ? (
            <button type="button" className="btn" onClick={() => void prompt.prompt().then(() => setPrompt(null))}>{t('settings.install.button')}</button>
          ) : isIos() ? (
            <small>{t('settings.install.ios')}</small>
          ) : null}
        </section>
        {persisted !== undefined && (
          <section className="field">
            <span>{t('settings.storage')}</span>
            <small>{t(persisted ? 'settings.storage.yes' : 'settings.storage.no')}</small>
          </section>
        )}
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
