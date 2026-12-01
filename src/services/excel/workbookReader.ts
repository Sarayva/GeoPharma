export interface SheetRow {
  rowNumber: number
  cells: string[]
}

/** Lê planilhas em um Web Worker, sem bloquear a interface. */
export class WorkbookReader {
  private worker = new Worker(new URL('./excel.worker.ts', import.meta.url), { type: 'module' })
  private pending = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>()
  private nextId = 1

  constructor() {
    this.worker.onmessage = ({ data }) => {
      const p = this.pending.get(data.id)
      this.pending.delete(data.id)
      if (data.error) p?.reject(new Error(data.error))
      else p?.resolve(data.result as never)
    }
    this.worker.onerror = (e) => this.failAll(e.message || 'Falha ao processar a planilha.')
  }

  private failAll(message: string) {
    for (const p of this.pending.values()) p.reject(new Error(message))
    this.pending.clear()
  }

  private call<T>(action: string, payload: unknown): Promise<T> {
    const id = this.nextId++
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: never) => void, reject })
      this.worker.postMessage({ id, action, payload })
    })
  }

  async open(file: File): Promise<string[]> {
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) throw new Error('Use um arquivo XLSX, XLS ou CSV.')
    return this.call('open', { buffer: await file.arrayBuffer(), fileName: file.name })
  }

  readSheet(name: string): Promise<SheetRow[]> {
    return this.call('sheet', { name })
  }

  dispose() {
    this.failAll('Leitura cancelada.')
    this.worker.terminate()
  }
}
