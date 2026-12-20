import { useState } from 'react'
import { TabBar, type TabId } from './components/TabBar'
import { EmptyState } from './components/EmptyState'
import { AppHeader } from './components/AppHeader'
import { ListScreen } from './features/list'
import { useHtmlLang, useT } from './i18n'
import { OnboardingGate } from './features/onboarding'
import { SettingsSheet } from './features/settings'
import { OpenSettingsContext } from './components/AppHeader'
import { PantryTab } from './features/pantry'
import { LeftoversTab } from './features/leftovers'
import { RecipesTab, hasSharedUrl } from './features/recipes'
import { WeekTab } from './features/week'
import { loadBalanceInput } from './features/nutrition'
import { setBalanceProvider } from './db/week'

// Balanced order (nutrition spec §8) needs the nutrition context when a week rolls over or the board is read.
// Registered at module load: a child's effect (ensureWeek) runs before any effect of <App>.
setBalanceProvider(loadBalanceInput)

export function App() {
  const [tab, setTab] = useState<TabId>(() => (hasSharedUrl() ? 'recipes' : 'week'))
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { t } = useT()
  useHtmlLang()
  return (
    <OnboardingGate>
    <OpenSettingsContext.Provider value={() => setSettingsOpen(true)}>
    <div className="app">
      <main className={tab === 'week' ? 'screen screen--board' : 'screen'}>
        {tab === 'week' ? <WeekTab onShowList={() => setTab('list')} /> : tab === 'list' ? <ListScreen /> : tab === 'recipes' ? <RecipesTab /> : tab === 'pantry' ? <PantryTab /> : tab === 'leftovers' ? <LeftoversTab /> : (<><AppHeader title={t(`${tab}.title`)} />
        <EmptyState message={t(`${tab}.empty`)} /></>)}
      </main>
      <TabBar active={tab} onChange={setTab} />
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
    </div>
    </OpenSettingsContext.Provider>
    </OnboardingGate>
  )
}
