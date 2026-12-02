import { useState } from 'react'
import { useBrandIcons } from '../../hooks/useBrandIcons'
import { brandKey, brandName, OWN_KEY, prepareLogo, resolveIcon, type BrandIcon } from '../../services/icons/brandIcons'
import { setBrandIcon } from '../../services/storage/brandIcons'
import type { Establishment, EstablishmentType } from '../../types/establishment'
import { isActive } from '../../utils/establishment'
import { compareText, errorMessage, formatNumber } from '../../utils/text'
import { Dialog } from '../Common/Dialog'

interface Network {
  key: string
  name: string
  type: EstablishmentType
  count: number
}

/** Redes presentes nos dados: FSP primeiro, depois os concorrentes por bandeira. */
function networksOf(items: Establishment[]): Network[] {
  const map = new Map<string, Network>()
  for (const e of items) {
    if (!isActive(e)) continue
    const key = brandKey(e)
    const n = map.get(key) ?? { key, name: brandName(e), type: e.type, count: 0 }
    n.count++
    map.set(key, n)
  }
  return [...map.values()].sort((a, b) => (a.key === OWN_KEY ? -1 : b.key === OWN_KEY ? 1 : compareText(a.name, b.name)))
}

/** Personalização dos ícones: cor e sigla, ou logotipo, por rede. Grava na hora. */
export function BrandIconsDialog({ items, onClose }: { items: Establishment[]; onClose: () => void }) {
  const { icons, markUrl } = useBrandIcons()
  const [error, setError] = useState('')
  const [labels, setLabels] = useState<Record<string, string>>({})
  const networks = networksOf(items)
  const clearLabel = (key: string) => setLabels((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== key)))

  const save = (key: string, icon: BrandIcon | null) => {
    setError('')
    setBrandIcon(key, icon).catch((e) => setError(errorMessage(e)))
  }
  const update = (n: Network, change: Partial<BrandIcon>) => save(n.key, { ...resolveIcon(icons, n.key, n.name), ...change })
  const upload = async (n: Network, file: File) => {
    try {
      update(n, { logo: await prepareLogo(file) })
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <Dialog title="Ícones das redes" wide onClose={onClose}>
      <p className="muted">
        Escolha a cor e a sigla de cada rede, ou envie o logotipo. A forma continua indicando o tipo: loja própria redonda,
        concorrente em losango. As mudanças valem na hora, no mapa e nas listas, e entram no backup.
      </p>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="table-wrap">
        <table className="competition brand-icons">
          <thead><tr><th>Ícone</th><th>Rede</th><th className="num">Ativos</th><th>Cor</th><th>Sigla</th><th>Logotipo</th><th /></tr></thead>
          <tbody>
            {networks.map((n) => {
              const icon = resolveIcon(icons, n.key, n.name)
              const custom = !!icons[n.key]
              return (
                <tr key={n.key}>
                  <td><img src={markUrl(n.type, n.key, n.name)} width={30} height={30} alt="" /></td>
                  <td><strong>{n.name}</strong></td>
                  <td className="num">{formatNumber(n.count)}</td>
                  <td><input type="color" value={icon.color} aria-label={`Cor de ${n.name}`} onChange={(e) => update(n, { color: e.target.value })} /></td>
                  <td>
                    <input className="sigla" maxLength={3} value={labels[n.key] ?? icon.label} aria-label={`Sigla de ${n.name}`}
                      placeholder={n.type === 'OWN' ? '✚' : '●'} disabled={!!icon.logo}
                      title={icon.logo ? 'Com logotipo, a sigla não aparece' : 'Até 3 letras; vazio usa o símbolo padrão'}
                      onChange={(e) => setLabels({ ...labels, [n.key]: e.target.value.toUpperCase() })}
                      onBlur={(e) => { if (e.target.value.toUpperCase() !== icon.label) update(n, { label: e.target.value.toUpperCase() }) }}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
                  </td>
                  <td className="nowrap">
                    <label className="button small">
                      {icon.logo ? 'Trocar' : 'Enviar'}
                      <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="visually-hidden"
                        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(n, f) }} />
                    </label>
                    {icon.logo && <button className="link danger-text" onClick={() => update(n, { logo: undefined })}>Remover</button>}
                  </td>
                  <td>{custom && <button className="link" title="Voltar para a cor e a sigla automáticas" onClick={() => { clearLabel(n.key); save(n.key, null) }}>Automático</button>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="muted">Logotipo: PNG, JPG, SVG ou WebP; de preferência quadrado e com fundo claro. A imagem fica só neste navegador.</p>
      <div className="actions end"><button className="primary" onClick={onClose}>Fechar</button></div>
    </Dialog>
  )
}
