import { FIELD_LABEL, LOCATION_LABEL, TEXT_FIELDS, TYPE_LABEL } from '../../constants/establishment'
import type { Establishment } from '../../types/establishment'
import { getPosition } from '../../utils/coordinates'
import { findBrick, loadBricks } from '../bricks/bricks'
import { formatCnpj, formatZip } from '../validation/normalize'
import { download, timestamp } from './download'

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/**
 * Exporta todos os campos do modelo e o brick derivado das coordenadas
 * (BRICK_NOME é o nome oficial da IQVIA, para cruzar com os relatórios dela).
 * O SheetJS só é carregado quando usado.
 */
export async function exportExcel(items: Establishment[], suffix: string) {
  const XLSX = await import('xlsx')
  const bricks = await loadBricks().catch(() => null)
  const rows = items.map((e) => {
    const p = getPosition(e)
    const brick = bricks && p ? findBrick(bricks, p.latitude, p.longitude) : null
    return {
    Tipo: TYPE_LABEL[e.type],
    ...Object.fromEntries(TEXT_FIELDS.map((f) => [FIELD_LABEL[f], f === 'externalCode' ? formatCnpj(e[f]) : f === 'zipCode' ? formatZip(e[f]) : e[f]])),
    Latitude: e.latitude,
    Longitude: e.longitude,
    'Origem da localização': e.locationSource ? LOCATION_LABEL[e.locationSource] : '',
    'Posição confirmada em': e.locationConfirmedAt ?? '',
    ATIVO: e.active === false ? 'Não' : 'Sim',
    BRICK_CODIGO: brick?.code ?? '',
    BRICK_NOME: brick?.name ?? '',
    ID: e.id,
    'Criado em': e.createdAt,
    'Atualizado em': e.updatedAt,
    }
  })
  const sheet = XLSX.utils.json_to_sheet(rows)
  sheet['!cols'] = Object.keys(rows[0] ?? {}).map((k) => ({ wch: Math.max(14, k.length + 2) }))
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Estabelecimentos')
  download(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), `geopharma_${suffix}_${timestamp()}.xlsx`, XLSX_TYPE)
}

/** Planilha modelo, só com o cabeçalho reconhecido automaticamente. */
export async function downloadTemplate() {
  const XLSX = await import('xlsx')
  const header = ['Código', 'Nome', 'Bandeira', 'Categoria', 'Logradouro', 'Número', 'Bairro', 'Município', 'UF', 'CEP', 'Latitude', 'Longitude', 'Observações']
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([header]), 'Modelo')
  download(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), 'geopharma_modelo.xlsx', XLSX_TYPE)
}
