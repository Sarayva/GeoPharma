import * as XLSX from 'xlsx'

/** Abre XLSX/XLS/CSV. CSVs são lidos como texto para preservar zeros à esquerda e vírgulas. */
export function openWorkbook(buffer: ArrayBuffer, fileName: string): XLSX.WorkBook {
  if (/\.csv$/i.test(fileName)) {
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    } catch {
      text = new TextDecoder('windows-1252').decode(buffer) // CSV salvo pelo Excel em português
    }
    return XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string', raw: true })
  }
  return XLSX.read(buffer, { type: 'array' })
}

function cellText(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null || cell.t === 'e') return ''
  if (cell.t === 'n') {
    // Mantém o texto formatado só quando preserva zeros/CEP; nunca quando arredonda ou usa notação científica.
    if (Number.isInteger(cell.v) && cell.w && /^\d+(-\d+)?$/.test(cell.w)) return cell.w
    return String(cell.v)
  }
  return String(cell.v).trim()
}

/** Converte a aba em matriz de textos, descartando linhas totalmente vazias. */
export function sheetToMatrix(sheet: XLSX.WorkSheet): { rowNumber: number; cells: string[] }[] {
  if (!sheet['!ref']) return []
  const range = XLSX.utils.decode_range(sheet['!ref'])
  const rows: { rowNumber: number; cells: string[] }[] = []
  for (let r = range.s.r; r <= range.e.r; r++) {
    const cells: string[] = []
    let filled = false
    for (let c = range.s.c; c <= range.e.c; c++) {
      const text = cellText(sheet[XLSX.utils.encode_cell({ r, c })])
      if (text) filled = true
      cells.push(text)
    }
    if (filled) rows.push({ rowNumber: r + 1, cells })
  }
  return rows
}
