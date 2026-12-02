import { Fragment, useMemo, useState, type ReactNode } from 'react'
import changelog from '../../../CHANGELOG.md?raw'
import { formatReleaseDate, parseChangelog } from '../../utils/changelog'
import { Dialog } from '../Common/Dialog'

const SEEN_KEY = 'geopharma-version-seen'

/** **negrito** e `código` do Markdown; o resto fica como texto. */
function inline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>
    return <Fragment key={i}>{part}</Fragment>
  })
}

/** Número da versão no topo; ao clicar, mostra o que mudou em cada versão. */
export function VersionNotes() {
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN_KEY))
  const releases = useMemo(() => parseChangelog(changelog).filter((r) => r.date), [])
  const isNew = seen !== __APP_VERSION__

  const show = () => {
    setOpen(true)
    localStorage.setItem(SEEN_KEY, __APP_VERSION__)
    setSeen(__APP_VERSION__)
  }

  return (
    <>
      <button className="version" onClick={show} title="Ver o que mudou nesta versão">
        v{__APP_VERSION__}{isNew && <span className="version-dot" aria-label="novidades" />}
      </button>
      {open && (
        <Dialog title="Novidades" wide onClose={() => setOpen(false)}>
          <div className="release-notes">
            {releases.map((r, i) => (
              <details key={r.version} open={i === 0}>
                <summary>
                  Versão {r.version} <span className="muted">· {formatReleaseDate(r.date)}</span>
                  {r.version === __APP_VERSION__ && <span className="badge">atual</span>}
                </summary>
                {r.intro.map((p, j) => <p key={j}>{inline(p)}</p>)}
                {r.sections.map((s, j) => (
                  <section key={j}>
                    {s.title && <h3>{s.title}</h3>}
                    <ul>{s.items.map((item, k) => <li key={k}>{inline(item)}</li>)}</ul>
                  </section>
                ))}
              </details>
            ))}
          </div>
          <div className="actions end"><button className="primary" onClick={() => setOpen(false)}>Fechar</button></div>
        </Dialog>
      )}
    </>
  )
}
