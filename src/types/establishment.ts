export type EstablishmentType = 'OWN' | 'COMPETITOR'
/** AUTO_CORRECTED: corrigida na importação (separador ou sinal); pede conferência no mapa. */
export type LocationSource = 'COORDINATES' | 'GEOCODING' | 'MANUAL' | 'AUTO_CORRECTED'

/** Formato interno único, independente da origem do dado (seção 6 da especificação). */
export interface Establishment {
  id: string
  externalCode: string
  name: string
  type: EstablishmentType
  brand: string
  category: string
  address: string
  street: string
  number: string
  neighborhood: string
  city: string
  state: string
  zipCode: string
  /** `null` enquanto o registro não tiver localização. */
  latitude: number | null
  longitude: number | null
  locationSource: LocationSource | null
  /**
   * Quando alguém conferiu a posição no mapa (posição manual ou "Confirmar posição").
   * null quando a coordenada veio de planilha ou geocodificação e ainda não foi conferida.
   * Registros anteriores à 1.3.0 podem não ter o campo (tratado como null).
   */
  locationConfirmedAt: string | null
  notes: string
  /** false = inativado: fica fora do mapa e das contagens, mas não é apagado. */
  active: boolean
  /** Importação que criou o registro (desde a 1.4.0; ausente nos anteriores e nos cadastrados à mão). */
  importId?: string
  createdAt: string
  updatedAt: string
}

/** Dados editáveis: tudo que não é controlado pelo armazenamento. */
export type EstablishmentData = Omit<Establishment, 'id' | 'createdAt' | 'updatedAt' | 'active' | 'importId'>

export type TextField =
  | 'externalCode' | 'name' | 'brand' | 'category' | 'address' | 'street' | 'number'
  | 'neighborhood' | 'city' | 'state' | 'zipCode' | 'notes'

export interface Position {
  latitude: number
  longitude: number
}

export interface ImportRecord {
  id: string
  fileName: string
  sheetName: string
  /** SALES: planilha de vendas (created = filial-mês novos, updated = substituídos). */
  type: EstablishmentType | 'SALES'
  importedAt: string
  created: number
  updated: number
  skipped: number
  /** Quando a importação foi desfeita (registros criados por ela apagados). */
  undoneAt?: string
  /** Tipo original, quando o tipo foi corrigido depois ("Mudar para…"). */
  originalType?: EstablishmentType
}

export interface GeocodingSettings {
  /** Endpoint de busca compatível com a API do Nominatim; vazio = desativado. */
  endpoint: string
}
