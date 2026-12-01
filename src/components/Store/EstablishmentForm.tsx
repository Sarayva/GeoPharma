import { useEffect, useId, useState, type FormEvent } from 'react'
import { CATEGORIES, EMPTY_DATA, FIELD_LABEL, STATES, TEXT_FIELDS } from '../../constants/establishment'
import { canGeocode, geocode } from '../../services/geocoding/geocoder'
import type { EstablishmentData, LocationSource, Position, TextField } from '../../types/establishment'
import { checkCoordinates, getPosition } from '../../utils/coordinates'
import { errorMessage } from '../../utils/text'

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
  const [form, setForm] = useState<EstablishmentData>(() => ({ ...EMPTY_DATA, ...initial }))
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
    const data = { ...form }
    for (const f of TEXT_FIELDS) data[f] = data[f].trim()
    if (!data.name) return setError('Informe o nome do estabelecimento.')
    const check = checkCoordinates(lat, lng)
    if (check.kind === 'invalid') return setError(`${check.message}.`)
    const position = check.kind === 'ok' ? check.position : null
    const before = getPosition(initial)
    const same = position && before && position.latitude === before.latitude && position.longitude === before.longitude
    Object.assign(data, position ?? { latitude: null, longitude: null })
    data.locationSource = !position ? null : same && source === 'MANUAL' ? initial.locationSource : source
    setBusy(true)
    try {
      await onSubmit(data)
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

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
      {message && <p className="notice full" role="status">{message}</p>}
      {error && <p className="notice error full" role="alert">{error}</p>}
      <div className="actions end full">
        <button type="button" onClick={onCancel}>Cancelar</button>
        <button className="primary" disabled={busy}>{submitLabel}</button>
      </div>
    </form>
  )
}
