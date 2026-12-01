import type { WorkBook } from 'xlsx'
import { openWorkbook, sheetToMatrix } from './parseWorkbook'

let workbook: WorkBook | null = null

self.onmessage = (event: MessageEvent) => {
  const { id, action, payload } = event.data
  try {
    let result: unknown
    if (action === 'open') {
      workbook = openWorkbook(payload.buffer, payload.fileName)
      result = workbook.SheetNames
    } else {
      if (!workbook) throw new Error('Nenhuma planilha aberta.')
      result = sheetToMatrix(workbook.Sheets[payload.name])
    }
    self.postMessage({ id, result })
  } catch (e) {
    self.postMessage({ id, error: describe(e) })
  }
}

function describe(e: unknown): string {
  const detail = e instanceof Error ? e.message : String(e)
  if (/password|encrypt/i.test(detail)) return 'A planilha está protegida por senha. Remova a senha e tente novamente.'
  return `Não foi possível ler a planilha. O arquivo pode estar corrompido. (${detail})`
}
