import { useState } from 'react'
import { TabBar, type TabId } from './components/TabBar'
import { EmptyState } from './components/EmptyState'

const SCREENS: Record<TabId, { title: string; message: string }> = {
  week: { title: 'This week', message: 'Drag a favourite onto a day.' },
  recipes: { title: 'Recipes', message: 'No recipes yet. Paste a link or take a picture.' },
  pantry: { title: 'Pantry', message: 'Nothing here yet. Scan a shelf or pick your staples.' },
  list: { title: 'List', message: 'Nothing to buy yet. Plan a day and the missing items show up here.' },
}

export function App() {
  const [tab, setTab] = useState<TabId>('week')
  const screen = SCREENS[tab]
  return (
    <div className="app">
      <main className="screen" id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
        <h1 className="display">{screen.title}</h1>
        <EmptyState message={screen.message} />
      </main>
      <TabBar active={tab} onChange={setTab} />
    </div>
  )
}
