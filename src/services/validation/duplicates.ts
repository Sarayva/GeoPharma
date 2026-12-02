/**
 * Duplicidades na importação: cada linha é comparada com as linhas anteriores da planilha e
 * com os registros já gravados. Nada é excluído ou mesclado sem a escolha do usuário.
 */
import { NEARBY_DUPLICATE_METERS } from '../../constants/validation'
import type { Establishment, EstablishmentData, EstablishmentType } from '../../types/establishment'
import { isValidPosition } from '../../utils/coordinates'
import { codeKey } from '../../utils/establishment'
import { normalize } from '../../utils/text'
import { addressKey } from './address'

/** review: possível duplicidade aguardando decisão; bloqueia a confirmação. */
export type RowAction = 'review' | 'create' | 'update' | 'skip'
export type DuplicateKind = 'strong' | 'possible'

export interface DuplicateFinding {
  kind: DuplicateKind
  /** Registro já gravado envolvido (null quando o conflito é com outra linha). */
  match: Establishment | null
  message: string
  /** Ações permitidas; a primeira é a padrão. */
  actions: RowAction[]
}

export interface CandidateRow {
  rowNumber: number
  data: EstablishmentData
  /** Linhas com erro não participam (não serão importadas). */
  eligible: boolean
}

interface Ref {
  name: string
  existing: Establishment | null
  rowNumber: number
}

const describe = (r: Ref) => `${r.name} (${r.existing ? 'já cadastrado' : `linha ${r.rowNumber}`})`
const identityKey = (e: EstablishmentData) => {
  const address = addressKey(e)
  return address ? `${normalize(e.name)}#${address}` : ''
}

function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180
  const dLat = (bLat - aLat) * rad
  const dLng = (bLng - aLng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

/** Índice espacial simples (células de ~0,001°) para "mesma bandeira por perto". */
class NearbyIndex {
  private cells = new Map<string, { lat: number; lng: number; brand: string; ref: Ref }[]>()
  private key = (lat: number, lng: number) => `${Math.floor(lat * 1000)}:${Math.floor(lng * 1000)}`

  add(e: EstablishmentData, ref: Ref) {
    const brand = normalize(e.brand)
    if (!brand || e.latitude === null || e.longitude === null || !isValidPosition(e.latitude, e.longitude)) return
    const k = this.key(e.latitude, e.longitude)
    this.cells.set(k, [...(this.cells.get(k) ?? []), { lat: e.latitude, lng: e.longitude, brand, ref }])
  }

  find(e: EstablishmentData, accept: (r: Ref) => boolean): { ref: Ref; meters: number } | null {
    const brand = normalize(e.brand)
    if (!brand || e.latitude === null || e.longitude === null || !isValidPosition(e.latitude, e.longitude)) return null
    const [cy, cx] = [Math.floor(e.latitude * 1000), Math.floor(e.longitude * 1000)]
    let best: { ref: Ref; meters: number } | null = null
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        for (const c of this.cells.get(`${cy + dy}:${cx + dx}`) ?? []) {
          if (c.brand !== brand || !accept(c.ref)) continue
          const meters = distanceMeters(e.latitude, e.longitude, c.lat, c.lng)
          if (meters < NEARBY_DUPLICATE_METERS && (!best || meters < best.meters)) best = { ref: c.ref, meters }
        }
    return best
  }
}

export function findDuplicates(rows: CandidateRow[], existing: Establishment[], type: EstablishmentType): (DuplicateFinding | null)[] {
  const byCode = new Map<string, Ref>()
  const byIdentity = new Map<string, Ref>()
  const byAddress = new Map<string, Ref>()
  // Bandeira só identifica concorrentes; lojas próprias não são comparadas por proximidade.
  const nearby = new NearbyIndex()
  const register = (e: EstablishmentData, ref: Ref) => {
    const code = codeKey(e.externalCode)
    if (code && !byCode.has(code)) byCode.set(code, ref)
    const identity = identityKey(e)
    if (identity && !byIdentity.has(identity)) byIdentity.set(identity, ref)
    const address = addressKey(e)
    if (address && !byAddress.has(address)) byAddress.set(address, ref)
    if (type === 'COMPETITOR') nearby.add(e, ref)
  }
  for (const e of existing) if (e.type === type) register(e, { name: e.name, existing: e, rowNumber: 0 })

  // Registro gravado -> linha da planilha que vai atualizá-lo.
  const claimedBy = new Map<string, number>()
  return rows.map((row) => {
    if (!row.eligible) return null
    const e = row.data
    const code = codeKey(e.externalCode)
    let finding: DuplicateFinding | null = null

    const sameCode = code ? byCode.get(code) : undefined
    const sameIdentity = byIdentity.get(identityKey(e))
    const sameAddress = byAddress.get(addressKey(e))
    // CNPJs diferentes e preenchidos indicam estabelecimentos diferentes.
    const codesDiffer = (r: Ref | undefined) => Boolean(r?.existing && code && codeKey(r.existing.externalCode) && codeKey(r.existing.externalCode) !== code)

    // Motivo em minúsculas, reaproveitado na mensagem de repetição.
    let reason = ''
    if (sameCode?.existing) {
      reason = 'mesmo CNPJ'
      finding = { kind: 'strong', match: sameCode.existing, message: `Mesmo CNPJ de ${describe(sameCode)}`, actions: ['update', 'skip'] }
    } else if (sameCode) {
      reason = 'mesmo CNPJ'
      finding = { kind: 'strong', match: null, message: `Mesmo CNPJ de ${describe(sameCode)}`, actions: type === 'OWN' ? ['skip'] : ['skip', 'create'] }
    } else if (sameIdentity?.existing && !codesDiffer(sameIdentity)) {
      reason = 'mesmo nome e endereço'
      finding = { kind: 'strong', match: sameIdentity.existing, message: `Mesmo nome e endereço de ${describe(sameIdentity)}`, actions: ['update', 'skip', 'create'] }
    } else {
      const near = type === 'COMPETITOR' ? nearby.find(e, () => true) : null
      const ref = sameAddress ?? near?.ref
      if (ref) {
        reason = sameAddress ? 'mesmo endereço' : `mesma bandeira a ${Math.round(near!.meters)} m`
        finding = {
          kind: 'possible',
          match: ref.existing,
          message: `Possível duplicidade: ${reason.charAt(0).toUpperCase() + reason.slice(1)} de ${describe(ref)}`,
          actions: ref.existing ? ['review', 'update', 'create', 'skip'] : ['review', 'create', 'skip'],
        }
      }
    }

    // Um registro gravado só pode ser atualizado por uma linha. Se uma linha anterior da
    // mesma planilha já vai atualizá-lo, esta é uma repetição dentro da planilha: Ignorar.
    if (finding?.match) {
      const claimer = claimedBy.get(finding.match.id)
      if (claimer !== undefined)
        finding = {
          kind: 'strong',
          match: null,
          message: `Repetição da linha ${claimer} (${reason})`,
          actions: type === 'OWN' ? ['skip'] : ['skip', 'create'],
        }
      else if (finding.actions.includes('update')) claimedBy.set(finding.match.id, row.rowNumber)
    }
    register(e, { name: e.name, existing: null, rowNumber: row.rowNumber })
    return finding
  })
}
