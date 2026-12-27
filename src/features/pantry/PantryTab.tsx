import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { addItem, removeItem, seedStaples, setItemState } from '../../db/pantry'
import { useT } from '../../i18n'
import { EmptyState } from '../../components/EmptyState'
import { AppHeader } from '../../components/AppHeader'
import { ItemSymbol } from '../../components/ItemSymbol'
import { useToast } from '../../components/Toast'
import { LEGAL } from '../../config/legal'
import { aisleLabel, aisleOrder, hasExactName, searchEntries, type PantryEntry } from './search'
import { useItemEntries } from './useItemEntries'
import { useOnline } from './useOnline'
import { CameraIcon, CheckIcon, CloseIcon, PlusIcon } from './icons'
import { PantryScanSheet } from './PantryScanSheet'
import type { PantryState } from '../../db/types'
import './pantry.css'

interface RowProps {
  entry: PantryEntry
  state?: PantryState
  onToggle: () => void
  onRemove: () => void
}

/** Only an item that is out can go: the way to lose it is one tap further than the switch. */
function RemoveButton({ name, onRemove }: { name: string; onRemove: () => void }) {
  const { t } = useT()
  return (
    <button type="button" className="p-remove" aria-label={t('pantry.remove', { name })} onClick={onRemove}>
      <span><CloseIcon /></span>
    </button>
  )
}

function Row({ entry, state, onToggle, onRemove }: RowProps) {
  const { t } = useT()
  const tracked = state !== undefined
  const label = tracked
    ? t('pantry.row', { name: entry.name, state: t(state === 'out' ? 'pantry.out' : 'pantry.in') })
    : t('pantry.row.add', { name: entry.name })
  return (
    <li className="p-row-item">
      <button
        type="button"
        className={state === 'out' ? 'p-row is-out' : 'p-row'}
        role={tracked ? 'switch' : undefined}
        aria-checked={tracked ? state === 'in stock' : undefined}
        aria-label={label}
        onClick={onToggle}
      >
        <span className={`p-check ${!tracked ? 'is-add' : state === 'in stock' ? 'is-on' : 'is-off'}`}>
          {!tracked ? <PlusIcon /> : state === 'in stock' ? <CheckIcon /> : null}
        </span>
        <span className="p-row-icon"><ItemSymbol itemId={entry.id} name={entry.name} /></span>
        <span className="p-row-main">
          <span className="p-row-title">{entry.name}</span>
        </span>
        <span className="p-row-end">{!tracked ? t('pantry.notAdded') : t(state === 'out' ? 'pantry.out' : 'pantry.in')}</span>
      </button>
      {state === 'out' && <RemoveButton name={entry.name} onRemove={onRemove} />}
    </li>
  )
}

function Tile({ entry, state, onToggle, onRemove, fromScan }: RowProps & { fromScan?: boolean }) {
  const { t } = useT()
  const out = state === 'out'
  return (
    <li className="p-tile-item">
      <button
        type="button"
        className={out ? 'p-tile is-out' : 'p-tile'}
        role="switch"
        aria-checked={state === 'in stock'}
        aria-label={t('pantry.row', { name: entry.name, state: t(out ? 'pantry.out' : 'pantry.in') })}
        onClick={onToggle}
      >
        <span className="p-tile-icon"><ItemSymbol itemId={entry.id} name={entry.name} /></span>
        <span className="p-tile-name">{entry.name}</span>
        {fromScan && <span className="p-tile-sub" aria-hidden="true">{t('pantry.fromScan')}</span>}
        {out ? (
          <span className="p-tile-state" aria-hidden="true">{t('pantry.out')}</span>
        ) : (
          <span className="p-check is-on p-tile-tick" aria-hidden="true"><CheckIcon /></span>
        )}
      </button>
      {out && <RemoveButton name={entry.name} onRemove={onRemove} />}
    </li>
  )
}

// Spec §10 "growing the set": opens the user's mail app; nothing is sent without them.
function SuggestSymbol({ name }: { name: string }) {
  const { t } = useT()
  const subject = encodeURIComponent(t('pantry.suggest.subject', { name }))
  return <p className="p-note p-suggest"><a href={`mailto:${LEGAL.email}?subject=${subject}`}>{t('pantry.suggest')}</a></p>
}

export function PantryTab() {
  const { t, lang } = useT()
  const entries = useItemEntries()
  const rows = useLiveQuery(() => db.pantryItems.toArray(), [])
  const [query, setQuery] = useState('')
  const [scanning, setScanning] = useState(false)
  const online = useOnline()
  const [toast, showToast] = useToast()

  const stateById = useMemo(() => new Map((rows ?? []).map((r) => [r.itemId, r.state])), [rows])
  const scanned = useMemo(() => new Set((rows ?? []).filter((r) => r.source === 'scan').map((r) => r.itemId)), [rows])
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries])

  const toggle = (id: string) => {
    const s = stateById.get(id)
    return s === undefined ? addItem(id) : setItemState(id, s === 'out' ? 'in stock' : 'out')
  }
  const remove = async (e: PantryEntry) => showToast(t('pantry.removed', { name: e.name }), await removeItem(e.id))

  const q = query.trim()
  const results = q ? searchEntries(entries, q) : []

  // Out items on top, then in-stock items grouped by aisle.
  const tracked = (rows ?? []).map((r) => byId.get(r.itemId)).filter((e): e is PantryEntry => !!e)
  const byName = (a: PantryEntry, b: PantryEntry) => a.name.localeCompare(b.name, lang)
  const out = tracked.filter((e) => stateById.get(e.id) === 'out').sort(byName)
  const groups = new Map<string, PantryEntry[]>()
  for (const e of tracked) {
    if (stateById.get(e.id) !== 'in stock') continue
    groups.set(e.aisle, [...(groups.get(e.aisle) ?? []), e])
  }
  const aisles = [...groups.keys()].sort((a, b) => aisleOrder(a) - aisleOrder(b))

  return (
    <>
      <AppHeader
        title={t('pantry.title')}
        action={
          <button type="button" className="p-btn p-btn--quiet p-btn--small" disabled={!online} onClick={() => setScanning(true)}>
            <CameraIcon />
            {t('pantry.scan')}
          </button>
        }
      />
      {!online && <p className="p-note">{t('pantry.offline')}</p>}

      <div className="p-search">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t('pantry.search.label')}
          placeholder={t('pantry.search.placeholder')}
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="none"
        />
      </div>

      {q ? (
        <>
          {results.length === 0 && !hasExactName(entries, q) && <p className="p-note">{t('pantry.noMatch')}</p>}
          <ul className="p-list">
            {results.map((e) => (
              <Row key={e.id} entry={e} state={stateById.get(e.id)} onToggle={() => void toggle(e.id)} onRemove={() => void remove(e)} />
            ))}
            {!hasExactName(entries, q) && (
              <li>
                <button
                  type="button"
                  className="p-row"
                  onClick={() => {
                    void addItem(q).then(() => setQuery(''))
                  }}
                >
                  <span className="p-check is-add"><PlusIcon /></span>
                  <span className="p-row-main"><span className="p-row-title">{t('pantry.add', { name: q })}</span></span>
                </button>
              </li>
            )}
          </ul>
          {!hasExactName(entries, q) && <SuggestSymbol name={q} />}
        </>
      ) : rows === undefined ? null : tracked.length === 0 ? (
        <>
          <EmptyState message={t('pantry.empty')} />
          <p style={{ textAlign: 'center' }}>
            <button type="button" className="p-btn" onClick={() => void seedStaples()}>{t('pantry.addStaples')}</button>
          </p>
        </>
      ) : (
        <>
          {out.length > 0 && (
            <section className="p-group" aria-label={t('pantry.group.out')}>
              <h2>{t('pantry.group.out')}</h2>
              <ul className="p-grid">
                {out.map((e) => <Tile key={e.id} entry={e} fromScan={scanned.has(e.id)} state="out" onToggle={() => void toggle(e.id)} onRemove={() => void remove(e)} />)}
              </ul>
            </section>
          )}
          {aisles.map((a) => (
            <section className="p-group" key={a} aria-label={aisleLabel(lang, a)}>
              <h2>{aisleLabel(lang, a)}</h2>
              <ul className="p-grid">
                {(groups.get(a) ?? []).sort(byName).map((e) => <Tile key={e.id} entry={e} fromScan={scanned.has(e.id)} state="in stock" onToggle={() => void toggle(e.id)} onRemove={() => void remove(e)} />)}
              </ul>
            </section>
          ))}
          <SuggestSymbol name="" />
        </>
      )}

      {scanning && <PantryScanSheet onDone={() => setScanning(false)} onClose={() => setScanning(false)} />}
      {toast}
    </>
  )
}
