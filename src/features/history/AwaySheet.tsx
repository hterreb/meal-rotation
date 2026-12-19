import { useId, useRef, useState } from 'react'
import { markAway } from '../../db/week'
import { useSheet } from '../../components/sheetStack'
import { SheetHeader } from '../../components/SheetHeader'
import { useT } from '../../i18n'
import type { AwaySheetProps } from './index'

/** Mark a range of dates as away: every day in it is skipped (feature spec §5). Shows how many days were skipped. */
export function AwaySheet({ initialFrom, today, lastDay, onClose, onSaved }: AwaySheetProps) {
  const { t, plural } = useT()
  const ref = useRef<HTMLDivElement>(null)
  useSheet(ref, onClose)
  const id = useId()
  const start = initialFrom && initialFrom >= today ? initialFrom : today
  const [from, setFrom] = useState(start)
  const [to, setTo] = useState(start)
  const [count, setCount] = useState<number | undefined>()
  const [error, setError] = useState(false)
  const valid = !!from && !!to && from >= today && to >= from && (!lastDay || to <= lastDay)
  const save = async () => {
    setError(false)
    try {
      const n = await markAway(from, to)
      setCount(n)
      onSaved?.(n)
    } catch {
      setError(true)
    }
  }
  return (
    <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
      <SheetHeader
        title={t('history.away.title')}
        titleId={`${id}-t`}
        onClose={onClose}
        action={<button type="button" className="btn" disabled={!valid} onClick={() => void save()}>{t('history.save')}</button>}
      />
      <div className="sheet-body">
        <p className="fine">{t('history.away.hint')}</p>
        <label className="field">
          <span>{t('history.away.from')}</span>
          <input className="h-input" type="date" value={from} min={today} max={lastDay} onChange={(e) => { setFrom(e.target.value); setCount(undefined); if (e.target.value > to) setTo(e.target.value) }} />
        </label>
        <label className="field">
          <span>{t('history.away.to')}</span>
          <input className="h-input" type="date" value={to} min={from || today} max={lastDay} onChange={(e) => { setTo(e.target.value); setCount(undefined) }} />
        </label>
        <p role="status" className="fine">{count === undefined ? '' : count === 0 ? t('history.away.done.none') : plural('history.away.done', count)}</p>
        {error && <p role="alert" className="h-error">{t('history.error')}</p>}
      </div>
    </div>
  )
}
