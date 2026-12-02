import { TEXT_FIELDS } from '../../constants/establishment'
import type { TextField } from '../../types/establishment'
import { normalize } from '../../utils/text'
import type { SheetRow } from './workbookReader'

/** sheetNotes: avisos que vieram na planilha; são acrescentados às observações. */
export type ImportField = TextField | 'latitude' | 'longitude' | 'sheetNotes'
export const IMPORT_FIELDS: ImportField[] = [...TEXT_FIELDS, 'latitude', 'longitude', 'sheetNotes']

/** Campo -> índice da coluna. */
export type ColumnMapping = Partial<Record<ImportField, number>>

/** Nomes comuns de coluna (já normalizados), em ordem de preferência. */
const ALIASES: Record<ImportField, string[]> = {
  externalCode: ['externalcode', 'codigo', 'cod', 'cod loja', 'codigo loja', 'codigo da loja', 'id loja', 'loja id', 'num loja', 'numero loja', 'numero da loja', 'filial', 'cod filial', 'codigo filial', 'codigo externo', 'cnpj'],
  name: ['name', 'nome', 'nome fantasia', 'fantasia', 'nome loja', 'nome da loja', 'loja', 'estabelecimento', 'nome do estabelecimento', 'nome estabelecimento', 'razao social', 'descricao'],
  brand: ['brand', 'bandeira', 'rede', 'marca', 'grupo'],
  category: ['category', 'categoria', 'tipo estabelecimento', 'segmento', 'classificacao'],
  address: ['address', 'endereco completo', 'endereco'],
  street: ['street', 'logradouro', 'rua', 'nome logradouro'],
  number: ['number', 'numero', 'num', 'nro', 'nr', 'n', 'no'],
  neighborhood: ['neighborhood', 'bairro', 'distrito'],
  city: ['city', 'municipio', 'cidade', 'nome municipio', 'localidade'],
  state: ['state', 'uf', 'estado', 'estado uf', 'sigla uf'],
  zipCode: ['zipcode', 'cep', 'codigo postal'],
  notes: ['notes', 'observacoes', 'observacao', 'obs', 'comentarios'],
  latitude: ['latitude', 'lat', 'coord y', 'y'],
  longitude: ['longitude', 'long', 'lng', 'lon', 'coord x', 'x'],
  sheetNotes: ['pendencias', 'pendencia', 'alertas', 'avisos'],
}

/** Sugere o mapeamento a partir dos nomes de coluna; o usuário pode corrigir. */
export function suggestMapping(header: string[]): ColumnMapping {
  const names = header.map(normalize)
  const mapping: ColumnMapping = {}
  for (const field of IMPORT_FIELDS) {
    for (const alias of ALIASES[field]) {
      const i = names.indexOf(alias)
      if (i >= 0) {
        mapping[field] = i
        break
      }
    }
  }
  return mapping
}

/** Posição da linha que mais parece um cabeçalho, entre as primeiras 20. */
export function detectHeader(rows: SheetRow[]): number {
  let best = 0
  let bestScore = 0
  rows.slice(0, 20).forEach((row, i) => {
    const score = Object.keys(suggestMapping(row.cells)).length
    if (score > bestScore) {
      best = i
      bestScore = score
    }
  })
  return best
}
