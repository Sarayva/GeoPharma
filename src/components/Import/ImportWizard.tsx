import { useEffect, useMemo, useRef, useState } from 'react'
import { FIELD_LABEL, TYPE_LABEL } from '../../constants/establishment'
import { detectHeader, IMPORT_FIELDS, suggestMapping, type ColumnMapping } from '../../services/excel/columnMapping'
import { buildImport, validateRows, type ImportRow, type RowAction } from '../../services/excel/validateImport'
import { WorkbookReader, type SheetRow } from '../../services/excel/workbookReader'
import { downloadTemplate } from '../../services/export/excelExport'
import { newId, saveImport } from '../../services/storage/establishments'
import { requestPersistence } from '../../services/storage/settings'
import type { Establishment, EstablishmentType } from '../../types/establishment'
import { errorMessage, plural } from '../../utils/text'
import { TypeMark } from '../Common/TypeMark'
import { ReviewTable } from './ReviewTable'

type Step = 'file' | 'columns' | 'review' | 'done'

export function ImportWizard({ items }: { items: Establishment[] }) {
  const [step, setStep] = useState<Step>('file')
  const [type, setType] = useState<EstablishmentType>('OWN')
  const [file, setFile] = useState<File | null>(null)
  const [sheets, setSheets] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const [rows, setRows] = useState<SheetRow[]>([])
  const [headerIndex, setHeaderIndex] = useState(0)
  const [mapping, setMapping] = useState<ColumnMapping>({})
  const [overrides, setOverrides] = useState<Map<number, RowAction>>(new Map())
  const [replaceCoordinates, setReplaceCoordinates] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState('')
  const reader = useRef<WorkbookReader | null>(null)

  useEffect(() => () => reader.current?.dispose(), [])

  const body = useMemo(() => rows.slice(headerIndex + 1), [rows, headerIndex])
  const header = rows[headerIndex]?.cells ?? []
  const review = useMemo(
    () => (step === 'review' ? validateRows(body, mapping, type, items) : []),
    [step, body, mapping, type, items],
  )
  const actionOf = (r: ImportRow): RowAction => {
    const chosen = overrides.get(r.rowNumber)
    return chosen && r.actions.includes(chosen) ? chosen : r.actions[0]
  }

  const chooseHeader = (i: number, source = rows) => {
    setHeaderIndex(i)
    setMapping(suggestMapping(source[i]?.cells ?? []))
  }

  const guard = async (task: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const loadSheet = async (name: string) => {
    const data = await reader.current!.readSheet(name)
    setSheet(name)
    setRows(data)
    chooseHeader(detectHeader(data), data)
  }

  const open = (f: File) => guard(async () => {
    reader.current?.dispose()
    reader.current = new WorkbookReader()
    const names = await reader.current.open(f)
    if (!names.length) throw new Error('A planilha não possui abas.')
    await loadSheet(names[0])
    setSheets(names)
    setFile(f)
    setStep('columns')
  })

  const restart = () => {
    reader.current?.dispose()
    reader.current = null
    setStep('file')
    setFile(null)
    setRows([])
    setOverrides(new Map())
    setReplaceCoordinates(false)
    setError('')
  }

  const confirm = () => guard(async () => {
    const id = newId()
    const result = buildImport(review, actionOf, replaceCoordinates, id)
    await saveImport(result.records, {
      id,
      fileName: file!.name,
      sheetName: sheet,
      type,
      importedAt: new Date().toISOString(),
      created: result.created,
      updated: result.updated,
      skipped: result.skipped,
    })
    requestPersistence()
    setSummary(`${plural(result.created, 'registro criado', 'registros criados')}, ${plural(result.updated, 'atualizado', 'atualizados')} e ${plural(result.skipped, 'ignorado', 'ignorados')}.`)
    setStep('done')
  })

  const toWrite = review.filter((r) => actionOf(r) === 'create' || actionOf(r) === 'update').length
  // Possíveis duplicidades precisam de decisão explícita antes de confirmar.
  const awaitingReview = review.filter((r) => actionOf(r) === 'review').length
  const updatesWithCoordinates = review.some(
    (r) => actionOf(r) === 'update' && r.data.latitude !== null && r.match?.latitude != null,
  )

  return (
    <section className="card">
      <h2>Importar planilha</h2>
      {error && <p className="notice error" role="alert">{error}</p>}

      {step === 'file' && (
        <>
          <fieldset className="radio-row" disabled={busy}>
            <legend>O que a planilha contém?</legend>
            {(['OWN', 'COMPETITOR'] as const).map((t) => (
              <label key={t} className="check">
                <input type="radio" name="type" checked={type === t} onChange={() => setType(t)} />
                <TypeMark type={t} />
              </label>
            ))}
          </fieldset>
          <label className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !busy) open(f) }}>
            <input type="file" accept=".xlsx,.xls,.csv" disabled={busy} data-testid="import-file"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) open(f) }} />
            <strong>{busy ? 'Lendo planilha…' : 'Escolha um arquivo ou arraste até aqui'}</strong>
            <span className="muted">XLSX, XLS ou CSV. O arquivo não sai deste computador.</span>
          </label>
          <button className="link" onClick={() => downloadTemplate().catch((e) => setError(errorMessage(e)))}>Baixar planilha modelo</button>
        </>
      )}

      {step === 'columns' && (
        <>
          <p className="muted">{file?.name} · {TYPE_LABEL[type]} · {plural(body.length, 'linha', 'linhas')}</p>
          <div className="filter-bar">
            <label className="field">
              <span>Aba</span>
              <select value={sheet} disabled={busy} onChange={(e) => guard(() => loadSheet(e.target.value))}>
                {sheets.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Linha do cabeçalho</span>
              <select value={headerIndex} onChange={(e) => chooseHeader(Number(e.target.value))}>
                {rows.slice(0, 20).map((r, i) => <option key={r.rowNumber} value={i}>{r.rowNumber}: {r.cells.filter(Boolean).slice(0, 3).join(' | ').slice(0, 50)}</option>)}
              </select>
            </label>
          </div>
          {rows.length === 0 ? <p className="notice warning">Esta aba está vazia.</p> : (
            <>
              <h3>Associe as colunas</h3>
              <div className="mapping">
                {IMPORT_FIELDS.map((f) => (
                  <label key={f} className="field">
                    <span>{FIELD_LABEL[f]}{f === 'name' && ' *'}</span>
                    <select value={mapping[f] ?? ''} data-testid={`map-${f}`}
                      onChange={(e) => setMapping({ ...mapping, [f]: e.target.value === '' ? undefined : Number(e.target.value) })}>
                      <option value="">Não importar</option>
                      {header.map((h, i) => <option key={i} value={i}>{h || `Coluna ${i + 1}`}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              <h3>Prévia da planilha</h3>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Linha</th>{header.map((h, i) => <th key={i}>{h || `Coluna ${i + 1}`}</th>)}</tr></thead>
                  <tbody>
                    {body.slice(0, 5).map((r) => (
                      <tr key={r.rowNumber}><td>{r.rowNumber}</td>{header.map((_, i) => <td key={i}>{r.cells[i]}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <div className="actions end">
            <button onClick={restart}>Cancelar</button>
            <button className="primary" disabled={busy || mapping.name === undefined || !body.length}
              onClick={() => { setOverrides(new Map()); setStep('review') }}>Validar dados</button>
          </div>
          {mapping.name === undefined && <p className="muted">Associe a coluna de nome para continuar.</p>}
        </>
      )}

      {step === 'review' && (
        <>
          <ReviewTable rows={review} actionOf={actionOf}
            onAction={(list, action) => {
              const next = new Map(overrides)
              for (const r of list) if (r.actions.includes(action)) next.set(r.rowNumber, action)
              setOverrides(next)
            }} />
          {updatesWithCoordinates && (
            <label className="check">
              <input type="checkbox" checked={replaceCoordinates} onChange={(e) => setReplaceCoordinates(e.target.checked)} />
              Substituir as coordenadas já cadastradas pelas da planilha
            </label>
          )}
          <div className="actions end">
            <button onClick={restart}>Cancelar</button>
            <button onClick={() => setStep('columns')}>Voltar</button>
            {awaitingReview > 0 && <span className="muted">Revise {plural(awaitingReview, 'linha', 'linhas')} para continuar.</span>}
            <button className="primary" disabled={busy || toWrite === 0 || awaitingReview > 0} onClick={confirm}>
              Importar {plural(toWrite, 'registro', 'registros')}
            </button>
          </div>
        </>
      )}

      {step === 'done' && (
        <>
          <p className="notice success" role="status">Importação concluída: {summary}</p>
          <div className="actions">
            <a className="button primary" href="#/mapa">Ver no mapa</a>
            <button onClick={restart}>Importar outra planilha</button>
          </div>
        </>
      )}
    </section>
  )
}
