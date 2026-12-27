// Ingredient link: shows the linked item (or "Not linked") and a picker to correct it (spec §6, §7).
// A correction is remembered and applies to every recipe with the same ingredient text.
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { setLinkOverride } from '../../db/links'
import type { MatchContext } from '../../domain/match'
import { CATALOG } from '../../domain/catalog'
import { tokenize } from '../../domain/match'
import { useT } from '../../i18n'
import { Sheet } from './ui'

const CATALOG_NAMES = new Map<string, string[]>(CATALOG.map((c) => [c.id, [c.name.en, c.name.de]]))
/** A catalog item's names in both languages; none for an own item. */
export const catalogNames = (id: string): readonly string[] => CATALOG_NAMES.get(id) ?? []

/** Display name of an item id (catalog in the UI language, or an own item). */
export function useItemNames(): (id: string | undefined) => string | undefined {
  const { lang } = useT()
  const own = useLiveQuery(() => db.items.toArray(), [])
  return useMemo(() => {
    const names = new Map<string, string>(CATALOG.map((c) => [c.id, c.name[lang]]))
    for (const i of own ?? []) names.set(i.id, i.name)
    return (id) => (id ? names.get(id) : undefined)
  }, [lang, own])
}

export function LinkButton({ text, context, itemId, name }: { text: string; context?: MatchContext; itemId?: string; name?: string }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  if (!text.trim()) return null
  const linked = itemId ? (name ?? itemId) : t('recipes.match.none')
  return (
    <>
      <button type="button" className="r-link r-linkbtn" aria-label={t('recipes.match.change', { item: linked, line: text })} onClick={() => setOpen(true)}>
        {linked}
      </button>
      {open ? <LinkPicker text={text} context={context} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

function LinkPicker({ text, context, onClose }: { text: string; context?: MatchContext; onClose: () => void }) {
  const { t, lang } = useT()
  const [q, setQ] = useState('')
  const own = useLiveQuery(() => db.items.toArray(), [])
  const options = useMemo(() => {
    const all = [...CATALOG.map((c) => ({ id: c.id, name: c.name[lang], hay: [c.name.en, c.name.de, ...c.synonyms] })), ...(own ?? []).map((i) => ({ id: i.id, name: i.name, hay: [i.name, ...i.synonyms] }))]
    const needle = tokenize(q).join(' ')
    const hits = needle ? all.filter((o) => o.hay.some((h) => tokenize(h).join(' ').includes(needle))) : all
    return hits.slice(0, 40)
  }, [q, own, lang])

  async function pick(itemId: string | null) {
    await setLinkOverride(text, itemId, context)
    onClose()
  }

  return (
    <Sheet title={t('recipes.match.title')} onClose={onClose} compact>
      <p className="r-hint">“{text}”. {t('recipes.match.hint')}</p>
      <input className="r-input" type="search" autoFocus aria-label={t('recipes.match.search')} placeholder={t('recipes.match.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="r-picklist">
        <li><button type="button" className="r-pick" onClick={() => void pick(null)}>{t('recipes.match.notGrocery')}</button></li>
        {options.map((o) => <li key={o.id}><button type="button" className="r-pick" onClick={() => void pick(o.id)}>{o.name}</button></li>)}
        {options.length === 0 ? <li className="r-hint">{t('recipes.match.empty')}</li> : null}
      </ul>
    </Sheet>
  )
}
