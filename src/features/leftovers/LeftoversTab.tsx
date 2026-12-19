import { AppHeader } from '../../components/AppHeader'
import { useT } from '../../i18n'
import { LeftoversView } from './LeftoversView'

/** The Leftovers tab (D11): header plus the leftovers view. */
export function LeftoversTab() {
  const { t } = useT()
  return (
    <>
      <AppHeader title={t('tab.leftovers')} />
      <LeftoversView />
    </>
  )
}
