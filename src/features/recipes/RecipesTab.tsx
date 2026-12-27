import { useEffect, useState, type CSSProperties } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { seedStarters } from '../../db/recipes'
import { DEVICES, type Device, type Recipe, type Weekday } from '../../db/types'
import { STARTERS } from '../../domain/starters'
import { EmptyState } from '../../components/EmptyState'
import { AppHeader } from '../../components/AppHeader'
import { RecipeMeta, RecipeThumb } from '../../components/RecipeCard'
import { NutritionCapsule, useNutrition, type CapsuleProps } from '../nutrition'
import { pantryMatch } from '../../domain/suggest'
import { useT } from '../../i18n'
import { emptyDraft, type RecipeDraft } from './draft'
import { ImportLinkSheet, ImportPictureSheet } from './ImportSheets'
import { RecipeDetail } from './RecipeDetail'
import { ReviewScreen } from './ReviewScreen'
import { clearSharedUrl, consumeSharedUrl, firstUrl, knownRecipeId } from './share'
import { RECIPE_SOURCES } from './sources'
import { icons, Sheet, WEEKDAY_COLOR } from './ui'
import './recipes.css'

type View =
  | { kind: 'none' }
  | { kind: 'add'; clip?: string }
  | { kind: 'ideas' }
  | { kind: 'link'; url?: string }
  | { kind: 'pictures' }
  | { kind: 'review'; draft: RecipeDraft }
  | { kind: 'detail'; id: string }

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function RecipeCard({ recipe, match, capsule, day, onOpen }: { day?: Weekday; recipe: Recipe; match?: { have: number; total: number }; capsule?: CapsuleProps; onOpen: () => void }) {
  return (
    <li>
      <button type="button" className="r-card" style={day && ({ '--r-day': WEEKDAY_COLOR[day] } as CSSProperties)} onClick={onOpen}>
        <RecipeThumb recipe={recipe} className="r-card-pic" />
        <span className="r-card-title">{recipe.title}</span>
        <span className="r-card-meta">
          <RecipeMeta recipe={recipe} match={match} showEffort />
        </span>
        {capsule && <NutritionCapsule {...capsule} compact className="r-card-label" />}
      </button>
    </li>
  )
}

export function RecipesTab() {
  const { t, lang } = useT()
  const recipes = useLiveQuery(() => db.recipes.orderBy('title').toArray(), [])
  const nutrition = useNutrition()
  const slots = useLiveQuery(() => db.rotationSlots.orderBy('weekday').toArray(), [])
  const lines = useLiveQuery(() => db.ingredientLines.toArray(), [])
  const inStock = useLiveQuery(async () => new Set((await db.pantryItems.where('state').equals('in stock').toArray()).map((p) => p.itemId)), [])
  const matchOf = (id: string) => (lines && inStock ? pantryMatch(lines.filter((l) => l.recipeId === id), inStock) : undefined)
  const [view, setView] = useState<View>({ kind: 'none' })
  // A shared link waits for the library to load: a known link opens its recipe, a new one starts the import.
  const [pendingShare, setPendingShare] = useState(() => consumeSharedUrl())
  useEffect(() => {
    if (!pendingShare || !recipes) return
    const id = knownRecipeId(recipes, pendingShare)
    setView(id ? { kind: 'detail', id } : { kind: 'link', url: pendingShare })
    if (id) clearSharedUrl()
    setPendingShare(undefined)
  }, [pendingShare, recipes])
  const close = () => {
    clearSharedUrl()
    setView({ kind: 'none' })
  }
  const typeIt = () => setView({ kind: 'review', draft: emptyDraft() })
  const draftToReview = (draft: RecipeDraft) => {
    clearSharedUrl()
    setView({ kind: 'review', draft })
  }
  // A copied link becomes "From this link". Read inside the tap: iOS then shows its Paste button, Chrome asks once.
  // A refused or empty read keeps the plain "From a link".
  const openAdd = () => {
    setView({ kind: 'add' })
    if (typeof navigator.clipboard?.readText !== 'function') return
    navigator.clipboard.readText().then(
      (text) => {
        const clip = firstUrl(text)
        // A link that is already in the library is not offered again.
        if (clip && !knownRecipeId(recipes, clip)) setView((v) => (v.kind === 'add' ? { kind: 'add', clip } : v))
      },
      () => undefined,
    )
  }
  // Ideas sheet: import the copied link. Read inside the tap (iOS shows its Paste bubble, Chrome may ask once).
  // A link that is already in the library opens its recipe instead.
  const [noLink, setNoLink] = useState(false)
  const importCopied = async () => {
    setNoLink(false)
    try {
      const url = firstUrl(await navigator.clipboard.readText())
      const id = url && knownRecipeId(recipes, url)
      // The sheet may be closed by now (the paste prompt waits for a tap): then open nothing.
      if (url) setView((v) => (v.kind !== 'ideas' ? v : id ? { kind: 'detail', id } : { kind: 'link', url }))
      else setNoLink(true)
    } catch {
      setNoLink(true)
    }
  }
  // ponytail: UA sniffing. Only Android Chrome offers installed web apps as share targets; Android browsers that hide "Android" in the UA get the copy hint.
  const android = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
  const canPaste = typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function'
  const [seeding, setSeeding] = useState(false)
  const addStarters = async () => {
    setSeeding(true)
    try {
      await seedStarters(STARTERS.map((s) => s.key), lang)
    } finally {
      setSeeding(false)
    }
  }
  const source = RECIPE_SOURCES[lang]
  // Appliance filter: only the appliances the library uses, and only when there are two or more.
  const [device, setDevice] = useState<Device>()
  const present = DEVICES.filter((d) => recipes?.some((r) => r.tags.device === d))
  const active = device && present.includes(device) ? device : undefined
  const shown = (recipes ?? []).filter((r) => !active || r.tags.device === active)

  return (
    <>
      <AppHeader
        title={t('recipes.title')}
        action={
          <button type="button" className="r-btn r-btn--sm" onClick={openAdd}>
            {icons.plus}
            <span>{t('recipes.add')}</span>
          </button>
        }
      />

      {recipes && recipes.length === 0 ? (
        <>
          <EmptyState message={t('recipes.empty')} />
          <button type="button" className="r-btn r-btn--block" disabled={seeding} onClick={() => void addStarters()}>{t('recipes.starters.add')}</button>
        </>
      ) : null}
      {present.length > 1 ? (
        <div className="r-seg r-filter" role="group" aria-label={t('recipes.tag.device')}>
          <button type="button" aria-pressed={!active} className={active ? '' : 'is-on'} onClick={() => setDevice(undefined)}>{t('recipes.filter.all')}</button>
          {present.map((d) => (
            <button key={d} type="button" aria-pressed={active === d} className={active === d ? 'is-on' : ''} onClick={() => setDevice(active === d ? undefined : d)}>
              {t(`recipes.device.${d}`)}
            </button>
          ))}
        </div>
      ) : null}
      <ul className="r-grid">
        {shown.map((r) => <RecipeCard key={r.id} recipe={r} match={matchOf(r.id)} capsule={nutrition.capsuleOf(r.id)} day={slots?.find((s) => s.recipeIds.includes(r.id))?.weekday} onOpen={() => setView({ kind: 'detail', id: r.id })} />)}
      </ul>

      {view.kind === 'add' ? (
        <Sheet title={t('recipes.add')} onClose={close} compact>
          <ul className="r-choices">
            <li>
              {view.clip ? (
                <button type="button" className="r-choice" onClick={() => setView({ kind: 'link', url: view.clip })}>
                  {icons.link}
                  <span>{t('recipes.add.thisLink')}<small className="r-choice-sub">{hostOf(view.clip)}</small></span>
                </button>
              ) : (
                <button type="button" className="r-choice" onClick={() => setView({ kind: 'link' })}>{icons.link}<span>{t('recipes.add.link')}</span></button>
              )}
            </li>
            <li><button type="button" className="r-choice" onClick={() => setView({ kind: 'pictures' })}>{icons.camera}<span>{t('recipes.add.picture')}</span></button></li>
            <li><button type="button" className="r-choice" onClick={typeIt}>{icons.pencil}<span>{t('recipes.add.type')}</span></button></li>
            <li><button type="button" className="r-choice" onClick={() => { setNoLink(false); setView({ kind: 'ideas' }) }}>{icons.search}<span>{t('recipes.add.ideas')}</span></button></li>
          </ul>
        </Sheet>
      ) : null}
      {view.kind === 'ideas' ? (
        <Sheet title={t('recipes.ideas.title')} onClose={close}>
          <h3 className="r-section">{t('recipes.ideas.pick', { name: source.name })}</h3>
          <a className="r-btn r-btn--block" href={source.url} target="_blank" rel="noopener noreferrer">{t('recipes.ideas.open', { name: source.name })}</a>
          <h3 className="r-section">{t('recipes.ideas.byDevice')}</h3>
          <ul className="r-ideas">
            {DEVICES.map((d) => (
              <li key={d}><a className="r-link" href={source.byDevice[d]} target="_blank" rel="noopener noreferrer">{t(`recipes.device.${d}`)}</a></li>
            ))}
          </ul>
          <p className="r-note">{t(android ? 'recipes.ideas.hintAndroid' : 'recipes.ideas.hint')}</p>
          {canPaste ? (
            <button type="button" className="r-btn r-btn--quiet r-btn--block" onClick={() => void importCopied()}>{t('recipes.ideas.importCopied')}</button>
          ) : null}
          {noLink ? <p className="r-note" role="status">{t('recipes.ideas.noLink')}</p> : null}
        </Sheet>
      ) : null}
      {view.kind === 'link' ? <ImportLinkSheet initialUrl={view.url} onClose={close} onDraft={draftToReview} onTypeIt={typeIt} /> : null}
      {view.kind === 'pictures' ? <ImportPictureSheet onClose={close} onDraft={draftToReview} onTypeIt={typeIt} /> : null}
      {view.kind === 'detail' ? (
        <RecipeDetail recipeId={view.id} onClose={close} onEdit={(draft) => setView({ kind: 'review', draft })} />
      ) : null}
      {view.kind === 'review' ? (
        <ReviewScreen
          key={view.draft.id ?? 'new'}
          initial={view.draft}
          onClose={() => setView(view.draft.id ? { kind: 'detail', id: view.draft.id } : { kind: 'none' })}
        />
      ) : null}
    </>
  )
}
