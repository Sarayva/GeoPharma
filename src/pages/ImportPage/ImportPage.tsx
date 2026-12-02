import { BackupPanel } from '../../components/Import/BackupPanel'
import { GeocodingPanel } from '../../components/Import/GeocodingPanel'
import { ImportHistory } from '../../components/Import/ImportHistory'
import { ImportWizard } from '../../components/Import/ImportWizard'
import { SalesImport } from '../../components/Sales/SalesImport'
import { useSales } from '../../hooks/useSales'
import type { Establishment } from '../../types/establishment'

export default function ImportPage({ items }: { items: Establishment[] }) {
  const sales = useSales(items)
  return (
    <div className="page">
      <h1>Importações</h1>
      <ImportWizard items={items} />
      <SalesImport loadedMonths={[...sales.months, ...sales.openMonths]} />
      <div className="columns">
        <GeocodingPanel items={items} />
        <BackupPanel items={items} />
      </div>
      <ImportHistory items={items} />
    </div>
  )
}
