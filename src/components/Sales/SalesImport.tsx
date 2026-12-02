import { useEffect, useRef, useState } from 'react'
import { parseSales, findSalesHeader, type ParsedSales } from '../../services/sales/parseSales'
import { currentMonth, describeRange, formatMonth } from '../../services/sales/periods'
import { WorkbookReader } from '../../services/excel/workbookReader'
import { newId } from '../../services/storage/establishments'
import { clearSales, existingMonths, saveSales } from '../../services/storage/sales'
import { requestPersistence } from '../../services/storage/settings'
import { errorMessage, plural } from '../../utils/text'
import { ConfirmDialog } from '../Common/ConfirmDialog'

interface Preview {
  file: File
  sheet: string
  parsed: ParsedSales
  months: string[]
  branches: number
  replaced: string[]
}

/** Importação da planilha de vendas por filial e mês (Venda Líquida, Clientes, Margem). */
export function SalesImport({ loadedMonths }: { loadedMonths: string[] }) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [clearing, setClearing] = useState(false)
  const reader = useRef<WorkbookReader | null>(null)
  useEffect(() => () => reader.current?.dispose(), [])

  const run = async (task: () => Promise<void>) => {
    setBusy(true)
    setError('')
    setDone('')
    try {
      await task()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const open = (file: File) => run(async () => {
    setPreview(null)
    reader.current?.dispose()
    reader.current = new WorkbookReader()
    const names = await reader.current.open(file)
    // Primeira aba que tenha o cabeçalho de vendas.
    for (const sheet of names) {
      const rows = await reader.current.readSheet(sheet)
      if (findSalesHeader(rows) < 0) continue
      const parsed = parseSales(rows)
      if (!parsed.records.length) throw new Error('A planilha não tem nenhuma linha de venda válida.')
      const months = [...new Set(parsed.records.map((r) => r.month))].sort()
      setPreview({ file, sheet, parsed, months, branches: new Set(parsed.records.map((r) => r.branch)).size, replaced: await existingMonths(months) })
      return
    }
    throw new Error('Não encontrei as colunas "Filial" e "Venda Líquida" em nenhuma aba. Esta não parece a planilha de vendas por filial.')
  })

  const confirm = () => run(async () => {
    if (!preview) return
    const importedAt = new Date().toISOString()
    const { created, updated } = await saveSales(
      preview.parsed.records.map((r) => ({ ...r, importedAt })),
      { id: newId(), fileName: preview.file.name, sheetName: preview.sheet, type: 'SALES', importedAt, skipped: preview.parsed.issues.length + preview.parsed.ignored },
    )
    requestPersistence()
    setDone(`${plural(created, 'linha nova', 'linhas novas')} e ${plural(updated, 'substituída', 'substituídas')}, de ${describeRange({ from: preview.months[0], to: preview.months.at(-1)! })}.`)
    setPreview(null)
  })

  const now = currentMonth()
  const inProgress = preview?.months.filter((m) => m >= now) ?? []

  return (
    <section className="card">
      <h2>Importar vendas</h2>
      <p className="muted">
        Planilha com uma linha por filial e mês: Filial, Nome Filial, Mês/Ano, Venda Líquida, Qtde Clientes e Margem Bruta R$.
        Cada mês do arquivo substitui o que já estiver gravado daquele mês. O mês corrente fica guardado, mas fora das análises.
      </p>
      {error && <p className="notice error" role="alert">{error}</p>}
      {done && <p className="notice success" role="status">Vendas importadas: {done} <a href="#/vendas">Ver vendas</a></p>}

      {!preview && (
        <label className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !busy) open(f) }}>
          <input type="file" accept=".xlsx,.xls,.csv" disabled={busy} data-testid="sales-file"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) open(f) }} />
          <strong>{busy ? 'Lendo planilha…' : 'Escolha a planilha de vendas ou arraste até aqui'}</strong>
          <span className="muted">XLSX, XLS ou CSV. O arquivo não sai deste computador.</span>
        </label>
      )}

      {preview && (
        <>
          <ul>
            <li><strong>{preview.file.name}</strong> · aba {preview.sheet}</li>
            <li>{plural(preview.parsed.records.length, 'linha de venda', 'linhas de venda')} · {plural(preview.branches, 'filial', 'filiais')} · {describeRange({ from: preview.months[0], to: preview.months.at(-1)! })} ({plural(preview.months.length, 'mês', 'meses')})</li>
            {preview.parsed.ignored > 0 && <li className="muted">{plural(preview.parsed.ignored, 'linha de total ou sem filial ignorada', 'linhas de total ou sem filial ignoradas')} (os totais são recalculados)</li>}
            {preview.replaced.length > 0 && <li>Já gravados e que serão substituídos: {preview.replaced.map(formatMonth).join(', ')}</li>}
            {inProgress.length > 0 && <li className="issue">{inProgress.map(formatMonth).join(', ')}: mês em aberto. Fica guardado, mas fora das análises até fechar.</li>}
          </ul>
          {preview.parsed.issues.length > 0 && (
            <div className="pendencies">
              <strong>{plural(preview.parsed.issues.length, 'linha não será importada', 'linhas não serão importadas')}</strong>
              <ul>
                {preview.parsed.issues.slice(0, 8).map((i) => <li key={i.rowNumber}>Linha {i.rowNumber}: {i.message}</li>)}
                {preview.parsed.issues.length > 8 && <li>E mais {preview.parsed.issues.length - 8}.</li>}
              </ul>
            </div>
          )}
          <div className="actions end">
            <button onClick={() => setPreview(null)}>Cancelar</button>
            <button className="primary" disabled={busy} onClick={confirm}>Importar {plural(preview.parsed.records.length, 'linha', 'linhas')}</button>
          </div>
        </>
      )}

      {!preview && loadedMonths.length > 0 && (
        <div className="actions">
          <span className="muted">Gravado: {describeRange({ from: loadedMonths[0], to: loadedMonths.at(-1)! })} ({plural(loadedMonths.length, 'mês', 'meses')}).</span>
          <button className="link danger-text" onClick={() => setClearing(true)}>Apagar vendas</button>
        </div>
      )}
      {clearing && (
        <ConfirmDialog title="Apagar vendas" danger confirmLabel="Apagar vendas"
          acknowledge="Entendo que todas as vendas gravadas serão apagadas."
          onConfirm={async () => { await clearSales(); setDone('') }} onClose={() => setClearing(false)}>
          <p>Apaga todas as vendas importadas neste navegador. Lojas, concorrentes e as ligações filial × loja não mudam.</p>
        </ConfirmDialog>
      )}
    </section>
  )
}
