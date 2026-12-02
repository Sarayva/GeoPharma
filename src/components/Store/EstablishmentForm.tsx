import { useEffect, useId, useState, type FormEvent } from 'react'
import { CATEGORIES, EMPTY_DATA, FIELD_LABEL, STATES } from '../../constants/establishment'
import { canGeocode, geocode } from '../../services/geocoding/geocoder'
import { formatCnpj, formatZip, normalizeData } from '../../services/validation/normalize'
import { recordIssues } from '../../services/validation/rules'
import type { EstablishmentData, LocationSource, Position, TextField } from '../../types/establishment'
import { checkCoordinates } from '../../utils/coordinates'
import { errorMessage } from '../../utils/text'
import { IssueList } from '../Common/IssueList'

interface Props {
  initial: EstablishmentData
  /** Posição marcada no mapa; ao mudar, atualiza latitude e longitude. */
  picked?: Position | null
  brands: string[]
  submitLabel: string
  onPosition?: (p: Position | null) => void
  onSubmit: (data: EstablishmentData) => Promise<void>
  onCancel: () => void
}

/** Formulário único para lojas próprias e concorrentes. */
export function EstablishmentForm({ initial, picked, brands, submitLabel, onPosition, onSubmit, onCancel }: Props) {
  const uid = useId()
  // CNPJ e CEP são gravados só com dígitos e exibidos formatados.
  const [form, setForm] = useState<EstablishmentData>(() => ({
    ...EMPTY_DATA, ...initial, externalCode: formatCnpj(initial.externalCode), zipCode: formatZip(initial.zipCode),
  }))
  const [lat, setLat] = useState(() => initial.latitude?.toString() ?? '')
  const [lng, setLng] = useState(() => initial.longitude?.toString() ?? '')
  const [source, setSource] = useState<LocationSource | null>(initial.locationSource)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [found, setFound] = useState<Position | null>(null)

  const apply = (p: Position, from: LocationSource) => {
    setLat(String(p.latitude))
    setLng(String(p.longitude))
    setSource(from)
    setFound(null)
    onPosition?.(p)
  }

  useEffect(() => {
    if (!picked) return
    setLat(String(picked.latitude))
    setLng(String(picked.longitude))
    setSource('MANUAL')
  }, [picked])

  const typeCoordinate = (axis: 'lat' | 'lng', value: string) => {
    const a = axis === 'lat' ? value : lat
    const b = axis === 'lng' ? value : lng
    if (axis === 'lat') setLat(value)
    else setLng(value)
    setSource('MANUAL')
    const check = checkCoordinates(a, b)
    onPosition?.(check.kind === 'ok' ? check.position : null)
  }

  const locate = async () => {
    setError('')
    setMessage('')
    setFound(null)
    if (!canGeocode(form)) return setError('Informe ao menos o município e o logradouro ou endereço.')
    setBusy(true)
    try {
      const p = await geocode(form)
      if (!p) setError('Endereço não encontrado com precisão. Ajuste o endereço ou marque a posição no mapa.')
      else if (checkCoordinates(lat, lng).kind === 'ok') setFound(p)
      else {
        apply(p, 'GEOCODING')
        setMessage('Endereço localizado. Confira a posição antes de salvar.')
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    const { data, problem } = assemble()
    if (!data.name) return setError('Informe o nome do estabelecimento.')
    if (problem) return setError(`${problem}.`)
    setBusy(true)
    try {
      await onSubmit(data)
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  /** Registro como será gravado: normalizado, com as coordenadas e a origem resolvidas. */
  function assemble(): { data: EstablishmentData; problem: string } {
    const data = normalizeData(form)
    const check = checkCoordinates(lat, lng)
    const position = check.kind === 'ok' ? check.position : null
    const sameAsBefore = position && initial.latitude === position.latitude && initial.longitude === position.longitude
    Object.assign(data, position ?? { latitude: null, longitude: null })
    data.locationSource = !position ? null : sameAsBefore && source === 'MANUAL' ? initial.locationSource : source
    // Posição inalterada mantém a conferência; posição definida à mão é conferida agora;
    // posição vinda da geocodificação ainda precisa ser conferida.
    data.locationConfirmedAt = !position ? null
      : sameAsBefore ? (initial.locationConfirmedAt ?? null)
      : source === 'MANUAL' ? new Date().toISOString()
      : null
    return { data, problem: check.kind === 'invalid' ? check.message : '' }
  }
  // Mesmas regras da importação, recalculadas enquanto o usuário digita.
  const preview = recordIssues(assemble().data).filter((i) => i.code !== 'NAME_MISSING')

  const text = (f: TextField, className = '', list?: string[]) => (
    <label className={`field ${className}`}>
      <span>{FIELD_LABEL[f]}{f === 'name' && ' *'}</span>
      <input value={form[f]} list={list ? `${uid}-${f}` : undefined} onChange={(e) => setForm({ ...form, [f]: e.target.value })} />
      {list && <datalist id={`${uid}-${f}`}>{list.map((o) => <option key={o} value={o} />)}</datalist>}
    </label>
  )

  return (
    <form className="form-grid" onSubmit={submit}>
      {text('name', 'full')}
      {text('brand', 'half', brands)}
      {text('category', 'half', CATEGORIES)}
      {text('externalCode', 'half')}
      {text('zipCode', 'half')}
      {text('street', 'wide')}
      {text('number', 'narrow')}
      {text('neighborhood', 'full')}
      {text('city', 'wide')}
      <label className="field narrow">
        <span>UF</span>
        <select value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}>
          <option value="">—</option>
          {form.state && !STATES.includes(form.state) && <option>{form.state}</option>}
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      {text('address', 'full')}
      <label className="field half">
        <span>Latitude</span>
        <input inputMode="decimal" value={lat} onChange={(e) => typeCoordinate('lat', e.target.value)} />
      </label>
      <label className="field half">
        <span>Longitude</span>
        <input inputMode="decimal" value={lng} onChange={(e) => typeCoordinate('lng', e.target.value)} />
      </label>
      <button type="button" className="full" disabled={busy} onClick={locate}>Localizar pelo endereço</button>
      {found && (
        <div className="notice warning full">
          <p>O registro já tem coordenadas. Substituir pelas do endereço?</p>
          <div className="actions">
            <button type="button" onClick={() => setFound(null)}>Manter atuais</button>
            <button type="button" className="primary" onClick={() => apply(found, 'GEOCODING')}>Substituir</button>
          </div>
        </div>
      )}
      <label className="field full">
        <span>Observações</span>
        <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </label>
      {preview.length > 0 && (
        <div className="pendencies full" aria-live="polite">
          <strong>Pendências ao salvar</strong>
          <IssueList issues={preview} />
        </div>
      )}
      {message && <p className="notice full" role="status">{message}</p>}
      {error && <p className="notice error full" role="alert">{error}</p>}
      <div className="actions end full">
        <button type="button" onClick={onCancel}>Cancelar</button>
        <button className="primary" disabled={busy}>{submitLabel}</button>
      </div>
    </form>
  )
}
