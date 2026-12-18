import { Fragment, useRef } from 'react'
import { LEGAL, LEGAL_UPDATED, missingLegalFields } from '../../config/legal'
import { useSheet } from '../../components/sheetStack'
import { useT } from '../../i18n'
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

function addressText(): string {
  const l = LEGAL
  return [l.name, l.street, `${l.postalCode} ${l.city}`.trim(), l.country, l.email && `E-Mail / Email: ${l.email}`].filter(Boolean).join('\n')
}

export function LegalSheet({ page, onClose }: { page: LegalPage; onClose: () => void }) {
  const { t, lang } = useT()
  const dialogRef = useRef<HTMLDivElement>(null)
  useSheet(dialogRef, onClose)

  const address = addressText() || '–'
  const doc = (page === 'privacy' ? privacyDoc : imprintDoc)(lang, address)
  // Only the Impressum needs the full address; the privacy policy needs name and email.
  const missing = page === 'imprint' ? missingLegalFields() : []
  return (
    <div className="sheet" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="legal-title">
      <header className="sheet-head">
        <h2 id="legal-title" className="sheet-title">{doc.title}</h2>
        <button type="button" className="sheet-close" onClick={onClose}>{t('legal.close')}</button>
      </header>
      <div className="sheet-body legal-body">
        {import.meta.env.DEV && missing.length > 0 && (
          <p className="legal-warn" role="alert">{t('legal.missing', { fields: missing.join(', ') })}</p>
        )}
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
