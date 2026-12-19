import type { ReactNode, Ref } from 'react'
import { useT } from '../i18n'
import { CloseIcon } from './icons'

/** Header of every full-screen sheet: leading Close, the title, and a trailing action only where the sheet saves. */
export function SheetHeader({ title, titleId, onClose, action, titleRef }: { title: string; titleId?: string; onClose: () => void; action?: ReactNode; titleRef?: Ref<HTMLHeadingElement> }) {
  const { t } = useT()
  return (
    <header className="sheet-header">
      <button type="button" className="sheet-header-close" onClick={onClose} aria-label={t('shell.close')}>
        <CloseIcon />
      </button>
      <h2 className="sheet-header-title" id={titleId} ref={titleRef} tabIndex={titleRef ? -1 : undefined}>{title}</h2>
      {action ? <div className="sheet-header-action">{action}</div> : null}
    </header>
  )
}
