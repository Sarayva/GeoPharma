import type { EstablishmentData, EstablishmentType, LocationSource, TextField } from '../types/establishment'

export const TYPE_LABEL: Record<EstablishmentType, string> = {
  OWN: 'Loja própria',
  COMPETITOR: 'Concorrente',
}

export const LOCATION_LABEL: Record<LocationSource, string> = {
  COORDINATES: 'Coordenadas informadas',
  GEOCODING: 'Geocodificação do endereço',
  MANUAL: 'Definida manualmente',
  AUTO_CORRECTED: 'Corrigida automaticamente',
}

/** Sugestões de categoria. O campo é livre; este é o único lugar a alterar. */
export const CATEGORIES = ['Rede de farmácias', 'Farmácia independente', 'Drogaria', 'Outros']

export const STATES = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA',
  'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
]

export const TEXT_FIELDS: TextField[] = [
  'externalCode', 'name', 'brand', 'category', 'address', 'street', 'number',
  'neighborhood', 'city', 'state', 'zipCode', 'notes',
]

export const FIELD_LABEL: Record<TextField | 'latitude' | 'longitude' | 'sheetNotes', string> = {
  externalCode: 'Código',
  name: 'Nome',
  brand: 'Bandeira',
  category: 'Categoria',
  address: 'Endereço completo',
  street: 'Logradouro',
  number: 'Número',
  neighborhood: 'Bairro',
  city: 'Município',
  state: 'Estado (UF)',
  zipCode: 'CEP',
  notes: 'Observações',
  latitude: 'Latitude',
  longitude: 'Longitude',
  sheetNotes: 'Pendências (acrescentar às observações)',
}

export const EMPTY_DATA: EstablishmentData = {
  externalCode: '', name: '', type: 'COMPETITOR', brand: '', category: '', address: '',
  street: '', number: '', neighborhood: '', city: '', state: '', zipCode: '',
  latitude: null, longitude: null, locationSource: null, locationConfirmedAt: null, notes: '',
}
