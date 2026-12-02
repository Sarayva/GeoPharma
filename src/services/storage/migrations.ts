import type { Establishment } from '../../types/establishment'
import { normalizeData } from '../validation/normalize'

/** v2: CNPJ e CEP só com dígitos; cidades com a grafia oficial. */
export function migrateV2(e: Establishment): void {
  Object.assign(e, normalizeData(e))
}

/** v3: campo active (todos os registros existentes ficam ativos). */
export function migrateV3(e: Establishment): void {
  if (typeof e.active !== 'boolean') e.active = true
}
