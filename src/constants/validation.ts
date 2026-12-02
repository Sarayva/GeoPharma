/**
 * Área de atuação: retângulo aproximado do Paraná. Registros fora dele são importados, mas
 * não aparecem no mapa. Ao expandir a rede para outro estado, ajuste aqui.
 */
export const OPERATING_AREA = {
  name: 'Paraná',
  minLat: -26.8,
  maxLat: -22.4,
  minLng: -54.7,
  maxLng: -48.0,
}

/** Distância para "mesma bandeira muito próxima" (possível duplicidade). */
export const NEARBY_DUPLICATE_METERS = 80

/** Casas decimais para considerar duas coordenadas idênticas. */
export const IDENTICAL_COORDINATE_DECIMALS = 5
