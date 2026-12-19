import { useRef, useState } from 'react'
import { ateOne, moveTo, setUserEatBy, throwAway, useLeftover, useRecipeTraits } from '../../db/leftovers'
import type { Place } from '../../db/types'
import { allowedMoves } from '../../domain/leftovers'
import { isoWeekday, toDateKey } from '../../domain/rotation'
import { MenuSheet } from '../../components/MenuSheet'
import { SheetHeader } from '../../components/SheetHeader'
import { useSheet } from '../../components/sheetStack'
import { formatDate, useT, weekdayName } from '../../i18n'
import { limitInfo, limitText, stateText } from './helpers'
import { PlaceTag, useTr } from './parts'
import './leftovers.css'

/** Full-screen sheet of one leftover (§5, §6, §10). Wording: "eat by", never "safe". */
export function LeftoverDetail({ leftoverId, onClose }: { leftoverId: string; onClose: () => void }) {
  const { t, lang, plural } = useT()
  const tr = useTr()
  const l = useLeftover(leftoverId)
  const recipes = useRecipeTraits()
  const ref = useRef<HTMLDivElement>(null)
  useSheet(ref, onClose)
  const [showLimit, setShowLimit] = useState(false)
  const [moving, setMoving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState<string | undefined>() // a later date waiting for its confirmation
  const today = toDateKey(new Date())

  const open = l && !l.closedAt
  const recipe = l?.recipeId ? recipes?.find((r) => r.id === l.recipeId) : undefined
  const moves = open && recipes ? allowedMoves(l, today, recipe) : []
  const day = (d: string) => formatDate(lang, d, { weekday: 'long', day: 'numeric', month: 'short' })

  const apply = async (date: string, confirmed = false) => {
    await setUserEatBy(leftoverId, date, confirmed)
    setPending(undefined)
    setEditing(false)
  }
  const onDate = (date: string) => {
    if (!date || date < today || !l?.guidanceEatBy) return
    if (date > l.guidanceEatBy) setPending(date)
    else void apply(date)
  }

  return (
    <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-labelledby="lo-detail-title">
      <SheetHeader title={l?.title ?? t('leftovers.label')} titleId="lo-detail-title" onClose={onClose} />
      <div className="sheet-body lo-detail">
        {l !== undefined && !open && <p className="lo-note">{t('leftovers.detail.gone')}</p>}
        {open && (
          <>
            <dl className="lo-facts">
              <div>
                <dt>{t('leftovers.detail.portions')}</dt>
                <dd>{plural('leftovers.portions', l.portionsLeft)}</dd>
              </div>
              <div>
                <dt>{t('leftovers.detail.place')}</dt>
                <dd><PlaceTag place={l.place} /></dd>
              </div>
              <div>
                <dt>{t('leftovers.detail.cooked')}</dt>
                <dd>{day(l.cookedOn)}</dd>
              </div>
              <div>
                <dt>{t('leftovers.detail.eatBy')}</dt>
                <dd>
                  {l.eatBy ? (
                    <button type="button" className="lo-link" aria-expanded={showLimit} aria-label={`${day(l.eatBy)}. ${t('leftovers.detail.eatBy.tap')}`} onClick={() => setShowLimit((v) => !v)}>
                      {weekdayName(lang, isoWeekday(new Date(`${l.eatBy}T00:00:00`)), 'long')}, {formatDate(lang, l.eatBy, { day: 'numeric', month: 'short' })}
                    </button>
                  ) : (
                    <button type="button" className="lo-link" aria-expanded={showLimit} onClick={() => setShowLimit((v) => !v)}>
                      {stateText(l, today, tr).lines[0]}
                    </button>
                  )}
                </dd>
              </div>
            </dl>

            {showLimit && <p className="lo-limit" role="status">{limitText(limitInfo(l), tr)}</p>}

            {l.eatBy && l.guidanceEatBy && (
              <section className="lo-yours" aria-label={t('leftovers.yourDate')}>
                {l.eatByOrigin === 'user' && l.eatBy !== l.guidanceEatBy && (
                  <p className="lo-yours-line">
                    <strong>{t('leftovers.yourDate')}</strong> {day(l.eatBy)}
                    <span className="lo-sub"> · {t('leftovers.yourDate.guidance', { day: day(l.guidanceEatBy) })}</span>
                  </p>
                )}
                {editing ? (
                  <label className="lo-field">
                    <span>{t('leftovers.yourDate')}</span>
                    <input type="date" min={today} defaultValue={l.eatBy} onChange={(e) => onDate(e.target.value)} />
                    <small>{t('leftovers.yourDate.hint')}</small>
                  </label>
                ) : (
                  <button type="button" className="lo-link" onClick={() => setEditing(true)}>{t('leftovers.yourDate.change')}</button>
                )}
                {l.eatByOrigin === 'user' && l.eatBy !== l.guidanceEatBy && (
                  <button type="button" className="lo-link" onClick={() => void apply(l.guidanceEatBy!)}>{t('leftovers.yourDate.reset')}</button>
                )}
              </section>
            )}

            <p className="lo-fixed">{t('leftovers.reheat')}</p>
            <p className="lo-fixed">{t('leftovers.doubt')}</p>
            <p className="lo-note">{t('leftovers.disclaimer')}</p>

            <div className="lo-actions lo-actions--detail">
              <button type="button" className="lo-btn" onClick={() => void ateOne(l.id).then(() => (l.portionsLeft <= 1 ? onClose() : undefined))}>{t('leftovers.ateOne')}</button>
              {moves.length > 0 && <button type="button" className="lo-btn" onClick={() => setMoving(true)}>{t('leftovers.move')}</button>}
              <button
                type="button"
                className="lo-btn lo-btn--danger"
                onClick={() => void throwAway(l.id).then(onClose)}
              >
                {t('leftovers.throw')}
              </button>
            </div>
          </>
        )}
      </div>

      {moving && open && (
        <MenuSheet title={t('leftovers.move.title', { title: l.title })} onClose={() => setMoving(false)}>
          <ul className="menu-list">
            {moves.map((pl: Place) => (
              <li key={pl}>
                <button type="button" className="menu-item" onClick={() => void moveTo(l.id, pl, today).then(() => setMoving(false))}>
                  <span className="menu-label">{t(`leftovers.move.${pl}`)}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="menu-cancel" onClick={() => setMoving(false)}>{t('leftovers.menu.cancel')}</button>
        </MenuSheet>
      )}

      {pending && open && l.guidanceEatBy && (
        <MenuSheet title={t('leftovers.yourDate')} onClose={() => setPending(undefined)}>
          <p className="lo-note">{t('leftovers.yourDate.confirm', { day: day(l.guidanceEatBy) })}</p>
          <div className="lo-actions">
            <button type="button" className="lo-btn lo-btn--solid" onClick={() => void apply(pending, true)}>{t('leftovers.yourDate.keep')}</button>
            <button type="button" className="lo-btn" onClick={() => setPending(undefined)}>{t('leftovers.menu.cancel')}</button>
          </div>
        </MenuSheet>
      )}
    </div>
  )
}
