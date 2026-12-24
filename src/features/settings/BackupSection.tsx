import { useEffect, useRef, useState } from 'react'
import { BackupError, createBackup, readBackup, restoreBackup, type Backup } from '../../db/backup'
import { updateSettings } from '../../db/settings'
import { useSheet } from '../../components/sheetStack'
import { formatDate, useT, type TextKey } from '../../i18n'
import { Confirm } from '../recipes/ui'
import { isIos, isStandalone } from './platform'

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }

/** 'saved', 'cancelled', or 'tapAgain': the share sheet needs a fresh tap after a long preparation. */
async function deliver(file: File): Promise<'saved' | 'cancelled' | 'tapAgain'> {
  // An installed app on iOS has no download manager: the share sheet is the way to Files.
  if (isIos() && isStandalone() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'saved'
    } catch (e) {
      const name = (e as Error).name
      if (name === 'AbortError') return 'cancelled'
      if (name === 'NotAllowedError') return 'tapAgain'
      throw e
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'saved'
}

/** Shown after a restore. Every way out reloads, so no screen keeps state of the old data. */
function Restored() {
  const { t } = useT()
  const ref = useRef<HTMLDivElement>(null)
  const ok = useRef<HTMLButtonElement>(null)
  const reload = () => window.location.reload()
  useEffect(() => ok.current?.focus(), [])
  useSheet(ref, reload)
  return (
    <div className="r-scrim" ref={ref} role="alertdialog" aria-modal="true" aria-label={t('settings.backup.done.title')}>
      <div className="r-dialog">
        <h3>{t('settings.backup.done.title')}</h3>
        <p>{t('settings.backup.done.body')}</p>
        <div className="r-dialog-actions">
          <button type="button" className="r-btn" onClick={reload} ref={ok}>{t('settings.backup.done.ok')}</button>
        </div>
      </div>
    </div>
  )
}

export function BackupSection({ lastBackupAt }: { lastBackupAt?: number }) {
  const { t, plural, lang } = useT()
  const [msg, setMsg] = useState<{ key: TextKey; error?: boolean } | null>(null)
  const [pending, setPending] = useState<Backup | null>(null)
  const [restored, setRestored] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const ready = useRef<File | null>(null)

  // One action at a time. The buttons stay enabled, so keyboard focus is not lost.
  const run = async (action: () => Promise<void>, failed: TextKey) => {
    if (busy.current) return
    busy.current = true
    try {
      await action()
    } catch (e) {
      setMsg({ key: e instanceof BackupError ? `settings.backup.error.${e.problem}` : failed, error: true })
    } finally {
      busy.current = false
    }
  }

  const save = () =>
    run(async () => {
      let file = ready.current
      ready.current = null
      if (!file) {
        setMsg({ key: 'settings.backup.busy' })
        file = await createBackup()
        // A backup that cannot be restored is worse than none: check it now, while the data is still here.
        await readBackup(file).catch((cause: unknown) => { throw new Error('backup check', { cause }) })
      }
      const result = await deliver(file)
      if (result === 'saved') await updateSettings({ lastBackupAt: Date.now() })
      if (result === 'tapAgain') ready.current = file
      setMsg(result === 'cancelled' ? null : { key: result === 'saved' ? 'settings.backup.saved' : 'settings.backup.ready' })
    }, 'settings.backup.saveFailed')

  const pick = (file: File) =>
    run(async () => {
      setMsg({ key: 'settings.backup.busy' })
      setPending(await readBackup(file))
      setMsg(null)
    }, 'settings.backup.error.damaged')

  const restore = (backup: Backup) => {
    setPending(null)
    void run(async () => {
      setMsg({ key: 'settings.backup.busy' })
      await restoreBackup(backup)
      setMsg(null)
      setRestored(true)
    }, 'settings.backup.error.failed')
  }

  // The dialogs sit outside the section, so they do not take its heading font.
  return (
    <>
    <section className="field" aria-labelledby="backup-label">
      <span id="backup-label">{t('settings.backup')}</span>
      <small>{t('settings.backup.hint')}</small>
      <small>{t('settings.backup.last', { date: lastBackupAt ? formatDate(lang, new Date(lastBackupAt), DATE) : t('settings.backup.never') })}</small>
      <div className="backup-actions">
        <button type="button" className="btn" onClick={() => void save()}>{t('settings.backup.save')}</button>
        <button type="button" className="btn btn-quiet backup-restore" onClick={() => { setMsg(null); input.current?.click() }}>{t('settings.backup.restore')}</button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // the same file can be picked again
          if (file) void pick(file)
        }}
      />
      <small role="status" className={msg?.error ? 'backup-error' : undefined}>{msg ? t(msg.key) : ''}</small>
    </section>
      {pending && (
        <Confirm
          title={t('settings.backup.confirm.title')}
          body={t('settings.backup.confirm.body', { date: formatDate(lang, new Date(pending.date), DATE), recipes: plural('settings.backup.recipes', pending.recipeCount) })}
          confirm={t('settings.backup.confirm.ok')}
          cancel={t('settings.backup.confirm.cancel')}
          onCancel={() => setPending(null)}
          onConfirm={() => restore(pending)}
        />
      )}
      {restored && <Restored />}
    </>
  )
}
