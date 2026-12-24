// The List tab (spec §9): missing items by aisle, tick/add/remove in the app, Send to Bring! as the primary action.
import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ApiError } from '../../api/client'
import { EmptyState } from '../../components/EmptyState'
import { AppHeader } from '../../components/AppHeader'
import { ItemSymbol } from '../../components/ItemSymbol'
import { db } from '../../db/db'
import {
  addManualLine,
  listWeekToShow,
  markShopDone,
  moveTypedLines,
  openBringLines,
  refreshShoppingList,
  removeLine,
  setLineChecked,
  toListLines,
  useShoppingList,
} from '../../db/list'
import { formatAmount } from '../../domain/units'
import { groupByAisle } from '../../domain/shoppingList'
import { addDays } from '../../domain/rotation'
import { useT } from '../../i18n'
import { listTitle, sendWeekToBring } from './send'
import { ShopThisWeek, useCurrentWeekStart } from './ShopThisWeek'
import { CrossIcon, TickIcon, errorKey, recipeNames, useOnline } from './util'
import './list.css'

export function ListScreen({ weekStart }: { weekStart?: string }) {
  const { t, lang } = useT()
  const current = useCurrentWeekStart()
  const [showNext, setShowNext] = useState(false)
  const next = addDays(current, 7)
  // A separate list for next week (not a two-week list) gets a switch.
  const nextList = useLiveQuery(() => db.shoppingLists.get(next), [next])
  const hasNextList = !weekStart && !!nextList && !!nextList.lines.length
  const shown = useLiveQuery(() => listWeekToShow(current), [current])
  const week = weekStart ?? (showNext && hasNextList ? next : (shown ?? current))
  // No refresh before the week to show is known: this week's own list would take over from a multi-week list.
  const known = !!weekStart || shown !== undefined
  const online = useOnline()
  const list = useShoppingList(week)
  const extraItems = useLiveQuery(() => db.items.toArray(), [], [])
  const titles = useLiveQuery(async () => new Map((await db.recipes.toArray()).map((r) => [r.id, r.title])), [], new Map<string, string>())
  const [text, setText] = useState('')
  const [checking, setChecking] = useState(false)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<{ text: string; alert: boolean } | undefined>()
  const [toast, setToast] = useState<string | undefined>()

  // Keep the list in step with the plan whenever the tab opens.
  useEffect(() => {
    if (known) refreshShoppingList(week).then(moveTypedLines)
  }, [week, known])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(undefined), 3500)
    return () => clearTimeout(id)
  }, [toast])

  const lines = list?.lines ?? []
  const view = toListLines(lines, extraItems)
  const byKey = new Map(lines.map((l) => [l.key, l]))
  const groups = groupByAisle(view, lang)
  const open = lines.filter((l) => !l.checked).length
  const done = lines.length - open
  const weeks = list?.weeks ?? 1
  const weekTitle = listTitle(week, weeks, t, lang)

  const onAdd = async (e: FormEvent) => {
    e.preventDefault()
    const v = text.trim()
    if (!v) return
    setText('')
    if (!(await addManualLine(week, v))) setToast(t('list.add.exists'))
  }

  const asText = () => openBringLines(lines, extraItems, lang).join('\n')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText())
      setMessage(undefined)
      setToast(t('list.copied'))
    } catch {
      setMessage({ text: t('list.copy.failed'), alert: true })
    }
  }

  const send = async () => {
    setSending(true)
    setMessage(undefined)
    try {
      const deeplink = await sendWeekToBring(week, weekTitle, lang)
      setMessage({ text: t('list.sent'), alert: false })
      location.href = deeplink
    } catch (e) {
      // The list stays; copy as text is the way out.
      const known = e instanceof ApiError && e.code !== 'network'
      setMessage({ text: known ? t(errorKey(e)) : t('list.fallback'), alert: true })
    } finally {
      setSending(false)
    }
  }

  // Nothing ticked (the shop was ticked off in Bring!): the button marks every line as bought.
  const shopDone = async () => {
    await markShopDone(week, done === 0)
    setToast(t('list.done.toast'))
  }

  return (
    <>
      <AppHeader
        title={t('list.title')}
        sub={
          <>
            {weeks === 2 && week === current ? t('list.both') : weekTitle}
            {lines.length > 0 && ` · ${t('list.progress', { done, total: lines.length })}`}
          </>
        }
      />

      {hasNextList && (
        <div className="ls-seg" role="group" aria-label={t('list.view.label')}>
          <button type="button" aria-pressed={!showNext} onClick={() => setShowNext(false)}>
            {t('list.scope.this')}
          </button>
          <button type="button" aria-pressed={showNext} onClick={() => setShowNext(true)}>
            {t('list.scope.next')}
          </button>
        </div>
      )}

      <form className="ls-add" onSubmit={onAdd}>
        <input
          className="ls-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('list.add.placeholder')}
          aria-label={t('list.add.label')}
          enterKeyHint="done"
        />
        <button type="submit" className="ls-ghost" disabled={!text.trim()}>
          {t('list.add.button')}
        </button>
      </form>

      {list && lines.length === 0 && (
        <>
          <EmptyState message={t('list.empty')} />
          <div className="ls-actions">
            <button type="button" className="ls-btn" onClick={() => setChecking(true)}>
              {t('list.shop')}
            </button>
          </div>
        </>
      )}

      {groups.map((g) => (
        <section key={g.aisle} aria-label={g.label[lang]}>
          <h2 className="ls-group">{g.label[lang]}</h2>
          <ul className="ls-rows">
            {g.lines.map((l) => {
              const stored = byKey.get(l.key)
              if (!stored) return null
              const name = l.names[lang]
              const amount = l.amounts.map((a) => formatAmount(a, lang)).filter(Boolean).join(' + ')
              // A deleted recipe has no title: no "For ..." line with nothing after it.
              const names = recipeNames(stored.recipeIds, titles)
              const note = names ? t('list.for', { recipes: names }) : stored.origin === 'manual' ? t('list.for.manual') : ''
              return (
                <li key={l.key} className={stored.checked ? 'ls-row is-done' : 'ls-row'}>
                  <button
                    type="button"
                    className="ls-check"
                    aria-pressed={stored.checked}
                    aria-label={t(stored.checked ? 'list.untick' : 'list.tick', { name })}
                    onClick={() => setLineChecked(week, l.key, !stored.checked)}
                  >
                    <span>
                      <TickIcon />
                    </span>
                  </button>
                  <div className="ls-main">
                    <span className="ls-title">
                      <span className="ls-item-icon"><ItemSymbol itemId={l.itemId ?? l.key} name={name} size={24} /></span>
                      {amount && <span className="ls-amount">{amount}</span>}
                      {name}
                    </span>
                    {note && <span className="ls-note">{note}</span>}
                  </div>
                  <button type="button" className="ls-icon" aria-label={t('list.remove', { name })} onClick={() => removeLine(week, l.key)}>
                    <CrossIcon />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {lines.length > 0 && (
        <>
          {/* Only the primary action is pinned: at 200% text a pinned footer with every action covers half the screen. */}
          <div className="ls-actions">
            {message && (
              <p className={message.alert ? 'ls-msg is-alert' : 'ls-msg'} role={message.alert ? 'alert' : 'status'}>
                {message.text}
              </p>
            )}
            {!online && <p className="ls-msg">{t('list.offline')}</p>}
            <button type="button" className="ls-btn" disabled={sending || !online || open === 0} onClick={send}>
              {sending ? t('list.sending') : t('list.send')}
            </button>
          </div>
          <div className="ls-more">
            <div className="ls-actions-row">
              <button type="button" className="ls-ghost" disabled={open === 0} onClick={copy}>
                {t('list.copy')}
              </button>
              <button type="button" className="ls-ghost" onClick={shopDone}>
                {t(done === 0 ? 'list.mark.all' : 'list.mark.done')}
              </button>
            </div>
            <button type="button" className="ls-link" onClick={() => setChecking(true)}>
              {t('list.shop')}
            </button>
          </div>
        </>
      )}

      {toast && (
        <div className="ls-toast" role="status">
          {toast}
        </div>
      )}
      {checking && <ShopThisWeek weekStart={week} onClose={() => setChecking(false)} />}
    </>
  )
}
