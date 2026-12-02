# GeoPharma

Mapeamento geográfico da rede própria e da concorrência, para a equipe de Pricing.
Escopo e regras: [PROJECT_SPEC.md](PROJECT_SPEC.md).

## Executar

Requer Node.js 22 ou superior.

```
npm install
npm run dev      # desenvolvimento
npm test         # testes das regras de negócio
npm run build    # gera dist/
npm run preview  # serve dist/ localmente
```

Para publicar, copie `dist/` para qualquer servidor web estático. Abrir o `index.html` direto do disco não funciona.

## Dados

- Tudo fica no IndexedDB do navegador, por perfil e por endereço de acesso. Mudar o endereço ou a porta
  em que o app é servido resulta em uma base vazia: faça backup antes e restaure depois.
- O backup JSON inclui estabelecimentos (ativos e inativos) e histórico de importações. A configuração de
  geocodificação fica fora, para que um arquivo recebido não mude o destino dos endereços.

## Backup e restauração

> **Os dados ficam só neste navegador.** Outro computador, outro navegador ou outro perfil não os veem, e
> limpar os dados de navegação apaga tudo. O backup é a única cópia de segurança.

**Quando gerar:** toda semana e logo depois de cada importação. O cartão "Proteção dos dados", no
Dashboard, mostra a data do último backup e avisa quando há alterações depois dele ou quando ele tem mais
de 7 dias. Ele também informa se o navegador protegeu o armazenamento ("Protegido") ou se pode limpá-lo.

**Como gerar:** Dashboard → "Gerar backup agora", ou Importações → "Gerar backup (JSON)". O arquivo
`geopharma_backup_AAAA-MM-DD_HHMM.json` vai para a pasta de downloads; guarde-o numa pasta de rede ou
outro local seguro. O app sabe que o backup foi gerado, não onde o arquivo foi guardado.

**Como restaurar:** Importações → "Restaurar backup" → escolha o arquivo. Antes de gravar, o app mostra o
que vai acontecer e pede confirmação:

| Opção | O que faz | Quando usar |
|---|---|---|
| Mesclar | Junta o backup com os dados atuais; em registros presentes nos dois, fica o mais recente | Trazer dados de outro computador ou recuperar registros apagados |
| Substituir | Apaga os dados atuais e deixa só os do backup (exige marcar "Entendo que…") | Voltar a um estado anterior conhecido ou montar um computador novo |

Na dúvida, gere um backup do estado atual antes de restaurar.

## Bricks IQVIA

O mapa usa `public/data/bricks_fsp.geojson`, gerado a partir do KML da IQVIA:

1. Coloque o KML em `data-raw/Regiao_Sul_Brick_RPE.KML` (a pasta `data-raw/` não vai para o git).
2. Para incluir ou remover bricks, edite `scripts/bricks-selecionados.json`.
3. Rode `npm run build:bricks` e faça o commit do GeoJSON gerado.

O script simplifica as geometrias (tolerância de ~50 m) preservando as divisas entre bricks vizinhos.
Bricks com várias partes são aceitos; partes e furos menores que a tolerância são descartados com aviso.
Regra de seleção: toda cidade com loja deve aparecer com todos os seus bricks (por isso Paranavaí tem 1870 e 1871).
O brick de cada estabelecimento é calculado no navegador a partir das coordenadas e nunca é gravado.

## Validação

Regras em `src/services/validation/` (funções puras, com testes em `tests/`):

| Nível | Efeito | Exemplos |
|---|---|---|
| Erro | A linha não é importada | Nome ausente |
| Bloqueante | Importa, mas não aparece no mapa | Sem coordenadas; fora do Paraná |
| Aviso | Importa e aparece no mapa | CNPJ, CEP, número, coordenada corrigida ou idêntica |

- Área de atuação (retângulo do PR): `src/constants/validation.ts`.
- Faixas de CEP por cidade: `src/constants/cepRanges.ts`. Cidade fora da tabela não gera aviso.
- Municípios do PR (grafia oficial do IBGE): `src/constants/municipiosPR.ts`.

## Análise de concorrência

Tela "Concorrência", calculada no navegador a partir de lojas e concorrentes **ativos com coordenadas** (nada é gravado):

- Pontuação = 3 × concorrentes até 300 m + 2 × entre 300 e 500 m + 1 × entre 500 m e 1 km. Os limites são inclusivos.
- Classificação por tercis entre as lojas analisadas (empates ficam na mesma classe; pontuação 0 é sempre Baixa;
  com menos de 3 lojas, usa limites fixos). Ao filtrar uma bandeira, tudo é recalculado só com ela.
- Padrões em `src/constants/analysis.ts`; ajustes feitos na tela valem até recarregar a página.
- Regras em `src/services/analysis/` (funções puras, com testes).

## Vendas

Planilha de vendas por filial e mês (exportação "venda_geral_pivot_filial"), importada em Importações › Importar vendas.
Colunas obrigatórias: Filial, Mês/Ano (ou Mês e Ano), Venda Líquida, Qtde Clientes e Margem Bruta R$.

- Cada mês do arquivo substitui o que já estiver gravado daquele mês. A linha "Total" é ignorada; totais, margem % e
  ticket são recalculados a partir das somas (nunca média de percentuais).
- O mês corrente fica guardado, mas fora das análises: os períodos são cortados no último mês fechado.
- Períodos: acumulado do ano, ano, trimestre, mês ou personalizado; comparação com o mesmo período do ano anterior
  ou com o período imediatamente anterior. O período é o mesmo em Vendas, Dashboard, mapa e Concorrência.
- "Mesmas lojas": variação só das filiais com todos os meses nos dois períodos. Loja nova, sem venda no período e
  meses incompletos aparecem marcados.
- Filial × loja: ligação automática pelo código curto da loja, pelo nome ou por nome parecido (marcado para
  conferência); decisões manuais ficam gravadas. Depósitos ficam fora dos totais. Filial sem loja entra nos totais,
  mas não no mapa nem nos bricks.
- Clique em um brick no mapa: painel com contagens e vendas FSP do brick no período, comparadas.
- Regras em `src/services/sales/` (funções puras, com testes). Vendas e ligações entram no backup.

## Ícones das redes

Mapa › Filtros › "Personalizar ícones das redes": cor e sigla ou logotipo por rede (todas as lojas próprias são a rede
FSP). Sem personalização, cada concorrente recebe cor e sigla automáticas e estáveis. O logotipo é convertido em PNG
96 × 96 e fica no navegador (entra no backup). Regras em `src/services/icons/brandIcons.ts`.

## Rede

| Destino | O que é enviado |
|---|---|
| OpenFreeMap (mapa base) | Região e zoom visualizados. Troque em `src/constants/map.ts` |
| Serviço de geocodificação | Somente o endereço. Desativado até ser configurado em Importações |

## Decisões

- **Coordenadas** fora do Brasil, invertidas ou 0,0 são recusadas; a linha é importada sem localização.
- **Código** é único entre lojas próprias. Duplicidades são ignoradas por padrão e o usuário decide.
- **Atualização por planilha**: célula vazia não apaga dado; coordenadas só são trocadas com autorização.
- **Geocodificação**: 1 consulta a cada 1,2 s, com cache; resultados menos precisos que rua são descartados.
- **SheetJS** é instalado do CDN oficial, pois a versão do npm está desatualizada e vulnerável.

## Estrutura

`services/` armazenamento, Excel, geocodificação e exportação · `utils/` regras puras · `constants/` categorias,
rótulos e mapa · `components/` e `pages/` interface · `styles/theme.css` variáveis dos temas.

## Versionamento

Versões `MAIOR.MENOR.CORREÇÃO`, registradas no [CHANGELOG.md](CHANGELOG.md) e marcadas com tags `vX.Y.Z`.

| Parte | Quando aumenta | Exemplo |
|---|---|---|
| CORREÇÃO | Conserto sem função nova | 1.0.0 → 1.0.1 |
| MENOR | Função nova compatível | 1.0.1 → 1.1.0 |
| MAIOR | Nova etapa do produto ou quebra de compatibilidade dos dados ou do backup | 1.1.0 → 2.0.0 |

A `main` guarda o que está pronto; o trabalho novo é feito em branches (`feat/…`, `fix/…`). Para lançar, na `main`:

1. Em `CHANGELOG.md`, mova os itens de "Não lançado" para a nova versão e faça o commit.
2. `npm test` e `npm run build`
3. `npm version patch` (ou `minor` / `major`): atualiza o `package.json`, faz o commit e cria a tag.
4. `git push --follow-tags`
5. `gh release create vX.Y.Z --notes "Resumo da versão"`

A versão do app é independente da versão do formato de backup (`BACKUP_VERSION`).
