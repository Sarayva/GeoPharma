# GeoPharma — Especificação Técnica do Projeto

**Versão:** 1.1  
**Produto:** GeoPharma  
**Escopo:** V1 — Mapeamento geográfico da rede e concorrência  
**Público inicial:** Equipe de Pricing  
**Status:** V1 implementada; especificação atualizada com as decisões do desenvolvimento

## Histórico de versões

| Versão | Data | Alterações |
|---|---|---|
| 1.0 | 01/12/2026 | Especificação inicial aprovada |
| 1.1 | 02/12/2026 | Incorpora o que foi decidido e implementado até o app 1.3.0: camada de bricks IQVIA, validação centralizada em três níveis, pendências, duplicidades com revisão, área de atuação (PR), inativação, proteção dos dados e conferência de posição. Base: `docs/AUDITORIA_V1.md`. As mudanças estão marcadas com **(1.1)** |

Versões do aplicativo correspondentes: 1.0.0 (V1), 1.1.0 (bricks), 1.2.0 (validação), 1.3.0 (correções de fechamento).

---

## 1. Visão geral

O **GeoPharma** é uma aplicação interna de inteligência geográfica voltada ao setor farmacêutico.

Seu objetivo é permitir a visualização e análise da distribuição geográfica das lojas próprias da Rede de Farmácias São Paulo e de seus concorrentes, facilitando a identificação de concentração de lojas, proximidade entre estabelecimentos e possíveis oportunidades territoriais.

O projeto utiliza como referência conceitual plataformas de geomarketing, como o OnMaps, mas terá desenvolvimento incremental, começando por uma versão simplificada e funcional.

### 1.1 Objetivo da V1

Construir um mapeador geográfico que permita:

- Importar a relação de lojas próprias por Excel.
- Localizar lojas por coordenadas ou endereço.
- Visualizar lojas próprias em um mapa interativo.
- Cadastrar concorrentes manualmente pelo mapa.
- Importar concorrentes por Excel.
- Diferenciar visualmente lojas próprias e concorrentes.
- Consultar informações de cada estabelecimento.
- Filtrar e pesquisar os pontos apresentados.
- Corrigir informações e localizações.
- Exportar dados e gerar backups.

### 1.2 O que não faz parte da V1

Para manter o desenvolvimento simples, os seguintes recursos ficam fora do escopo inicial:

- Banco de dados centralizado.
- Backend ou API própria.
- PostgreSQL ou PostGIS.
- Integração automática com IQVIA.
- Importação de dados de vendas.
- Cálculos de potencial de mercado.
- Análises demográficas.
- Relatórios avançados de geomarketing.
- Sincronização entre usuários.
- Controle de acesso por usuário.

Esses recursos poderão ser avaliados em versões futuras.

---

## 2. Arquitetura tecnológica

A aplicação será desenvolvida como uma aplicação web front-end, sem backend próprio na V1.

### 2.1 Tecnologias definidas

| Camada | Tecnologia | Finalidade |
|---|---|---|
| Interface | React | Construção da interface |
| Linguagem | TypeScript | Tipagem e organização do código |
| Ambiente | Vite | Desenvolvimento e build |
| Mapa | MapLibre GL JS | Mapa interativo |
| Excel | SheetJS (xlsx) | Importação e leitura de planilhas |
| Armazenamento | IndexedDB | Persistência local dos dados |
| Acesso ao armazenamento | Dexie.js | Simplificar operações no IndexedDB |
| Estilização | CSS | Layout e identidade visual |

### 2.2 Arquitetura simplificada

O funcionamento será:

1. O usuário importa uma planilha Excel.
2. A aplicação interpreta e valida os dados.
3. Os registros são convertidos para o formato interno do GeoPharma.
4. Os dados são armazenados no IndexedDB.
5. O mapa consulta os registros armazenados.
6. Os pontos são apresentados conforme os filtros selecionados.
7. O usuário pode editar, cadastrar ou exportar os registros.

**Não haverá servidor de aplicação ou banco de dados central na V1.**

### 2.3 Limitação importante do armazenamento local

O IndexedDB armazena os dados no navegador e no perfil do usuário que está utilizando a aplicação.

Isso significa que:

- Os dados permanecem disponíveis entre sessões no mesmo navegador.
- Outro computador não terá acesso automático aos mesmos dados.
- Outro navegador ou perfil não compartilhará os registros.
- Limpar os dados do navegador pode comprometer as informações.
- Backups exportados serão necessários para preservar os dados.

A hospedagem da aplicação em um servidor interno não transforma o armazenamento local em compartilhado.

Uma futura versão poderá adotar armazenamento centralizado caso seja necessário compartilhar os dados entre usuários.

---

## 3. Estrutura funcional

A aplicação será organizada em quatro áreas principais.

### 3.1 Dashboard

Tela inicial com indicadores básicos:

- Total de lojas próprias cadastradas.
- Total de concorrentes cadastrados.
- Quantidade de municípios representados.
- Quantidade de registros sem coordenadas.
- Última atualização dos dados.
- **(1.1)** Registros com pendências (seção 7.5).
- **(1.1)** Cartão "Proteção dos dados" (seção 9.5).

Os indicadores devem ser objetivos e calculados a partir dos dados locais. **(1.1)** Registros inativos não entram nas contagens; o Dashboard informa quantos existem.

### 3.2 Mapa

Principal funcionalidade da aplicação.

O mapa deverá apresentar:

- Lojas próprias.
- Concorrentes.
- Marcadores visualmente distintos.
- Agrupamento de marcadores quando houver muitos pontos próximos.
- Zoom e movimentação.
- Seleção de estabelecimentos.
- Filtros geográficos.
- Pesquisa por nome ou código.
- Alternância de visibilidade das camadas.

O mapa deverá ocupar a maior parte da área útil da tela.

### 3.3 Lojas

Área para consultar e administrar os estabelecimentos.

Funcionalidades:

- Listagem de lojas próprias.
- Pesquisa por nome ou código.
- Filtro por município e bandeira.
- Consulta de endereço e coordenadas.
- Edição de informações.
- Correção manual da localização.
- Exclusão de registros mediante confirmação.
- **(1.1)** A tela também lista concorrentes (abas Lojas próprias / Concorrentes / Todos), para que qualquer registro sem localização possa ser corrigido no mesmo lugar.
- **(1.1)** Inativar e reativar registros (seção 6.4). O diálogo de exclusão oferece "Inativar" como alternativa reversível.
- **(1.1)** Filtros adicionais: brick, localização, pendências e situação (ativos/inativos).
- **(1.1)** Selo com a quantidade de pendências em cada registro.

### 3.4 Importações

Área responsável pela entrada e saída de dados.

Funcionalidades:

- Importação de lojas próprias por Excel.
- Importação de concorrentes por Excel.
- Pré-visualização da planilha.
- Identificação de colunas.
- Validação de dados.
- Identificação de duplicidades.
- Apresentação de erros antes da confirmação.
- Exportação dos registros.
- Backup completo em JSON.
- Restauração de backup.

---

## 4. Geolocalização

A aplicação deverá aceitar dois métodos de localização.

### 4.1 Coordenadas disponíveis

Quando a planilha possuir latitude e longitude válidas, essas coordenadas deverão ser utilizadas prioritariamente.

Campos esperados:

- Latitude.
- Longitude.

As coordenadas devem ser validadas antes de serem utilizadas.

### 4.2 Localização por endereço

Quando não houver coordenadas, a aplicação deverá permitir localizar o estabelecimento utilizando o endereço.

Campos recomendados:

- Logradouro.
- Número.
- Bairro.
- Município.
- Estado.
- CEP.

A geocodificação poderá utilizar um serviço externo aprovado, configurável pela aplicação.

A implementação deverá:

- Tratar falhas de localização.
- Não substituir coordenadas válidas sem autorização.
- Permitir correção manual pelo usuário.
- Registrar a origem da localização.
- Evitar chamadas repetidas desnecessárias ao serviço.

Não assumir que um serviço gratuito de geocodificação poderá ser utilizado sem limites. Respeitar suas políticas, limites de uso e condições de licença.

**(1.1) Decisões de implementação:**

- A geocodificação vem **desativada**; o endereço do serviço (compatível com a busca do Nominatim) é configurado na tela Importações. O Nominatim público é apenas uma sugestão e não permite uso em massa.
- São enviados somente logradouro, número, município, UF e país; nunca nome, código ou bandeira.
- Exige logradouro e município; resultados menos precisos que a rua são descartados.
- Uma consulta a cada 1,2 s, com cache local e interrupção após 3 falhas seguidas.
- A geocodificação em lote só preenche registros sem nenhuma coordenada.

### 4.3 Edição manual

O usuário deverá conseguir selecionar um estabelecimento e ajustar sua posição diretamente no mapa.

A aplicação deverá atualizar as coordenadas do registro e indicar que a localização foi corrigida manualmente.

**(1.1)** Detalhes:

- O ajuste é feito arrastando o marcador ou clicando no mapa; "Cancelar" ou **Esc** saem sem gravar nada (também ao cadastrar concorrente).
- Ao salvar uma posição manual, o registro recebe `locationSource = MANUAL` e `locationConfirmedAt` (data da conferência), exibido nos detalhes como "Posição confirmada em dd/mm/aaaa".
- Coordenadas corrigidas automaticamente (seção 7.5) ficam marcadas como `AUTO_CORRECTED` e geram aviso até serem conferidas: pelo ajuste no mapa ou pelo botão "Confirmar posição".
- A conferência deixa de valer quando a coordenada muda por importação ou geocodificação.

---

## 5. Cadastro de concorrentes

O GeoPharma deverá permitir duas formas de cadastro.

### 5.1 Cadastro pelo mapa

O usuário poderá clicar em uma posição do mapa e iniciar o cadastro de um concorrente.

Campos iniciais:

- Nome do estabelecimento.
- Bandeira.
- Categoria.
- Endereço.
- Município.
- Estado.
- Latitude.
- Longitude.
- Observações.

A latitude e longitude serão preenchidas a partir da posição selecionada no mapa.

O cadastro deverá permitir edição posterior.

### 5.2 Importação por Excel

O usuário poderá importar uma planilha contendo concorrentes.

A importação deverá aceitar coordenadas ou endereço, seguindo as mesmas regras de geolocalização das lojas próprias.

### 5.3 Categorias de concorrentes

A estrutura deverá permitir classificar concorrentes por bandeira e categoria.

Exemplos de categorias:

- Rede de farmácias.
- Farmácia independente.
- Drogaria.
- Outros.

As categorias deverão ser configuráveis futuramente, evitando regras fixas espalhadas pelo código.

**(1.1)** Ainda não implementado pela interface: hoje as categorias são sugestões centralizadas em `src/constants/establishment.ts`, e o campo aceita texto livre.

---

## 6. Modelo de dados

Os registros deverão seguir um formato padronizado, independentemente da origem dos dados.

### 6.1 Entidade: Estabelecimento

Campos:

| Campo | Tipo | Descrição |
|---|---|---|
| id | string | Identificador único |
| externalCode | string | Código de origem, quando disponível |
| name | string | Nome do estabelecimento |
| type | enum | OWN ou COMPETITOR |
| brand | string | Bandeira |
| category | string | Categoria |
| address | string | Endereço completo |
| street | string | Logradouro |
| number | string | Número |
| neighborhood | string | Bairro |
| city | string | Município |
| state | string | Estado |
| zipCode | string | CEP |
| latitude | number | Latitude |
| longitude | number | Longitude |
| locationSource | enum | COORDINATES, GEOCODING, MANUAL ou **(1.1)** AUTO_CORRECTED |
| locationConfirmedAt | string \| null | **(1.1)** Data em que a posição foi conferida no mapa |
| notes | string | Observações |
| active | boolean | **(1.1)** false = inativado (seção 6.4) |
| createdAt | string | Data de criação |
| updatedAt | string | Data da última atualização |

### 6.2 Regras do modelo

- Todo estabelecimento deverá possuir identificador único.
- O campo `type` deverá distinguir loja própria de concorrente.
- Latitude e longitude deverão ser armazenadas como números.
- Coordenadas inválidas não poderão ser utilizadas para posicionar marcadores.
- A ausência de coordenadas não deverá impedir a importação do registro.
- O código externo deverá ser preservado quando fornecido.
- A aplicação deverá evitar duplicidades conforme as regras de importação.
- **(1.1)** O código externo é tratado como CNPJ: gravado só com dígitos e exibido formatado (zeros à esquerda perdidos pelo Excel são recuperados). Códigos alfanuméricos são mantidos como vieram.
- **(1.1)** O CEP é gravado só com dígitos e exibido formatado; o município, com a grafia oficial do IBGE quando for do Paraná.
- **(1.1)** O brick IQVIA **não** faz parte do registro: é calculado a partir das coordenadas (seção 8.5).
- **(1.1)** Coordenadas fora da área de atuação (seção 7.5) são gravadas, para permitir a correção, mas não aparecem no mapa.

### 6.3 Identificação de duplicidades

Para lojas próprias, utilizar prioritariamente o código externo como identificador de correspondência.

Para concorrentes, utilizar uma combinação de nome, endereço e município como sugestão de possível duplicidade.

A aplicação não deverá excluir ou mesclar registros automaticamente sem apresentar a situação ao usuário.

**(1.1)** Regras implementadas (planilha comparada com ela mesma e com os registros gravados):

| Situação | Tipo | Ação padrão |
|---|---|---|
| Mesmo CNPJ de um registro gravado | Forte | Atualizar existente |
| Mesmo nome e endereço de um registro gravado (útil para quem não tem CNPJ) | Forte | Atualizar existente |
| Mesmo CNPJ de outra linha da planilha, ou registro que outra linha já vai atualizar | Repetição | Ignorar |
| Mesmo endereço normalizado ("Av." = "Avenida"), com CNPJ diferente ou ausente | Possível | **Revisar** |
| Mesma bandeira a menos de 80 m (só entre concorrentes) | Possível | **Revisar** |

- Enquanto houver linhas em "Revisar", a importação não pode ser confirmada; há botões para aplicar uma ação a todas.
- A mensagem indica com quem a linha conflita (nome e linha, ou "já cadastrado").
- Lojas próprias com código já usado por outra loja nunca são criadas em duplicidade.

### 6.4 Inativação (1.1)

- Em vez de excluir, o usuário pode inativar um registro (loja fechada, concorrente que deixou de interessar).
- Inativos ficam fora do mapa, das contagens do Dashboard, dos popups de brick e da geocodificação em lote.
- Continuam na lista (filtro "Situação", esmaecidos), no backup e na exportação (coluna ATIVO).
- A importação reconhece inativos, para não criar duplicados, mas não os reativa: a linha informa "registro inativo".
- A exclusão definitiva continua disponível, com confirmação.

---

## 7. Importação de Excel

A importação será uma das funcionalidades centrais da V1.

### 7.1 Formatos aceitos

- XLSX.
- XLS.
- CSV, se tecnicamente viável no fluxo de importação.

### 7.2 Fluxo de importação

1. Seleção do arquivo.
2. Leitura das abas disponíveis.
3. Seleção da aba desejada.
4. Identificação das colunas.
5. Associação das colunas aos campos do GeoPharma.
6. Pré-visualização dos registros.
7. Validação dos dados.
8. Apresentação de erros e possíveis duplicidades.
9. Confirmação da importação.
10. Armazenamento dos registros.

### 7.3 Mapeamento de colunas

A aplicação não deverá depender de nomes fixos de colunas.

O usuário deverá conseguir associar colunas da planilha aos campos internos.

Exemplo:

| Coluna Excel | Campo GeoPharma |
|---|---|
| COD_LOJA | externalCode |
| NOME_FANTASIA | name |
| CIDADE | city |
| UF | state |
| LAT | latitude |
| LONG | longitude |

O sistema deverá tentar reconhecer automaticamente nomes comuns, mas permitir correção manual.

### 7.4 Validações

Verificar:

- Nome ausente.
- Município ausente.
- Coordenadas inválidas.
- Código duplicado.
- Campos em formato incorreto.
- Registros sem localização.
- Possíveis duplicidades.

Os erros deverão ser apresentados antes da confirmação da importação.

### 7.5 Validação centralizada (1.1)

As regras ficam em `src/services/validation/` (funções puras, com testes) e são usadas pela importação, pelo formulário de edição, pela lista de Lojas, pelos detalhes e pelo Dashboard.

**Níveis:**

| Nível | Efeito | Regras |
|---|---|---|
| Erro | A linha não é importada | Nome ausente |
| Bloqueante | Importa, mas não aparece no mapa | Sem latitude/longitude; coordenada fora da área de atuação (ou latitude e longitude invertidas) |
| Aviso | Importa e aparece no mapa | CNPJ ausente ou com dígito verificador inválido; CEP ausente, sem 8 dígitos ou fora da faixa da cidade; número ausente; município ausente; coordenada corrigida automaticamente e ainda não conferida; coordenada idêntica a outro registro com endereço diferente |

**Normalização automática (sem aviso):** espaços extras, CNPJ e CEP só com dígitos, município com grafia oficial, UF por extenso convertida para sigla, vírgula ou ponto como separador decimal.

**Correção automática de coordenadas** (marcada como `AUTO_CORRECTED`, com aviso até a conferência):

- separador decimal perdido (ex.: -2345129546 → -23,45129546), recolocado pelo texto, sem perda de precisão;
- sinal positivo no Paraná (ex.: 23,41 → -23,41);
- texto "Coordenada corrigida automaticamente" na coluna de pendências da planilha (seção 7.6).

A correção só é aplicada quando o resultado cai dentro da área de atuação.

**Pendências calculadas, nunca gravadas:** são recalculadas a partir do registro e somem sozinhas quando o campo é corrigido. Aparecem como selo na lista, nos detalhes, no formulário ("Pendências ao salvar"), no filtro "Só com pendências" e no indicador do Dashboard.

**Configuração:**

- área de atuação (retângulo do Paraná: latitude -26,8 a -22,4; longitude -54,7 a -48,0): `src/constants/validation.ts`;
- faixas de CEP das cidades com loja: `src/constants/cepRanges.ts` (cidade fora da tabela não gera aviso);
- municípios do PR: `src/constants/municipiosPR.ts` (lista do IBGE).

### 7.6 Pendências que vêm na planilha (1.1)

- Uma coluna de pendências da planilha (reconhecida pelo nome PENDENCIAS) pode ser associada ao campo "Pendências (acrescentar às observações)".
- O texto é acrescentado às observações com o prefixo "[Importação dd/mm/aaaa] ", sem apagar o que existe e sem repetir o mesmo texto.
- Na atualização por planilha, as observações se acumulam: não são substituídas.

### 7.7 Atualização por planilha (1.1)

- Células vazias não apagam dados existentes.
- Coordenadas que já aparecem no mapa só são trocadas pelas da planilha se o usuário marcar essa opção.

---

## 8. Mapa e experiência de utilização

### 8.1 Camadas

O mapa deverá possuir pelo menos duas camadas independentes:

- Rede própria.
- Concorrentes.

Cada camada deverá possuir controle de visibilidade.

### 8.2 Marcadores

Utilizar diferenciação visual clara entre os tipos de estabelecimento.

A identidade visual dos marcadores deverá ser consistente em todas as telas.

O sistema deverá suportar agrupamento de marcadores em regiões com alta concentração de pontos.

### 8.3 Seleção de estabelecimento

Ao selecionar um marcador, abrir um painel de detalhes com:

- Nome.
- Tipo.
- Bandeira.
- Categoria.
- Endereço.
- Município.
- Coordenadas.
- Origem da localização.
- Observações.

Disponibilizar ações para editar e excluir o registro.

### 8.4 Filtros

Filtros iniciais:

- Tipo de estabelecimento.
- Município.
- Estado.
- Bandeira.
- Categoria.

Também deverá existir pesquisa textual por nome ou código.

Os filtros deverão atualizar os marcadores e os indicadores apresentados na interface.

**(1.1)** A pesquisa ignora acentos e maiúsculas e encontra o CNPJ com ou sem pontuação. Há também filtro por brick.

### 8.5 Camada de bricks IQVIA (1.1)

- Camada "Bricks" com a divisão de bricks da IQVIA, abaixo dos marcadores, com controle de visibilidade (ligada por padrão) e rótulo "código – nome" a partir do zoom 10.
- **Regra de seleção:** toda cidade com loja aparece com todos os seus bricks. Hoje são 15 (1850, 1852, 1854–1861, 1863, 1865, 1870–1872), listados em `scripts/bricks-selecionados.json`.
- `npm run build:bricks` gera `public/data/bricks_fsp.geojson` a partir do KML da IQVIA, que fica em `data-raw/` (fora do git e do app). A simplificação (~50 m) preserva as divisas entre bricks vizinhos.
- Clicar em um brick mostra código, nome e quantas lojas próprias e concorrentes ativos, dentro dos filtros atuais, ficam nele.
- O brick de cada estabelecimento é **derivado das coordenadas**, nunca gravado: aparece nos detalhes ("Fora dos bricks mapeados" ou "—"), no filtro e na exportação (BRICK_CODIGO e BRICK_NOME, este com o nome oficial da IQVIA).

### 8.6 Mapa base (1.1)

- OpenFreeMap, gratuito, sem chave, com atribuição exibida. Recebe apenas a região e o zoom visualizados. O endereço é trocado em `src/constants/map.ts`.
- Se o mapa base ficar indisponível, os marcadores e os bricks continuam visíveis sobre um fundo neutro (sem os rótulos dos bricks).

---

## 9. Armazenamento e backup

### 9.1 Armazenamento local

Utilizar IndexedDB com Dexie.js.

O armazenamento deverá ser organizado em tabelas ou coleções lógicas, permitindo separar:

- Estabelecimentos.
- Configurações.
- Metadados de importação.

### 9.2 Backup JSON

O usuário deverá conseguir exportar todos os dados cadastrados em um arquivo JSON.

O arquivo deverá incluir:

- Versão do formato de backup.
- Data de geração.
- Registros de estabelecimentos.
- Metadados necessários para restauração.

### 9.3 Restauração

O usuário deverá conseguir importar um backup JSON anteriormente exportado.

Antes da restauração, apresentar uma confirmação e explicar se a operação irá substituir os dados atuais ou mesclar registros.

A operação de substituição deverá exigir confirmação explícita.

### 9.4 Exportação Excel

Permitir exportar os registros para Excel, preservando os campos disponíveis.

O usuário poderá exportar todos os registros ou apenas os resultados filtrados, conforme a implementação da interface.

**(1.1)** Implementado: "Exportar tudo" (Importações) e "Exportar resultado" (Lojas, respeitando os filtros). O Excel inclui CNPJ e CEP formatados, origem da localização, data de conferência, brick e a coluna ATIVO.

### 9.5 Proteção dos dados (1.1)

- O backup JSON (versão de formato 1) inclui estabelecimentos e histórico de importações. A configuração de geocodificação fica de fora, para que um arquivo recebido não mude o destino dos endereços. Backups antigos continuam sendo aceitos.
- Na restauração por mesclagem, prevalece o registro mais recente; lojas próprias com código conflitante não são importadas, e isso é mostrado antes da confirmação.
- O Dashboard mostra o cartão "Proteção dos dados":
  - data do último backup gerado ("Nunca" se não houver);
  - alerta quando há alterações depois do último backup ou quando ele tem mais de 7 dias;
  - situação do armazenamento ("Protegido" ou "Pode ser limpo pelo navegador — mantenha backups");
  - botão "Gerar backup agora".
- O app pede ao navegador armazenamento persistente ao abrir, após importar e após gerar backup.
- Recomendação: backup semanal e depois de cada importação (README).

---

## 10. Estrutura de pastas

A estrutura deverá manter os componentes, regras de negócio e serviços separados.

```text
geopharma/
│
├── public/
│
├── src/
│   ├── assets/
│   │
│   ├── components/
│   │   ├── Layout/
│   │   ├── Map/
│   │   ├── Sidebar/
│   │   ├── Store/
│   │   ├── Competitor/
│   │   ├── Import/
│   │   ├── Filters/
│   │   └── Common/
│   │
│   ├── pages/
│   │   ├── DashboardPage/
│   │   ├── MapPage/
│   │   ├── StoresPage/
│   │   └── ImportPage/
│   │
│   ├── services/
│   │   ├── storage/
│   │   ├── excel/
│   │   ├── geocoding/
│   │   ├── export/
│   │   ├── validation/     (1.1) regras, normalização e duplicidades
│   │   └── bricks/         (1.1) carregamento e ponto-no-polígono
│   │
│   ├── hooks/
│   │
│   ├── types/
│   │
│   ├── utils/
│   │
│   ├── constants/
│   │
│   ├── styles/
│   │
│   ├── App.tsx
│   └── main.tsx
│
├── docs/                    (1.1) AUDITORIA_V1.md
├── scripts/                 (1.1) build-bricks.mjs e bricks-selecionados.json
├── data-raw/                (1.1) arquivos brutos, fora do git
│
├── PROJECT_SPEC.md
├── README.md
├── package.json
├── tsconfig.json
└── vite.config.ts
```

A estrutura poderá ser ajustada durante a implementação, desde que preserve a separação de responsabilidades.

---

## 11. Interface e identidade visual

A interface deverá ter aparência profissional, moderna e voltada ao ambiente corporativo.

### 11.1 Diretrizes

- Layout limpo e funcional.
- Mapa como elemento central da aplicação.
- Navegação lateral.
- Barra superior com identificação GeoPharma.
- Painéis de filtros objetivos.
- Marcadores visualmente distintos.
- Boa legibilidade.
- Interface responsiva para diferentes resoluções.

### 11.2 Tema

Preparar a estrutura para suportar:

- Tema claro.
- Tema escuro.

A implementação deverá utilizar variáveis de estilo para facilitar ajustes futuros.

Não alterar o layout aprovado sem necessidade funcional ou autorização.

---

## 12. Requisitos não funcionais

### 12.1 Desempenho

- Evitar renderizações desnecessárias do mapa.
- Utilizar agrupamento de marcadores quando necessário.
- Processar planilhas grandes de forma controlada.
- Não bloquear a interface durante operações demoradas.
- Exibir indicadores de carregamento e progresso quando aplicável.

### 12.2 Confiabilidade

- Validar os dados antes de armazená-los.
- Evitar perda de registros durante importações.
- Tratar erros de leitura e geolocalização.
- Solicitar confirmação antes de operações destrutivas.
- Permitir backup e restauração.

### 12.3 Privacidade

- Os dados importados deverão permanecer no ambiente local do navegador.
- Não enviar planilhas ou dados comerciais para serviços externos.
- Quando a geocodificação externa for utilizada, enviar somente as informações necessárias para localizar o endereço.
- Não incluir dados comerciais em logs desnecessários.
- **(1.1)** Chamadas de rede do app: os próprios arquivos, o mapa base (OpenFreeMap) e, se configurado, o serviço de geocodificação. Planilhas são lidas no navegador, em um Web Worker.

### 12.4 Manutenibilidade

- Utilizar TypeScript.
- Manter componentes pequenos e reutilizáveis.
- Separar interface de regras de negócio.
- Centralizar operações de armazenamento.
- Evitar dependências desnecessárias.
- Documentar serviços e funções relevantes.

---

## 13. Etapas de desenvolvimento

O desenvolvimento deverá ocorrer em etapas pequenas, com validação funcional ao final de cada uma.

### Etapa 1 — Estrutura inicial

- Criar projeto React + TypeScript + Vite.
- Configurar pastas.
- Criar layout principal.
- Criar navegação.
- Preparar temas claro e escuro.

**Resultado esperado:** aplicação inicial navegável.

### Etapa 2 — Mapa

- Integrar MapLibre GL JS.
- Exibir mapa.
- Criar marcadores de teste.
- Diferenciar lojas próprias e concorrentes.
- Implementar seleção de marcadores.

**Resultado esperado:** mapa funcional com dados de demonstração.

### Etapa 3 — Armazenamento

- Configurar IndexedDB.
- Implementar Dexie.js.
- Criar modelo de estabelecimentos.
- Implementar operações de cadastro, consulta, edição e exclusão.

**Resultado esperado:** dados persistidos localmente.

### Etapa 4 — Importação de Excel

- Integrar SheetJS.
- Implementar leitura de planilhas.
- Criar associação de colunas.
- Implementar pré-visualização.
- Criar validações e tratamento de duplicidades.

**Resultado esperado:** importação funcional de lojas próprias e concorrentes.

### Etapa 5 — Cadastro e geolocalização

- Implementar cadastro manual pelo mapa.
- Implementar localização por coordenadas.
- Implementar fluxo de geocodificação por endereço.
- Permitir correção manual das posições.

**Resultado esperado:** estabelecimentos corretamente posicionados no mapa.

### Etapa 6 — Filtros e exportação

- Implementar filtros.
- Criar pesquisa.
- Implementar exportação Excel.
- Implementar backup JSON.
- Implementar restauração.

**Resultado esperado:** V1 funcional e utilizável pela equipe de Pricing.

---

## 14. Critérios de aceite da V1

A V1 será considerada funcional quando atender aos seguintes critérios:

- [ ] A aplicação abre e funciona sem backend próprio.
- [ ] O mapa é carregado corretamente.
- [ ] É possível importar lojas próprias por Excel.
- [ ] É possível importar concorrentes por Excel.
- [ ] A aplicação reconhece coordenadas existentes.
- [ ] A aplicação permite localizar registros por endereço.
- [ ] Registros sem localização permanecem disponíveis para correção.
- [ ] É possível cadastrar concorrentes pelo mapa.
- [ ] Lojas próprias e concorrentes possuem identificação visual diferente.
- [ ] É possível pesquisar estabelecimentos.
- [ ] É possível filtrar por município, bandeira e categoria.
- [ ] É possível consultar e editar os detalhes de um estabelecimento.
- [ ] Os dados permanecem disponíveis após fechar e reabrir o navegador.
- [ ] É possível exportar os registros.
- [ ] É possível gerar e restaurar backup JSON.
- [ ] A aplicação trata erros de importação sem corromper os dados existentes.

---

## 15. Evolução futura

Após validar a V1, o projeto poderá evoluir para recursos mais avançados de inteligência geográfica.

Possíveis módulos futuros:

**V2 — Inteligência comercial**
- Importação de vendas.
- Integração com dados IQVIA.
- Análise de faturamento por região.
- Comparação de desempenho entre lojas.

**V3 — Inteligência territorial**
- Áreas de influência.
- Raio de proximidade entre lojas.
- Análise de concorrência por região.
- Identificação de regiões com alta concentração de farmácias.
- Identificação de possíveis áreas de expansão.

**V4 — Plataforma compartilhada**
- Backend próprio.
- Banco de dados centralizado.
- PostgreSQL com PostGIS.
- Compartilhamento de dados entre usuários.
- Controle de acesso.
- Histórico de alterações.

Essas evoluções não deverão antecipar complexidade para a V1.

**(1.1) Itens já identificados e ainda não feitos:** categorias configuráveis pela interface; lint (ESLint); indicador de progresso na validação e na gravação de importações; botão de arquivo no tema escuro; pequenas limpezas de código (auditoria, P8 a P11). Parte da V3 (bricks) foi antecipada como camada de visualização.

---

## 16. Diretriz principal do projeto

O GeoPharma deverá ser desenvolvido de forma incremental.

A prioridade não é construir uma plataforma complexa desde o início, mas entregar uma ferramenta funcional que resolva primeiro o problema de visualização geográfica da rede e de seus concorrentes.

Toda funcionalidade deverá ser avaliada considerando:

1. Sua utilidade prática para a equipe de Pricing.
2. Sua necessidade na versão atual.
3. Sua complexidade de implementação.
4. Seu impacto na manutenção do projeto.
5. Sua compatibilidade com futuras evoluções.

**Princípio de desenvolvimento: primeiro mapear, depois analisar, e só então ampliar a inteligência da plataforma.**
