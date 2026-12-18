import { useState } from 'react'
import { TabBar, type TabId } from './components/TabBar'
import { EmptyState } from './components/EmptyState'
import { useHtmlLang, useT } from './i18n'

export function App() {
  const [tab, setTab] = useState<TabId>('week')
  const { t } = useT()
  useHtmlLang()
  return (
    <div className="app">
      <main className="screen" id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
        <h1 className="display">{t(`${tab}.title`)}</h1>
        <EmptyState message={t(`${tab}.empty`)} />
      </main>
      <TabBar active={tab} onChange={setTab} />
    </div>
  )
}
