# Auditoria de fechamento da V1 — GeoPharma

**Data:** 02/12/2026
**Estado auditado:** branch `feat/validacao` (versão 1.1.0 publicada + validação ainda não publicada, prevista para 1.2.0)
**Escopo:** PROJECT_SPEC.md (seção 14) e decisões tomadas durante o desenvolvimento. Nenhum código foi alterado nesta auditoria.

## 1. Resumo

| Seção | ✅ | ⚠️ | ❌ |
|---|---:|---:|---:|
| Saúde do projeto (5) | 4 | 1 | 0 |
| Critérios de aceite da V1 (16) | 15 | 1 | 0 |
| Itens combinados (14) | 9 | 3 | 2 |
| Teste de ponta a ponta (10) | 8 | 2 | 0 |
| Qualidade e privacidade (6) | 5 | 1 | 0 |
| Documentação (2) | 1 | 1 | 0 |
| **Total (53)** | **42** | **9** | **2** |

**A V1 pode ser considerada fechada em relação à especificação original**: os 16 critérios da seção 14 foram atendidos. A única ressalva é a geocodificação, que está implementada mas depende de um serviço aprovado pela empresa.

Antes de declarar a versão encerrada, recomenda-se:

1. publicar a validação (hoje sem commit) como 1.2.0;
2. corrigir os dois problemas de gravidade Média: a linha repetida que volta para "Revisar" na reimportação (P1) e a falta da data do último backup (P2);
3. decidir se os dois itens ❌ ("inativar em vez de excluir" e `locationConfirmedAt`) entram agora ou na próxima versão. Eles não fizeram parte das tarefas combinadas até aqui.

## 2. Resultado por item

### 2.1 Saúde do projeto

| Item | Status | Evidência | Observação |
|---|---|---|---|
| `npm run build` | ✅ | Concluído em 0,5 s, sem erros nem avisos | O pedaço do mapa tem 1,1 MB (o MapLibre), mas é carregado só ao abrir o Mapa. O aviso de tamanho foi desligado de propósito em `vite.config.ts` |
| Checagem de tipos | ✅ | `tsc --noEmit`: 0 erros | TypeScript 7 |
| Lint | ⚠️ | Não configurado: sem ESLint e sem script `lint` | Ver P8 |
| Testes | ✅ | Vitest: **42 passam, 0 falham** | Cobrem leitura de planilhas, validação, duplicidades, filtros, backup, geocodificação e bricks |
| `npm run build:bricks` | ✅ | 15 bricks, 16.167 → 6.314 vértices, 136,8 KB | A saída gerada é idêntica, byte a byte, ao arquivo versionado |

Outros pontos verificados:

- **Avisos relevantes:** nenhum. `npm audit`: 0 vulnerabilidades. Há atualizações de correção disponíveis para `vite` (8.4.1) e `@vitejs/plugin-react` (6.3.1).
- **Dependências sem uso:** nenhuma.
- **`console.log` esquecidos:** nenhum. Há um `console.warn` intencional para erros do mapa ([MapView.tsx](../src/components/Map/MapView.tsx)), e o script de bricks imprime o resumo de propósito.
- **`any`:** nenhum uso.
- **Código morto:**
  - `getBrickForPoint` ([bricks.ts](../src/services/bricks/bricks.ts)) foi pedido pela tarefa dos bricks, mas o app usa `findBrick` diretamente;
  - `worstLevel` ([rules.ts](../src/services/validation/rules.ts)) não é usado;
  - outras 19 exportações são usadas só dentro do próprio arquivo. Não é defeito; poderiam deixar de ser exportadas.

### 2.2 Critérios de aceite da V1 (PROJECT_SPEC, seção 14)

| Critério | Status | Como foi verificado / evidência |
|---|---|---|
| Abre e funciona sem backend próprio | ✅ | Build estático servido por `vite preview`. Rede: só os próprios arquivos, os mapas do OpenFreeMap e o serviço de geocodificação (seção 5) |
| Mapa carregado corretamente | ✅ | Capturas nos temas claro e escuro. Sem mapa base, os marcadores continuam visíveis e aparece um aviso (`MapView`, `blankStyle`) |
| Importar lojas próprias por Excel | ✅ | `ENDEREÇOS SAO PAULO.xlsx`: 48 linhas, colunas reconhecidas sozinhas, 48 criadas |
| Importar concorrentes por Excel | ✅ | `CONCORRENTES_UNIFICADO.xlsx`: 122 linhas, 121 criadas e 1 duplicata ignorada (passo 2) |
| Reconhecer coordenadas existentes | ✅ | Colunas LATITUDE/LONGITUDE mapeadas sozinhas. Os 166 registros com coordenadas foram plotados e marcados como "Coordenadas informadas" |
| Localizar por endereço | ⚠️ | **Implementado** (`services/geocoding/geocoder.ts`), em lote e no formulário, **desativado por padrão**. Aceita qualquer serviço compatível com o Nominatim. A sugestão é o Nominatim público, que não permite uso em massa. Testado só com um serviço simulado; falta definir o serviço aprovado |
| Registros sem localização ficam disponíveis para correção | ✅ | Filtro "Localização → Sem coordenadas" em Lojas, botão "Posicionar" e "Localizar por endereço" (passo 5) |
| Cadastrar concorrente clicando no mapa | ✅ | "Cadastrar concorrente", depois um clique no mapa, preenche latitude e longitude (`NewCompetitor`) e avisa sobre duplicidade |
| Identificação visual diferente | ✅ | Própria: círculo verde com cruz. Concorrente: losango laranja. A mesma marca (`TypeMark`) aparece em todas as telas; os agrupamentos mostram as duas cores |
| Pesquisar por nome ou código | ✅ | Sem diferenciar acento ou maiúscula; o CNPJ é encontrado com ou sem pontuação (`applyFilters`) |
| Filtrar por município, bandeira e categoria | ✅ | Também por estado, tipo, brick, localização e pendências. Testado com "Bandeira = Nissei" (passo 9) |
| Consultar e editar detalhes | ✅ | Painel de detalhes no mapa e formulário de edição no mapa e em Lojas (passo 6) |
| Dados permanecem após fechar o navegador | ✅ | Passo 10: as contagens se mantiveram iguais depois de fechar e reabrir o navegador |
| Exportar (todos e filtrados) | ✅ | Excel completo com 169 linhas; filtrado (Nissei) com 32 linhas, as mesmas da tela (passo 9) |
| Backup JSON e restauração (substituir e mesclar, com confirmação) | ✅ | Passo 8: limpar, restaurar e as contagens ficaram idênticas. A substituição exige marcar "Entendo que os dados atuais serão apagados" (testado na V1) |
| Erros de importação não corrompem dados | ✅ | Arquivo corrompido é recusado sem gravar nada. A importação é gravada numa única transação (`saveImport`) |

### 2.3 Itens combinados além da especificação

| Item | Status | Evidência / observação |
|---|---|---|
| Validação centralizada, usada na importação e na edição | ✅ | `src/services/validation/` (`rules.ts`, `normalize.ts`, `duplicates.ts`, `address.ts`). Usada em `validateImport.ts` e em `EstablishmentForm.tsx` ("Pendências ao salvar") |
| Normalização: CNPJ, CEP, cidade, espaços, separador decimal | ✅ | `normalizeData` e `parseCoordinate`. A conversão dos dados antigos (Dexie v2) foi testada: os 169 registros foram preservados |
| Regras: sem coordenada, fora do PR, dígito do CNPJ, formato e faixa do CEP, número, coordenada reescalada, sinal invertido | ✅ | `recordIssues` e `parseCoordinate`, com testes unitários. A planilha real não tinha mais coordenadas a corrigir (ver 4.2) |
| Duplicidades e "Revisar" | ⚠️ | Mesmo CNPJ, mesmo endereço, mesma bandeira a menos de 80 m e coordenada idêntica funcionam (passo 2). **Problema P1:** uma linha ignorada volta para "Revisar" ao reimportar |
| Pendências calculadas, não gravadas | ✅ | `pendenciesOf` e `usePendencies`. A pendência some ao corrigir o campo (passo 6) |
| Selo, filtro "Só com pendências" e indicador no Dashboard | ✅ | Passo 4: o Dashboard mostrava 35 e o filtro em Lojas, 35 registros |
| Campo `active` (inativar em vez de excluir) | ❌ | **Não implementado.** Não fez parte das tarefas combinadas; hoje existe só "Excluir", com confirmação. Ver P4 |
| Ajuste de posição (arrasto ou clique, cancelar/Esc, MANUAL, `locationConfirmedAt`) | ⚠️ | Arrastar, clicar, o botão Cancelar e a origem "Definida manualmente" funcionam (passo 5). **Faltam** o cancelamento por Esc e o `locationConfirmedAt`; o "Confirmar posição" só muda a origem. Ver P5 |
| Camada de Bricks | ✅ | **15 bricks**, e não 14: o 1870 foi incluído para completar Paranavaí. Liga e desliga, fica abaixo dos marcadores e tem popup com contagens |
| Brick derivado das coordenadas, não gravado | ✅ | `useBricks` calcula em memória. Aparece no detalhe, no filtro e no Excel (`BRICK_CODIGO`/`BRICK_NOME`) |
| `navigator.storage.persist()` | ⚠️ | Solicitado ao abrir (`App.tsx`). No teste, o navegador **não concedeu** (`persisted() = false`), e o app não informa isso ao usuário. Ver P3 |
| Data do último backup, com alerta | ❌ | **Não implementado.** Ver P2 |
| Fonte dos mapas definida e configurável | ✅ | OpenFreeMap (`constants/map.ts`), gratuito e sem chave. Exige atribuição, que é exibida. Configurável no código, não pela interface |
| SheetJS da fonte oficial | ✅ | `package.json`: `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` |

### 2.4 Qualidade e privacidade (seção 12)

| Item | Status | Evidência |
|---|---|---|
| Nenhum dado comercial enviado para fora | ✅ | Todas as requisições do teste foram registradas: só `localhost` (o próprio app), `tiles.openfreemap.org` (estilo, mapas, fontes e ícones) e o serviço de geocodificação. As planilhas são lidas no navegador, em um Web Worker |
| Geocodificação: só o endereço, com cache e limite | ✅ | Requisição real do teste: `street=1489 RAÇA SANTOS DUMONT&city=Marialva&state=PR&country=Brasil`, sem nome, CNPJ ou bandeira. Cache em `geocodeCache`, intervalo de 1,2 s e parada após 3 falhas seguidas |
| Operações destrutivas pedem confirmação | ✅ | Excluir (`DeleteDialog`), restaurar (diálogo; substituir exige confirmação extra), importação (tela de revisão antes de gravar) |
| Interface não trava ao importar e mostra progresso | ⚠️ | 2.000 linhas: leitura em 0,3 s (em Worker, com "Lendo planilha…"), validação em 0,13 s (maior travamento: 83 ms), gravação em 0,1 s. **Não há indicador de progresso** na validação nem na gravação; hoje não faz falta, por ser rápido |
| Temas claro e escuro em todas as telas | ✅ | Capturas no escuro: Dashboard, Lojas, Importações e Mapa com bricks. Detalhe: o botão nativo "Escolher arquivo" continua cinza no tema escuro (P10) |
| Separação conforme a seção 10 | ✅ | Nenhum arquivo passa de 300 linhas; o maior é `MapView.tsx`, com 295. Regras em `services/` e `utils/`. Exceção menor: a decisão da origem da localização ao salvar está em `EstablishmentForm.assemble` (P9) |

### 2.5 Documentação

| Item | Status | Observação |
|---|---|---|
| README: instalar, rodar, bricks, backup e restauração | ⚠️ | Cobre instalação, execução, publicação, bricks, validação e rede. Explica o que entra no backup, mas **não traz o passo a passo** de gerar e restaurar (P7) |
| Diferenças entre a especificação e o implementado | ✅ | Seção 5 deste relatório |

## 3. Problemas encontrados

| # | Gravidade | Problema |
|---|---|---|
| P1 | Média | Linha repetida ignorada volta para "Revisar" na reimportação |
| P2 | Média | Sem data do último backup nem alerta |
| P3 | Média | Armazenamento persistente pode ser negado sem aviso |
| P4 | Baixa | Não há inativação, só exclusão |
| P5 | Baixa | Ajuste de posição sem Esc e sem `locationConfirmedAt` |
| P6 | Baixa | Avisos da planilha original não chegam ao app |
| P7 | Baixa | README sem passo a passo de backup e restauração |
| P8 | Baixa | Lint não configurado |
| P9 | Baixa | Pequenas sobras de código |
| P10 | Baixa | Botão de arquivo sem tema escuro |
| P11 | Baixa | Validação e gravação sem indicador de progresso |

### P1 — Linha repetida ignorada volta para "Revisar" na reimportação (Média)
- **Como reproduzir:** importe o `CONCORRENTES_UNIFICADO.xlsx` escolhendo "Ignorar" na Nissei Av. Brasil 3746 repetida (linha 45). Depois, reimporte o mesmo arquivo.
- **Resultado:** 121 linhas vêm com "Atualizar existente", mas a linha 45 volta em "Revisar" ("Mesmo endereço de Nissei – Avenida Brasil, 3746 (já cadastrado)"). A confirmação fica bloqueada até alguém decidir de novo.
- **Causa provável:** em `findDuplicates` ([duplicates.ts](../src/services/validation/duplicates.ts)), o registro já gravado é "reservado" pela linha 44, que o atualiza. A linha 45 perde a opção "Atualizar", mas continua como possível duplicidade, com "Revisar" como padrão.
- **Correção sugerida:** quando o registro já gravado foi reservado por uma linha anterior da mesma planilha, tratar a linha como repetição dentro da planilha, com "Ignorar" como padrão e a mensagem "mesmo endereço da linha 44".

### P2 — Sem data do último backup nem alerta (Média)
- **Como reproduzir:** gere um backup e volte ao Dashboard. Nenhuma informação sobre backup aparece.
- **Causa:** não implementado.
- **Risco:** os dados existem só no navegador (seção 2.3 da especificação); sem lembrete, um backup antigo pode significar perda de dados.
- **Correção sugerida:** gravar `lastBackupAt` nas configurações ao gerar o backup e mostrá-lo no Dashboard. Mostrar um alerta quando houver alterações depois do último backup, ou quando ele tiver mais de 7 dias.

### P3 — Armazenamento persistente pode ser negado sem aviso (Média)
- **Como reproduzir:** abra o app num perfil novo e confira `await navigator.storage.persisted()`. No teste, retornou `false`.
- **Causa:** `App.tsx` pede a persistência, mas descarta a resposta. O Chrome decide se concede com base no uso do site.
- **Correção sugerida:** mostrar a situação no Dashboard, junto da data do backup ("Armazenamento protegido" ou "pode ser limpo pelo navegador — mantenha backups"), e pedir de novo após uma ação do usuário, como importar ou gerar backup.

### P4 — Não há inativação, só exclusão (Baixa)
- **Causa:** o campo `active` não fez parte das tarefas combinadas.
- **Correção sugerida, se aprovada:** campo `active: boolean`, com migração do Dexie (v3, tudo ativo); ações "Inativar" e "Reativar"; filtro "Situação"; inativos fora do mapa e das contagens, mas mantidos no backup e na exportação.

### P5 — Ajuste de posição sem Esc e sem `locationConfirmedAt` (Baixa)
- **Situação:** arrastar, clicar e cancelar pelo botão funcionam. Esc não cancela, e não há data de confirmação da posição.
- **Correção sugerida:** tratar Esc em `MapPage` nos modos de posicionar e cadastrar. Gravar `locationConfirmedAt` ao salvar uma posição manual e ao usar "Confirmar posição", e exibir essa data nos detalhes.

### P6 — Avisos da planilha original não chegam ao app (Baixa, dados)
- **Situação:** a planilha traz 39 linhas com STATUS "Alerta"; o app sinaliza 29 (26 com avisos + 3 duplicidades).
- **Causa:** 16 coordenadas já vieram corrigidas na planilha unificada, então o app não tem como detectá-las. Outras 5 são observações de origem ("Só consta no arquivo Recuperado", "CNPJ da raiz DIMED/Panvel"). As colunas STATUS e PENDENCIAS não são importadas.
- **Correção sugerida:** permitir associar a coluna PENDENCIAS a "Observações", ou juntar as duas. Assim o aviso "conferir no mapa" dessas 16 linhas não se perde.

### P7 — README sem passo a passo de backup e restauração (Baixa)
- **Correção sugerida:** acrescentar uma seção curta, indicando onde gerar o backup, como restaurar, quando usar "Mesclar" ou "Substituir" e a recomendação de frequência.

### P8 — Lint não configurado (Baixa)
- **Correção sugerida:** ESLint com as regras do TypeScript e do React (hooks) e um script `npm run lint`. Há dois comentários `eslint-disable` sem ESLint instalado (`MapPage`).

### P9 — Pequenas sobras de código (Baixa)
- `getBrickForPoint` e `worstLevel` não são usados: decidir entre usá-los ou removê-los.
- A decisão da origem da localização ao salvar fica no componente `EstablishmentForm` e poderia ir para `services/validation`.
- `MapView.tsx` tem 295 linhas, perto do limite. Separar o tratamento de cliques e de estilo ajudaria a manutenção.

### P10 — Botão "Escolher arquivo" sem tema escuro (Baixa)
- **Correção sugerida:** esconder o campo nativo e usar o próprio texto da área de "arraste aqui", que já aceita clique e arraste.

### P11 — Sem indicador de progresso na validação e na gravação (Baixa)
- **Situação:** o desempenho com 2.000 linhas é bom (menos de 0,3 s). Com planilhas muito maiores, a tela ficaria parada sem aviso.
- **Correção sugerida:** mostrar "Validando…" e "Gravando…" nos botões enquanto as operações rodam.

**Observações de dados, sem relação com defeitos do app:**
- São João Av. Tuiuti, 1208 e Av. Dona Sophia Rasgulaeff, 1204 estão a 2 m de distância.
- Pacheco Av. Paraná, 863 e São João Av. Distrito Federal, 1326 têm coordenadas idênticas.
- `79.430.681/0248-11` tem dígito verificador inválido; o correto provavelmente é 682.
- Muffato e Mandaguari têm CEP fora da faixa da cidade.
- Há 13 concorrentes sem CNPJ (11 Drogamais).

## 4. Teste de ponta a ponta

Executado no build de produção, num **perfil de navegador separado e limpo**, controlado por script. Os dados do navegador do usuário não foram tocados.

| Passo | Status | Resultado |
|---|---|---|
| 1. Lojas próprias | ✅ | 10 colunas reconhecidas sozinhas. Abas: Todas **48**, Com erro **0**, Duplicidades **0**, Outros avisos **7**, Sem avisos **41**. 48 criadas |
| 2. Concorrentes | ⚠️ | 13 colunas reconhecidas, incluindo OBSERVACOES → Observações. Abas: Todas **122**, Com erro **2**, Duplicidades **3**, Outros avisos **26**, Sem avisos **91**. Detalhes abaixo |
| 3. Reimportar concorrentes | ⚠️ | 121 em "Atualizar existente" e 1 em "Revisar" (P1). Resultado: 0 criados, 121 atualizados, 1 ignorado. **Nenhum duplicado criado** |
| 4. Dashboard | ✅ | Próprias **48**, Concorrentes **121**, Municípios **12**, Sem coordenadas **2**, Com pendências **35** |
| 5. Posicionar Droga Raia sem coordenadas | ✅ | "Posicionar" → clique no mapa → "Salvar posição": origem "Definida manualmente", passa a aparecer no mapa. Sem coordenadas: 2 → 1; pendências: 35 → 34 |
| 6. CEP da loja Mandaguari | ✅ | Antes: "CEP fora da faixa de Mandaguari". Depois de salvar 86975-000: sem pendências |
| 7. Bricks | ✅ | Paranavaí → **1871**, Tapejara → **1865**, Cerro Azul → **1855** |
| 8. Backup, limpar, restaurar | ✅ | Arquivo com 169 registros. Depois de limpar: tudo zerado. Depois de restaurar: 48 / 121 / 12 / 0 / 32, **idêntico** ao estado antes do backup |
| 9. Excel filtrado | ✅ | Bandeira = Nissei: 32 na tela e **32 no Excel**, todas Nissei, com as colunas de brick. Exportação completa: 169 |
| 10. Fechar e reabrir | ✅ | 48 / 121 / 12 / 0 / 32 antes e depois |

### 4.1 Detalhes do passo 2

- **Bloqueantes (2):** Droga Raia – Raça Santos Dumont, 1489 e Droga Raia – Avenida Ademar Bornia, 1587, ambas "Sem latitude/longitude".
- **Possíveis duplicidades em "Revisar" (3), e a confirmação ficou bloqueada até a decisão:**
  - linha 23, Droga Raia Getúlio Vargas 1245: mesma bandeira a 5 m da linha 22 (1201) → **Criar**;
  - linha 45, Nissei Av. Brasil 3746: mesmo endereço da linha 44 → **Ignorar**;
  - linha 109, São João Tuiuti 1208: mesma bandeira a 2 m da linha 98 (Dona Sophia 1204) → **Criar**.
- **Avisos (26 linhas):**

| Aviso | Linhas |
|---|---:|
| CNPJ ausente | 13 |
| CEP sem 8 dígitos | 5 |
| CEP fora da faixa da cidade | 5 |
| CEP ausente | 3 |
| CNPJ com dígito inválido | 1 |
| Coordenada idêntica a outro registro | 1 |

### 4.2 Por que 29, e não ~39

A aba RESUMO da planilha conta 39 linhas em "Alerta". A diferença está explicada em P6:

- **16** são coordenadas que já tinham sido corrigidas antes da importação;
- **5** são observações de origem que não são regras de validação.

O próprio app detecta e corrige os casos de coordenada reescalada e de sinal invertido quando eles chegam sem correção, como mostram os testes unitários.

### 4.3 Teste de carga (2.000 linhas)

| Etapa | Tempo | Maior travamento |
|---|---:|---:|
| Leitura (Web Worker, com "Lendo planilha…") | 0,29 s | 0 ms |
| Validação | 0,13 s | 83 ms |
| Gravação | 0,10 s | 0 ms |

- **Abas:** Com erro 34, Duplicidades 1.881.
- **Mapa:** usou renderização por software no teste, sem placa de vídeo. O maior bloqueio foi de 354 ms, o que não representa um computador comum.

## 5. Diferenças entre a especificação e a implementação

Itens a incorporar ao PROJECT_SPEC na versão 1.1:

**Novos recursos (não previstos na V1):**
- Camada de bricks IQVIA: 15 bricks, script `build:bricks`, brick derivado das coordenadas, com filtro, popup e colunas no Excel. A regra é "toda cidade com loja aparece com todos os seus bricks".
- Validação em três níveis (erro, bloqueante e aviso), com pendências calculadas, selo, filtro, indicador no Dashboard e "Pendências ao salvar" no formulário.
- Coordenadas corrigidas automaticamente (`locationSource = AUTO_CORRECTED`) e o botão "Confirmar posição".
- Lista oficial dos municípios do PR (IBGE) e faixas de CEP por cidade.

**Decisões que mudam ou detalham a especificação:**
- **Área de atuação:** o retângulo do Paraná (`constants/validation.ts`). Coordenadas fora dele são gravadas, mas não aparecem no mapa.
- **Código e CNPJ:** o "código externo" é tratado como CNPJ, gravado só com dígitos e exibido formatado. Códigos alfanuméricos são mantidos.
- **Duplicidades (6.3):**
  - forte: mesmo CNPJ, ou mesmo nome e endereço, com "Atualizar existente" como padrão;
  - possível: mesmo endereço, ou mesma bandeira a menos de 80 m, com "Revisar" obrigatório;
  - "mesma bandeira" vale só entre concorrentes.
- **Importação com atualização:** célula vazia não apaga dado, e coordenada já plotada só é trocada com autorização.
- **Restauração por mesclagem:** prevalece o registro mais recente, e lojas próprias com código conflitante não são importadas (mostrado antes da confirmação).
- **Backup:** não inclui a configuração de geocodificação, por segurança.
- **Geocodificação:** desativada por padrão, com endereço do serviço configurável. Exige logradouro e município, e descarta resultados menos precisos que a rua.
- **Tela "Lojas" (3.3):** também lista concorrentes, para permitir a correção de qualquer registro sem localização.
- **Mapa base:** OpenFreeMap; o endereço é trocado em `constants/map.ts`.
- **Navegação** por endereço com `#`, para funcionar em qualquer servidor estático.

**Previstos e ainda não feitos:**
- Categorias configuráveis pela interface (5.3). Hoje são sugestões em `constants/establishment.ts`.
- Itens combinados nesta auditoria e ausentes: inativação (P4), `locationConfirmedAt` e Esc (P5), data do último backup (P2).

## 6. Correções aplicadas

Branch `feat/correcoes-v1`, a partir da versão 1.2.0 (que publicou a validação auditada acima). As correções vão para a versão 1.3.0, a publicar depois da validação no localhost. Cada commit passou pela checagem de tipos e pelos testes (55 testes ao final, 0 falhas).

| Item | Commit | Status | Observação |
|---|---|---|---|
| Publicar a validação | `efb5961`, `80edbd9` (tag v1.2.0) | ✅ | Release 1.2.0 no GitHub |
| P1 — repetição na reimportação | `a8a52ed` | ✅ | Linha cujo registro gravado já será atualizado por outra linha vira "Repetição da linha N (motivo)", com "Ignorar" como padrão |
| P2 + P3 — proteção dos dados | `d1c3bda`, `7dad659` | ✅ | Cartão no Dashboard: último backup, última alteração, alerta, situação do armazenamento e "Gerar backup agora". A persistência é pedida ao abrir, após importar e após gerar backup. A restauração registra a data do backup restaurado |
| P4 — inativar em vez de excluir | `9ab707d` | ✅ | Campo `active`, migração Dexie v3, filtro "Situação", Inativar/Reativar nos detalhes, na lista e no diálogo de exclusão, coluna ATIVO no Excel |
| P5 — ajuste de posição | `297217b` | ✅ | Esc cancela Posicionar, Ajustar posição e Cadastrar concorrente. `locationConfirmedAt` é gravado ao salvar posição manual e ao usar "Confirmar posição", e exibido nos detalhes |
| P6 — pendências da planilha | `9bacb48` | ✅ | Coluna PENDENCIAS acrescentada às observações com "[Importação dd/mm/aaaa]", sem repetir. As 16 coordenadas reescaladas entram na fila de conferência |
| P7 — README | `f3e5347` | ✅ | Seção "Backup e restauração" |
| PROJECT_SPEC 1.1 | `7c29837` | ✅ | Histórico de versões no topo; mudanças marcadas com (1.1) |
| P8 a P11, categorias configuráveis | — | Adiado | Conforme combinado |

**Mudança de comportamento a registrar (P6):** na atualização por planilha, as observações passaram a se **acumular**. O texto novo é acrescentado, sem substituir o existente nem repetir o mesmo texto. Antes da 1.3.0, uma célula de observações preenchida substituía as observações gravadas.

### 6.1 Reteste (build de produção, perfil de navegador limpo)

| Passo | Antes (1.2.0) | Depois (1.3.0) |
|---|---|---|
| 2. Concorrentes: abas | Todas 122, Com erro 2, Duplicidades 3, Outros avisos 26, Sem avisos 91 | Todas 122, Com erro **2**, Duplicidades **3**, Outros avisos **31**, Sem avisos **86** |
| 2. Linhas com aviso (fora erros) | 29 | **34** (31 + 3 duplicidades) |
| 2. Coordenadas a conferir | 0 | **16**: 11 Drogamais, 4 São João, 1 Panvel |
| 3. Reimportação: ações padrão | 121 Atualizar, **1 Revisar** | 121 Atualizar, **1 Ignorar**, 0 Revisar; confirmação liberada direto |
| 3. Reimportação: resultado | 0 criados, 121 atualizados, 1 ignorado | 0 criados, 121 atualizados, 1 ignorado; nenhuma observação duplicada |
| 4. Dashboard (próprias / concorrentes / municípios / sem coord. / pendências) | 48 / 121 / 12 / 2 / 35 | 48 / 121 / 12 / 2 / **40** (+5 das coordenadas a conferir que não tinham outra pendência); cartão com "Nunca" e alerta |
| 8. Backup → limpar → restaurar | Idêntico | Idêntico (48 / 121 / 12 / 2 / 40; 169 registros). Após restaurar, o cartão mostra a data do backup e "Há alterações depois do último backup" |

**Sobre as contagens:** a planilha marca 39 linhas como "Alerta"; o app agora sinaliza 34. As 5 restantes são observações de origem ("Só consta no arquivo Recuperado", "CNPJ da raiz DIMED/Panvel"). Elas não são regras de validação, mas chegam às observações dos registros.

### 6.2 Funções novas testadas no navegador

| Verificação | Resultado |
|---|---|
| Cartão de proteção com base vazia: "Nunca" e sem alerta | ✅ |
| Alerta quando nunca houve backup; some depois de "Gerar backup agora" | ✅ |
| Armazenamento no navegador de teste | "Pode ser limpo pelo navegador — mantenha backups" (o navegador de teste não concede persistência) |
| "Confirmar posição": o aviso some e aparece "Posição confirmada em dd/mm/aaaa" | ✅ |
| Esc cancela o ajuste de posição sem gravar e cancela o cadastro de concorrente | ✅ |
| Inativar pelo diálogo de exclusão: some da lista (Ativos), aparece em Inativos esmaecido; Dashboard 121 → 120 com "1 registro inativo"; Reativar devolve a contagem | ✅ |
| Erros de página durante o teste | Nenhum |
