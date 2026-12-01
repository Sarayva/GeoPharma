import { FIELD_LABEL, LOCATION_LABEL, TEXT_FIELDS, TYPE_LABEL } from '../../constants/establishment'
import type { Establishment } from '../../types/establishment'
import { download, timestamp } from './download'

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Exporta todos os campos do modelo. O SheetJS só é carregado quando usado. */
export async function exportExcel(items: Establishment[], suffix: string) {
  const XLSX = await import('xlsx')
  const rows = items.map((e) => ({
    Tipo: TYPE_LABEL[e.type],
    ...Object.fromEntries(TEXT_FIELDS.map((f) => [FIELD_LABEL[f], e[f]])),
    Latitude: e.latitude,
    Longitude: e.longitude,
    'Origem da localização': e.locationSource ? LOCATION_LABEL[e.locationSource] : '',
    ID: e.id,
    'Criado em': e.createdAt,
    'Atualizado em': e.updatedAt,
  }))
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
