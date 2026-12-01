import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../services/storage/db'
import type { Establishment } from '../types/establishment'
import { errorMessage } from '../utils/text'

const NONE: Establishment[] = []

/** Todos os registros, atualizados automaticamente a cada gravação (inclusive de outras abas). */
export function useEstablishments() {
  const result = useLiveQuery(async () => {
    try {
      return { items: await db.establishments.toArray(), error: '' }
    } catch (e) {
      return { items: NONE, error: errorMessage(e) }
    }
  }, [])
  return { items: result?.items ?? NONE, error: result?.error ?? '', loading: !result }
}
