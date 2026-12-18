import { createContext, useContext, type ReactNode } from 'react'
import { SettingsButton } from '../features/settings'

/** App sets this to the function that opens Settings, so every tab header can show the gear. */
export const OpenSettingsContext = createContext<() => void>(() => {})

/** The one header for all four tabs: title, optional sub line, optional primary action, then the settings gear. */
export function AppHeader({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  const openSettings = useContext(OpenSettingsContext)
  return (
    <div className="app-head">
      <div className="app-head-main">
        <h1 className="display">{title}</h1>
        {sub ? <p className="app-head-sub">{sub}</p> : null}
      </div>
      <div className="app-head-actions">
        {action}
        <SettingsButton onClick={openSettings} />
      </div>
    </div>
  )
}
