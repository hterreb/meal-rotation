import { useState } from 'react'
import { AppHeader } from '../../components/AppHeader'
import { useT } from '../../i18n'
import { LeftoversView } from './LeftoversView'

/** The Leftovers tab (D11): header with "Add leftovers", plus the leftovers view. */
export function LeftoversTab() {
  const { t } = useT()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <AppHeader
        title={t('tab.leftovers')}
        action={
          <button type="button" className="lo-btn lo-btn--solid" onClick={() => setAdding(true)}>{t('leftovers.view.add')}</button>
        }
      />
      <LeftoversView adding={adding} onAddClose={() => setAdding(false)} />
    </>
  )
}
