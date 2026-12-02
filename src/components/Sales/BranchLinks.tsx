import { useState } from 'react'
import { LINK_SOURCE_LABEL, stripBranchCode, type BranchMatch } from '../../services/sales/matching'
import { setSalesLink } from '../../services/storage/sales'
import type { Establishment } from '../../types/establishment'
import { IGNORE_BRANCH } from '../../types/sales'
import { compareText, errorMessage, plural } from '../../utils/text'

interface Props {
  matches: Map<string, BranchMatch>
  /** Lojas próprias do cadastro (ativas e inativas). */
  stores: Establishment[]
}

/** Ligação de cada filial da planilha de vendas com uma loja própria do cadastro. */
export function BranchLinks({ matches, stores }: Props) {
  const [error, setError] = useState('')
  const list = [...matches.values()].sort((a, b) => Number(a.branch) - Number(b.branch))
  const pending = list.filter((m) => (!m.storeId && !m.ignored) || m.source === 'similar').length
  const linked = new Set(list.map((m) => m.storeId).filter(Boolean))
  const options = [...stores].sort((a, b) => compareText(a.name, b.name))
  const withoutSales = options.filter((e) => !linked.has(e.id) && e.active !== false)

  const choose = (m: BranchMatch, value: string) =>
    setSalesLink(m.branch, value === 'auto' ? null : value).catch((e) => setError(errorMessage(e)))
  const current = (m: BranchMatch) => (m.source !== 'manual' ? 'auto' : m.ignored ? IGNORE_BRANCH : (m.storeId ?? 'auto'))

  return (
    <details className="card links" open={pending > 0}>
      <summary>
        Filiais × lojas do cadastro
        {pending > 0 ? <span className="badge">{plural(pending, 'para conferir', 'para conferir')}</span> : <span className="muted"> · todas ligadas</span>}
      </summary>
      <p className="muted">
        A venda de uma filial só aparece no mapa, no brick e na Concorrência quando ela está ligada a uma loja. A ligação é feita
        pelo código ou pelo nome; confira as marcadas como "nome parecido" e escolha a loja das que ficaram sem ligação.
        Filiais marcadas como "não é loja" ficam fora de todos os totais.
      </p>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="table-wrap">
        <table className="competition">
          <thead><tr><th className="num">Filial</th><th>Nome na planilha</th><th>Loja no cadastro</th><th>Como foi ligada</th></tr></thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.branch}>
                <td className="num">{m.branch}</td>
                <td>{stripBranchCode(m.name)}</td>
                <td>
                  <select value={current(m)} aria-label={`Loja da filial ${m.branch}`}
                    className={(!m.storeId && !m.ignored) || m.source === 'similar' ? 'needs-review' : undefined}
                    onChange={(e) => choose(m, e.target.value)}>
                    <option value="auto">
                      Automático{m.source !== 'manual' ? `: ${m.ignored ? 'não é loja' : m.storeId ? (stores.find((s) => s.id === m.storeId)?.name ?? '?') : 'sem loja'}` : ''}
                    </option>
                    {options.map((s) => <option key={s.id} value={s.id}>{s.name}{s.active === false ? ' (inativa)' : ''}</option>)}
                    <option value={IGNORE_BRANCH}>Não é loja (fora dos totais)</option>
                  </select>
                </td>
                <td className={m.source === 'similar' || m.source === 'none' ? 'issue' : 'muted'}>{LINK_SOURCE_LABEL[m.source]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {withoutSales.length > 0 && (
        <p className="muted">Lojas ativas do cadastro sem filial de vendas: {withoutSales.map((e) => e.name).join(', ')}.</p>
      )}
    </details>
  )
}
