import { Fragment, useRef } from 'react'
import { LEGAL, LEGAL_UPDATED } from '../../config/legal'
import { useSheet } from '../../components/sheetStack'
import { useT } from '../../i18n'
import { SheetHeader } from '../../components/SheetHeader'
import { imprintDoc, privacyDoc } from './content'
import './legal.css'

export type LegalPage = 'privacy' | 'imprint'

const LINK = /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g

/** Turns [label](https://...) into links. Only https URLs from content.ts are linked. */
function Inline({ text }: { text: string }) {
  const out: React.ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(LINK)) {
    out.push(text.slice(last, m.index))
    out.push(<a key={m.index} href={m[2]} target="_blank" rel="noopener noreferrer">{m[1]}</a>)
    last = m.index + m[0].length
  }
  out.push(text.slice(last))
  return <>{out}</>
}

export function LegalSheet({ page, onClose }: { page: LegalPage; onClose: () => void }) {
  const { lang } = useT()
  const dialogRef = useRef<HTMLDivElement>(null)
  useSheet(dialogRef, onClose)

  const address = `${LEGAL.name}\nE-Mail / Email: ${LEGAL.email}`
  const doc = (page === 'privacy' ? privacyDoc : imprintDoc)(lang, address)
  return (
    <div className="sheet" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="legal-title">
      <SheetHeader title={doc.title} titleId="legal-title" onClose={onClose} />
      <div className="sheet-body legal-body">
        <p className="fine">{lang === 'de' ? 'Stand' : 'Last updated'}: {LEGAL_UPDATED[lang]}</p>
        {doc.sections.map((s) => (
          <section key={s.h}>
            <h3>{s.h}</h3>
            {s.p?.map((p, i) => (
              <p key={i} style={{ whiteSpace: 'pre-line' }}>
                {p === address ? p : <Inline text={p} />}
              </p>
            ))}
            {s.ul && <ul>{s.ul.map((li) => <li key={li}><Fragment><Inline text={li} /></Fragment></li>)}</ul>}
          </section>
        ))}
      </div>
    </div>
  )
}
