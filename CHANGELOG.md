# Histórico de versões

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), com
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

Análise de concorrência (início da V3), prevista para a 1.4.0.

### Adicionado

- Tela "Concorrência" (novo item no menu): por loja própria, concorrente e loja própria mais próximos, concorrentes em 300 m / 500 m / 1 km, pontuação de pressão (pesos 3 / 2 / 1) e classificação Alta / Média / Baixa por tercis ou limites fixos. Ordenação por coluna, filtros (município, brick, pressão, bandeira do concorrente), linha expandida com os concorrentes até 1 km e "Ver no mapa".
- Aba "Por brick": lojas FSP, concorrentes por bandeira, participação da FSP e pontuação média.
- Exportação Excel com as abas LOJAS, BRICKS e PARAMETROS.
- Raios, pesos e método ajustáveis na tela (valem até recarregar a página).
- Mapa: "Mostrar raios" na loja própria selecionada, concorrentes até 1 km em destaque e seção "Concorrentes próximos" nos detalhes.
- Dashboard: cartão "Pressão competitiva".
- Aviso "distâncias podem estar imprecisas" quando a loja ou um concorrente até 1 km tem coordenada corrigida ou geocodificada não conferida, ou coordenada idêntica a outro registro.

## [1.3.0] - 2026-12-02

Correções de fechamento da V1 (auditoria em `docs/AUDITORIA_V1.md`).

### Adicionado

- Cartão "Proteção dos dados" no Dashboard: data do último backup, alerta quando há alterações depois dele ou quando tem mais de 7 dias, situação do armazenamento do navegador e botão "Gerar backup agora".
- Inativar e reativar registros em vez de excluir: filtro "Situação", inativos fora do mapa e das contagens, coluna ATIVO no Excel.
- Esc cancela posicionar, ajustar posição e cadastrar concorrente.
- Data de conferência da posição ("Posição confirmada em dd/mm/aaaa").
- Campo de importação "Pendências (acrescentar às observações)", reconhecido pela coluna PENDENCIAS; coordenadas avisadas como corrigidas entram na fila de conferência.
- Seção "Backup e restauração" no README e PROJECT_SPEC 1.1.

### Alterado

- Na atualização por planilha, as observações se acumulam em vez de serem substituídas.
- "Confirmar posição" grava a data da conferência e mantém a origem da localização.
- Restaurar um backup registra a data dele no cartão de proteção.

### Corrigido

- Linha repetida na planilha não volta mais para "Revisar" na reimportação.

## [1.2.0] - 2026-12-02

### Adicionado

- Regras de validação centralizadas (`src/services/validation/`), usadas na importação e na edição. As pendências são calculadas a partir do registro e somem quando o campo é corrigido.
- Níveis de pendência: erro (não importa), bloqueante (importa, fora do mapa) e aviso.
- Avisos de CNPJ ausente ou com dígito inválido, CEP ausente, sem 8 dígitos ou fora da faixa da cidade, número ausente e coordenada idêntica a outro registro.
- Correção automática de coordenadas com separador decimal perdido ou sinal positivo, marcada como "Corrigida automaticamente" até ser confirmada no mapa ("Confirmar posição").
- Possíveis duplicidades (mesmo endereço, mesma bandeira a menos de 80 m) ficam em "Revisar" e impedem confirmar a importação até a decisão.
- Selo de pendências e filtro "Só com pendências" em Lojas, pendências nos detalhes e no formulário, e indicador "Registros com pendências" no Dashboard.

### Alterado

- CNPJ e CEP passam a ser gravados só com dígitos e exibidos formatados; cidades do PR com a grafia oficial do IBGE. Os dados já gravados são convertidos ao abrir a nova versão.
- Coordenadas fora do Paraná continuam gravadas, mas não aparecem no mapa.
- Duplicidade por CNPJ (ou mesmo nome e endereço) com registro já gravado agora tem "Atualizar existente" como padrão.

## [1.1.0] - 2026-12-02

### Adicionado

- Camada de bricks IQVIA no mapa (15 bricks, cobrindo por completo as cidades com loja), com rótulos, controle de visibilidade e popup com a contagem de lojas próprias e concorrentes.
- Brick de cada estabelecimento, calculado a partir das coordenadas: exibido nos detalhes, disponível como filtro no Mapa e em Lojas e exportado no Excel (BRICK_CODIGO e BRICK_NOME).
- Script `npm run build:bricks`, que gera o GeoJSON dos bricks a partir do KML da IQVIA.

## [1.0.0] - 2026-12-01

Primeira versão: mapeamento geográfico da rede e da concorrência.

### Adicionado

- Dashboard com totais, municípios, registros sem coordenadas e última atualização.
- Mapa com lojas próprias e concorrentes, agrupamento, camadas, filtros e pesquisa.
- Cadastro de concorrentes pelo mapa e correção manual de posições.
- Importação de XLSX, XLS e CSV com associação de colunas, validação e tratamento de duplicidades.
- Geocodificação por endereço, com serviço configurável (desativada por padrão).
- Listagem, edição e exclusão de estabelecimentos.
- Exportação Excel, backup JSON e restauração por mesclagem ou substituição.
- Armazenamento local no navegador e temas claro e escuro.
