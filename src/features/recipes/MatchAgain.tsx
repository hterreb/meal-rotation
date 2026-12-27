// "Match ingredients again" for a recipe with unlinked lines (nutrition spec §6). The AI runs only on this tap.
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ApiError } from '../../api/client'
import { loadOverrides, linkLine } from '../../db/links'
import type { IngredientLine } from '../../db/types'
import { useT } from '../../i18n'
import { matchAgain } from './save'

export function MatchAgain({ lines }: { lines: readonly IngredientLine[] }) {
  const { t, lang } = useT()
  const overrides = useLiveQuery(() => loadOverrides(), [])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; alert?: boolean }>()
  // A line a correction marked "not a grocery item" is not unlinked: matching leaves it alone.
  const open = !!overrides && lines.some((l) => !l.itemId && (l.itemText ?? '').trim() && !linkLine(l.itemText!, { unit: l.unit, note: l.note }, overrides).overridden)

  async function run() {
    setBusy(true)
    setMsg(undefined)
    try {
      const r = await matchAgain(lines, lang)
      setMsg({ text: r.matched ? t('recipes.matchAgain.done', { n: r.matched, total: r.tried }) : t('recipes.matchAgain.none') })
    } catch (e) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      const key = offline ? 'recipes.matchAgain.offline' : e instanceof ApiError && e.code === 'ai_quota_exhausted' ? 'recipes.matchAgain.quota' : 'recipes.matchAgain.failed'
      setMsg({ text: t(key), alert: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {open && (
        <button type="button" className="r-btn r-btn--quiet r-btn--sm" disabled={busy} onClick={() => void run()}>
          {t(busy ? 'recipes.matchAgain.busy' : 'recipes.matchAgain')}
        </button>
      )}
      {msg && <p className={msg.alert ? 'r-note r-match-msg is-alert' : 'r-note r-match-msg'} role={msg.alert ? 'alert' : 'status'}>{msg.text}</p>}
    </>
  )
}
