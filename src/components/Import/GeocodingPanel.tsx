import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { canGeocode, geocode, NOMINATIM_PUBLIC } from '../../services/geocoding/geocoder'
import { setGeocodedPosition } from '../../services/storage/establishments'
import { getGeocodingSettings, saveGeocodingSettings } from '../../services/storage/settings'
import type { Establishment } from '../../types/establishment'
import { isActive, isUnlocated } from '../../utils/establishment'
import { errorMessage, plural } from '../../utils/text'

/** Interrompe o lote após falhas seguidas do serviço, em vez de insistir. */
const MAX_FAILURES = 3

export function GeocodingPanel({ items }: { items: Establishment[] }) {
  const settings = useLiveQuery(getGeocodingSettings, [])
  const [endpoint, setEndpoint] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  const unlocated = items.filter((e) => isActive(e) && isUnlocated(e))
  const pending = unlocated.filter(canGeocode)
  const value = endpoint ?? settings?.endpoint ?? ''
  const enabled = Boolean(settings?.endpoint)

  const save = async () => {
    setError('')
    setMessage('')
    try {
      await saveGeocodingSettings({ endpoint: value.trim() })
      setEndpoint(null)
      setMessage(value.trim() ? 'Serviço configurado.' : 'Geocodificação desativada.')
    } catch (e) {
      setError(`Endereço do serviço inválido. ${errorMessage(e)}`)
    }
  }

  const run = async () => {
    const abort = new AbortController()
    controller.current = abort
    const list = pending
    let found = 0
    let notFound = 0
    let failures = 0
    let consecutive = 0
    setError('')
    setMessage('')
    for (let i = 0; i < list.length && !abort.signal.aborted; i++) {
      setProgress({ done: i, total: list.length })
      try {
        const p = await geocode(list[i], abort.signal)
        if (abort.signal.aborted) break
        if (p && (await setGeocodedPosition(list[i].id, p))) found++
        else if (!p) notFound++
        consecutive = 0
      } catch (e) {
        if (abort.signal.aborted) break
        failures++
        if (++consecutive >= MAX_FAILURES) {
          setError(`Processo interrompido após falhas seguidas: ${errorMessage(e)}`)
          break
        }
      }
    }
    setProgress(null)
    setMessage(`${plural(found, 'endereço localizado', 'endereços localizados')}, ${plural(notFound, 'não encontrado', 'não encontrados')}${failures ? ` e ${plural(failures, 'falha', 'falhas')} do serviço` : ''}.`)
  }

  return (
    <section className="card">
      <h2>Localizar por endereço</h2>
      <p>{unlocated.length
        ? `${plural(unlocated.length, 'registro', 'registros')} sem coordenadas; ${plural(pending.length, 'tem', 'têm')} endereço suficiente para busca.`
        : 'Todos os registros têm coordenadas.'}</p>
      {progress ? (
        <>
          <progress value={progress.done} max={progress.total} />
          <p className="muted" role="status">{progress.done} de {progress.total}. Mantenha esta tela aberta.</p>
          <button onClick={() => controller.current?.abort()}>Interromper</button>
        </>
      ) : (
        <div className="actions">
          <button className="primary" disabled={!enabled || !pending.length} onClick={run}>Localizar {plural(pending.length, 'registro', 'registros')}</button>
          {unlocated.length > 0 && <a className="button" href="#/lojas?sem-local">Posicionar manualmente</a>}
        </div>
      )}
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <details open={settings && !enabled ? true : undefined}>
        <summary>Serviço de geocodificação: {enabled ? new URL(settings!.endpoint).host : 'desativado'}</summary>
        <p className="muted">
          Informe um serviço aprovado pela empresa e compatível com a busca do Nominatim. Somente o endereço
          é enviado; nome, código e bandeira nunca saem do navegador.
        </p>
        <label className="field">
          <span>URL de busca</span>
          <input type="url" value={value} placeholder="https://servidor/search" disabled={!!progress} onChange={(e) => setEndpoint(e.target.value)} />
        </label>
        <div className="actions">
          <button disabled={!!progress} onClick={save}>Salvar serviço</button>
          <button className="link" disabled={!!progress} onClick={() => setEndpoint(NOMINATIM_PUBLIC)}>Preencher com o Nominatim público</button>
        </div>
        <p className="muted">
          O Nominatim público aceita até 1 consulta por segundo e não permite uso em massa. Para grandes volumes,
          use um servidor próprio ou contratado. <a href="https://operations.osmfoundation.org/policies/nominatim/" target="_blank" rel="noreferrer">Política de uso</a>.
          Resultados: © colaboradores do OpenStreetMap.
        </p>
      </details>
    </section>
  )
}
