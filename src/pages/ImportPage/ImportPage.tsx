import { BackupPanel } from '../../components/Import/BackupPanel'
import { GeocodingPanel } from '../../components/Import/GeocodingPanel'
import { ImportHistory } from '../../components/Import/ImportHistory'
import { ImportWizard } from '../../components/Import/ImportWizard'
import type { Establishment } from '../../types/establishment'

export default function ImportPage({ items }: { items: Establishment[] }) {
  return (
    <div className="page">
      <h1>Importações</h1>
      <ImportWizard items={items} />
      <div className="columns">
        <GeocodingPanel items={items} />
        <BackupPanel items={items} />
      </div>
      <ImportHistory />
    </div>
  )
}
