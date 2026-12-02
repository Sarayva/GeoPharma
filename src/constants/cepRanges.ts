/**
 * Faixas de CEP (5 primeiros dígitos) das cidades com loja. Cidade fora da tabela não gera aviso.
 * Chave: nome do município sem acento, em maiúsculas.
 */
export const CEP_RANGES: Record<string, [number, number]> = {
  MARINGA: [87000, 87109],
  SARANDI: [87110, 87119],
  PAICANDU: [87140, 87149],
  'CAMPO MOURAO': [87300, 87309],
  PARANAVAI: [87700, 87719],
  MARIALVA: [86990, 86990],
  MANDAGUARI: [86975, 86975],
  'JANDAIA DO SUL': [86900, 86900],
  LOANDA: [87900, 87900],
  'TERRA BOA': [87240, 87240],
  TAPEJARA: [87430, 87430],
  'PORTO RICO': [87950, 87950],
}
