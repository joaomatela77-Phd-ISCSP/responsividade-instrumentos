# Responsividade · instrumentos (v1)

App web instalável (PWA) para recolher os instrumentos provisórios do Anexo E v5: ERP-J, ECPCR-E, ECPCR-C, ficha de acompanhamento de decisões e guiões G1 a G7. Inclui o perfil por projeto e o índice de discrepância (secção E.8). Funciona sem rede e envia as respostas para o Google Sheets quando houver ligação.

## 1. Pôr os dados a chegar ao Google Sheets (uma vez)

1. Cria uma folha nova no Google Sheets (por exemplo, "Responsividade · dados").
2. Menu **Extensões > Apps Script**. Apaga o que lá estiver e cola o conteúdo de `apps-script/Code.gs`.
3. Muda as duas chaves no topo (`CHAVE_RECOLHA` e `CHAVE_LEITURA`) para palavras tuas, difíceis de adivinhar.
4. **Implementar > Nova implementação > Tipo: App da Web**. Executar como: **eu**. Quem tem acesso: **Qualquer pessoa**. Autoriza quando o Google pedir.
5. Copia o endereço que termina em `/exec`.
6. Na app, abre **Dados** e preenche o endereço, a chave de recolha, a chave de leitura e a lista de projetos. Guarda.

Cada instrumento fica numa folha própria (`erpj`, `ecpcre`, `ecpcrc`, `ficha`, `guiao`), uma linha por resposta, uma coluna por item. As fichas e as sessões dos guiões atualizam a mesma linha quando são editadas.

## 2. Alojar a app (para os telemóveis)

A app são ficheiros estáticos. A forma mais simples é o GitHub Pages: põe esta pasta num repositório, ativa **Settings > Pages** (branch `main`, pasta raiz) e usa o endereço `https://<utilizador>.github.io/<repositório>/`. Tem de ser https para a instalação e o modo offline funcionarem.

## 3. Instalar no telemóvel

- **Android (Chrome):** abrir o endereço e tocar em "Instalar no telemóvel" (ou menu ⋮ > Instalar app).
- **iPhone (Safari):** botão Partilhar > "Adicionar ao ecrã principal".

## 4. Enviar aos respondentes

Em **Dados > Ligação para um projeto**, escolhe o instrumento e o projeto e gera a ligação (e o código QR). Quem a abrir vê só esse questionário, com o projeto e o envio já configurados. Serve também para preparar um tablet do projeto: no fim de cada resposta, "Nova resposta" deixa o aparelho pronto para o jovem seguinte.

## 5. Alterar itens depois do painel de peritos

Todos os itens, escalas, guiões e a correspondência do índice de discrepância estão em `js/dados.js`. Edita só esse ficheiro. Depois de publicar, muda a versão em `sw.js` (`erp-v1` para `erp-v2`) para os telemóveis receberem a atualização.

## Análise estatística (módulo Python)

Há duas formas de correr as mesmas análises, com o mesmo código (`analise/analise.py`):

- **Na app, separador Análise.** O Python corre no browser (Pyodide); da primeira vez descarrega cerca de 20 MB. Dá para simular dados com uma estrutura conhecida ou analisar as respostas recolhidas. Inclui fiabilidade (alfa e ómega), análise paralela, AFE (eixo principal, promax), AFC de 3 contra 5 fatores, ICC por projeto e índice de discrepância.
- **No notebook `analise/analise_instrumentos_v1.ipynb`.** É a versão reprodutível para a tese, com uma simulação de Monte Carlo sobre a dimensão da amostra. Para correr: `pip install -r analise/requirements.txt`, depois `jupyter notebook` na pasta `analise`.

**Validação obrigatória.** Os resultados são exploratórios. A app e o notebook exportam os dados simulados em CSV e geram a sintaxe SPSS equivalente (`validacao_erpj.sps`). A AFC final deve ser feita no R (lavaan, estimador WLSMV), no JASP ou no AMOS. O código foi verificado contra o scipy (normal bivariada), o pingouin (alfa), o factor_analyzer (extração fatorial) e o statsmodels (ICC). A rotação promax segue o R (`stats::promax`) e pode diferir do SPSS na segunda casa decimal.

**Ponto de atenção para a orientação:** no banco atual, o seguimento tem um só item na ERP-J (J28). No modelo de 5 fatores, esse fator só se estima fixando a variância residual a zero. Para testar o seguimento como dimensão autónoma, são precisos pelo menos dois ou três itens.

Depois de alterar itens em `js/dados.js`, corre `node ferramentas/exportar_banco.js` para atualizar `analise/banco_v5.json`.

## Decisões a confirmar com a orientação

- **Escalas:** segui a regra do Anexo E. Os itens do RESPONSIVE usam frequência (Nunca a Sempre); os da ECPC-J e os novos usam concordância de 1 a 5; ambos com "Não sei", que fica fora das médias. Alguns itens novos estão formulados como pergunta (J21, J22, J28) e ficam com escala de concordância; a harmonização decide-se nas entrevistas cognitivas.
- **Ordem dos itens:** segue o banco, com os pares candidatos seguidos. Para o pré-teste pode convir separar os pares ou baralhar a ordem.
- **Pergunta de filtro:** fica registada, mas não salta itens. O Anexo E não diz se deve saltar.
- **Acrescentos meus (não constam do Anexo E):** idade e género (necessários para a invariância da medida, secção E.11, passo 7), a função na ECPCR-E e a entidade na ECPCR-C, e os textos de consentimento. Os textos de consentimento são provisórios e têm de ser revistos com a orientação e a comissão de ética.
- **Índice de discrepância:** calcula-se a média de cada respondente nos itens da dimensão e, depois, a média por projeto. O Anexo E não fixa limiares, por isso a tabela mostra só o valor e o sinal.
- **RGPD e menores:** a app não recolhe nomes. Os dados ficam no Google Drive da tua conta. Confirma com a comissão de ética se este alojamento é aceitável, sobretudo para participantes com menos de 18 anos.

## Ficheiros

- `index.html`, `css/app.css`, `js/app.js`: a app.
- `js/dados.js`: banco de itens, escalas, ficha, guiões e índice.
- `apps-script/Code.gs`: recetor no Google Sheets.
- `analise/`: código Python, notebook, banco em JSON e requisitos.
- `sw.js`, `manifest.webmanifest`, `icons/`: instalação e modo offline.
- `fonts/jakarta.woff2` (Plus Jakarta Sans, licença OFL) e `js/vendor/qrcode.js` (qrcode-generator, licença MIT).
