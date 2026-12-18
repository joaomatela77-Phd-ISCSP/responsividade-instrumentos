# Responsividade · instrumentos (v1)

App web instalável (PWA) para recolher os instrumentos provisórios do Anexo E v5: ERP-J, ECPCR-E, ECPCR-C, ficha de acompanhamento de decisões e guiões G1 a G7. Inclui o perfil por projeto e o índice de discrepância (secção E.8), a gravação de voz nos guiões, a resposta a guiões à distância e a transcrição das gravações. Funciona sem rede e envia as respostas para o Google Sheets, e as gravações para o Google Drive, quando houver ligação.

## 1. Pôr os dados a chegar ao Google Sheets (uma vez)

1. Cria uma folha nova no Google Sheets (por exemplo, "Responsividade · dados").
2. Menu **Extensões > Apps Script**. Apaga o que lá estiver e cola o conteúdo de `apps-script/Code.gs`.
3. Muda as duas chaves no topo (`CHAVE_RECOLHA` e `CHAVE_LEITURA`) para palavras tuas, difíceis de adivinhar.
4. **Implementar > Nova implementação > Tipo: App da Web**. Executar como: **eu**. Quem tem acesso: **Qualquer pessoa**. Autoriza quando o Google pedir.
5. Copia o endereço que termina em `/exec`.
6. Na app, abre **Dados** e preenche o endereço, a chave de recolha, a chave de leitura e a lista de projetos. Guarda.
7. Para que nenhum participante tenha de configurar nada, escreve o endereço e a chave de recolha em `js/config.js` e publica. A partir daí, qualquer aparelho que abra a app já envia as respostas e as gravações. A chave de leitura nunca vai para esse ficheiro, porque ele é público.
8. Carrega em **Testar a ligação**. A app confirma se o envio, a leitura e as gravações estão a funcionar, e avisa se o Apps Script ainda for a versão antiga.

Cada instrumento fica numa folha própria (`erpj`, `ecpcre`, `ecpcrc`, `ficha`, `guiao`), uma linha por resposta, uma coluna por item. As fichas e as sessões dos guiões atualizam a mesma linha quando são editadas. As gravações ficam na pasta privada "Responsividade · áudio" do teu Google Drive e na folha `audio`, uma linha por gravação.

**Se já tinhas o Apps Script instalado:** cola de novo o `Code.gs` (mantém as tuas chaves), vai a **Implementar > Gerir implementações**, edita a implementação, escolhe **Nova versão** e implementa. O Google pede uma nova autorização, porque o script passa a escrever no Drive. O endereço `/exec` mantém-se.

## 2. Alojar a app (para os telemóveis)

A app são ficheiros estáticos. A forma mais simples é o GitHub Pages: põe esta pasta num repositório, ativa **Settings > Pages** (branch `main`, pasta raiz) e usa o endereço `https://<utilizador>.github.io/<repositório>/`. Tem de ser https para a instalação e o modo offline funcionarem.

## 3. Instalar no telemóvel

- **Android (Chrome):** abrir o endereço e tocar em "Instalar no telemóvel" (ou menu ⋮ > Instalar app).
- **iPhone (Safari):** botão Partilhar > "Adicionar ao ecrã principal".

## 4. Enviar aos respondentes

Em **Dados > Ligação para um projeto**, escolhe o instrumento e o projeto e gera a ligação (e o código QR). Quem a abrir vê só esse questionário, com o projeto e o envio já configurados, sem tocar em definições. Com `js/config.js` preenchido, a ligação fica curta (só o instrumento e o projeto). Se o participante instalar a app a partir dessa página, a app instalada abre no mesmo questionário, também no iPhone. Para um questionário único, não é preciso instalar: basta abrir a ligação. Serve também para preparar um tablet do projeto: no fim de cada resposta, "Nova resposta" deixa o aparelho pronto para o jovem seguinte.

## 5. Alterar itens depois do painel de peritos

Todos os itens, escalas, guiões e a correspondência do índice de discrepância estão em `js/dados.js`. Edita só esse ficheiro. Depois de publicar, muda a versão em `sw.js` (por exemplo, `erp-v3` para `erp-v4`) para os telemóveis receberem a atualização.

## Análise estatística (módulo Python)

Há duas formas de correr as mesmas análises, com o mesmo código (`analise/analise.py`):

- **Na app, separador Análise.** O Python corre no browser (Pyodide); da primeira vez descarrega cerca de 20 MB. Dá para simular dados com uma estrutura conhecida ou analisar as respostas recolhidas. Inclui fiabilidade (alfa e ómega), análise paralela, AFE (eixo principal, promax), AFC de 3 contra 5 fatores, ICC por projeto e índice de discrepância.
- **No notebook `analise/analise_instrumentos_v1.ipynb`.** É a versão reprodutível para a tese, com uma simulação de Monte Carlo sobre a dimensão da amostra. Para correr: `pip install -r analise/requirements.txt`, depois `jupyter notebook` na pasta `analise`.

**Validação obrigatória.** Os resultados são exploratórios. A app e o notebook exportam os dados simulados em CSV e geram a sintaxe SPSS equivalente (`validacao_erpj.sps`). A AFC final deve ser feita no R (lavaan, estimador WLSMV), no JASP ou no AMOS. O código foi verificado contra o scipy (normal bivariada), o pingouin (alfa), o factor_analyzer (extração fatorial) e o statsmodels (ICC). A rotação promax segue o R (`stats::promax`) e pode diferir do SPSS na segunda casa decimal.

**Ponto de atenção para a orientação:** no banco atual, o seguimento tem um só item na ERP-J (J28). No modelo de 5 fatores, esse fator só se estima fixando a variância residual a zero. Para testar o seguimento como dimensão autónoma, são precisos pelo menos dois ou três itens.

Depois de alterar itens em `js/dados.js`, corre `node ferramentas/exportar_banco.js` para atualizar `analise/banco_v5.json`.

## Gravações e transcrição dos guiões

**Prova de conceito.** Esta parte foi testada no Chromium com um microfone simulado e com o Apps Script a correr numa simulação. Falta testar num Android e num iPhone reais, com o Apps Script e o Drive reais e com o Gemini.

### Na entrevista (investigador)

Em **Guiões > Nova sessão**, assinala o consentimento para a gravação. Depois podes:

- gravar a resposta a cada pergunta (botão **Gravar resposta**);
- ou gravar a sessão completa e, durante a gravação, tocar em **Marcar início desta pergunta** quando passas a cada pergunta. As marcas servem para dividir a transcrição por pergunta.

Cada gravação aparece debaixo da pergunta, com reprodução, duração e estado (no aparelho ou enviada). As gravações ficam guardadas no aparelho (IndexedDB) e seguem para o Drive quando houver rede. Se a app fechar a meio de uma gravação, a gravação é recuperada na abertura seguinte, com perda de, no máximo, os últimos 3 segundos.

Em entrevistas por Zoom ou Teams, a app só capta o que o microfone do aparelho ouve. Para melhor qualidade, grava na própria plataforma e usa a app para as notas.

Cada gravação já enviada tem uma ligação **Abrir no Drive**. A folha `audio` tem também uma coluna `link` com o endereço de cada ficheiro.

### Ver como o participante

Em **Guiões**, o botão **Ver como participante** (G1, G2, G3 e G6) abre o guião tal como o participante o vê. O mesmo acontece com **Dados > Pré-visualizar como participante**, para qualquer questionário ou guião. Uma barra roxa indica a pré-visualização. Nada é guardado nem enviado, e as gravações de teste apagam-se ao voltar ao modo investigador.

### Resposta à distância (participante)

Em **Dados > Ligação para um projeto**, escolhe um guião em "Guiões: resposta à distância" (G1, G2, G3 ou G6), o projeto e um código para o entrevistado, sem nomes. A ligação e o código QR abrem o guião com:

- uma pergunta por ecrã;
- resposta por voz ou por escrito;
- consentimento para participar e consentimento separado para a gravação de voz. Sem o consentimento de voz, só há resposta por escrito.
- uma dica por baixo da caixa de texto: o participante também pode ditar a resposta com o microfone do teclado do telemóvel. Esse ditado é uma função do telemóvel, não da app, e pode passar pelos servidores da Google ou da Apple.

A gravação só é enviada quando o participante avança para a pergunta seguinte: até lá, pode ouvir, apagar e gravar de novo. No fim, o aparelho do participante apaga as suas cópias depois de o Drive confirmar cada ficheiro. Se o participante apagar uma gravação que já foi enviada, o identificador fica em `audios_apagados` na folha `guiao`, para a apagares do Drive. A sessão aparece nos teus **Guiões** com a etiqueta "à distância" depois de carregares os dados.

**G3 (jovens): prova de conceito.** Pede idade (15 a 24 anos) e autorização do encarregado de educação para menores de 18. Só pode ser usado depois da aprovação da comissão de ética e da revisão dos textos de consentimento, que são provisórios. As perguntas do G3 foram escritas para grupo de discussão ("vocês") e podem precisar de adaptação a uma resposta individual.

### Transcrição

Há duas vias. Ambas produzem texto que tem de ser revisto com o áudio antes de entrar na análise.

**A. Local, com o Whisper (recomendada para dados de menores).** A voz não sai do teu computador.

1. Descarrega a pasta "Responsividade · áudio" do Drive e exporta as folhas `audio` e `guiao` em CSV (Ficheiro > Transferir > CSV, uma de cada vez).
2. Na pasta `analise`, instala as dependências: `pip install -r requirements_transcricao.txt`.
3. Corre `python transcrever_v1.py --audio PASTA --folha-audio audio.csv --folha-guiao guiao.csv`.

O script escreve um `.docx` por sessão, organizado por pergunta, e um `.csv` com os segmentos e os tempos. Da primeira vez, descarrega o modelo (o `medium` tem cerca de 1,5 GB [a verificar]). Funciona em Windows e macOS com Python 3.9 ou mais recente. Num portátil sem placa gráfica, conta com um tempo de transcrição da ordem da duração do áudio ou mais (estimativa, confiança média).

**B. Automática, com o Gemini (opcional, desligada por defeito).** O Apps Script envia cada gravação ao Gemini e escreve na folha `audio` duas versões:

- uma literal (com hesitações e com [impercetível] onde não se percebe);
- uma revista (pontuação e erros evidentes corrigidos, sem mudar palavras nem sentido), mais as dúvidas.

Na app, **Guiões > sessão > Carregar transcrições** mostra o texto debaixo de cada gravação, com um botão para o copiar para as notas. Para ligar esta via, segue as instruções no fim do `Code.gs`: chave da API nas Propriedades do script, `GEMINI_ATIVO = true`, e depois a função `ativarTranscricaoAutomatica`.

Cuidados com o Gemini:

- **Custo e dados.** A assinatura Google AI Pro não inclui a API do Gemini, que é faturada à parte (confiança média-alta). No nível gratuito da API, a Google pode usar os conteúdos para melhorar os produtos; no nível pago, não (confiança alta, segundo os termos da API que conheço; confirma antes de usar). Para entrevistas, usa só o nível pago.
- **Ética.** A voz dos participantes passa a ser tratada por um serviço externo: tem de constar do consentimento e do pedido à comissão de ética. Para o G3, prefere a via local.
- **Formato.** O Chrome e o Android gravam em WebM/Opus e o iPhone em MP4/AAC. Não confirmei se a API do Gemini aceita WebM (confiança baixa). Se a folha `audio` mostrar um erro de formato, diz-me e acrescento a conversão; a via local aceita os dois formatos.
- **Fidelidade.** A versão "revista" é uma ajuda de leitura. Para a análise, cita a versão literal, revista por ti com o áudio.
- **Modelo.** O nome do modelo (`gemini-2.5-flash`) está marcado [a verificar] no `Code.gs`: confirma-o na documentação da Google.

Também podes abrir uma gravação no Google Drive e pedir a transcrição à app Gemini, à mão. Os dados ficam sujeitos às definições de atividade da tua conta Gemini.

### Limites desta versão

- **iPhone.** O Safari pode apagar os dados de sites não instalados ao fim de alguns dias sem uso. Instala a app no ecrã principal e envia as gravações no próprio dia.
- **Gravações longas.** Cada gravação de pergunta pára aos 15 minutos e a gravação da sessão às 3 horas. Uma hora de sessão ocupa cerca de 15 MB.
- **Envio.** O envio para o Drive faz-se em partes de cerca de 1,5 MB. Uma gravação só se apaga do aparelho depois de o Drive confirmar o tamanho do ficheiro.

## Decisões a confirmar com a orientação

- **Escalas:** segui a regra do Anexo E. Os itens do RESPONSIVE usam frequência (Nunca a Sempre); os da ECPC-J e os novos usam concordância de 1 a 5; ambos com "Não sei", que fica fora das médias. Alguns itens novos estão formulados como pergunta (J21, J22, J28) e ficam com escala de concordância; a harmonização decide-se nas entrevistas cognitivas.
- **Ordem dos itens:** segue o banco, com os pares candidatos seguidos. Para o pré-teste pode convir separar os pares ou baralhar a ordem.
- **Pergunta de filtro:** fica registada, mas não salta itens. O Anexo E não diz se deve saltar.
- **Acrescentos meus (não constam do Anexo E):** idade e género (necessários para a invariância da medida, secção E.11, passo 7), a função na ECPCR-E e a entidade na ECPCR-C, e os textos de consentimento. Os textos de consentimento são provisórios e têm de ser revistos com a orientação e a comissão de ética.
- **Índice de discrepância:** calcula-se a média de cada respondente nos itens da dimensão e, depois, a média por projeto. O Anexo E não fixa limiares, por isso a tabela mostra só o valor e o sinal.
- **RGPD e menores:** a app não recolhe nomes. Os dados ficam no Google Drive da tua conta. Confirma com a comissão de ética se este alojamento é aceitável, sobretudo para participantes com menos de 18 anos.
- **Gravação de voz:** a voz é um dado pessoal identificável. Os textos de consentimento para a gravação (investigador e participante) são provisórios. Decide com a orientação se a transcrição pode usar um serviço externo (Gemini) ou só a via local, e quanto tempo se guardam os ficheiros de áudio depois da transcrição.

## Ficheiros

- `index.html`, `css/app.css`, `js/app.js`: a app.
- `js/audio.js`: gravação, armazenamento no aparelho e envio das gravações.
- `js/dados.js`: banco de itens, escalas, ficha, guiões e índice.
- `apps-script/Code.gs`: recetor no Google Sheets e no Drive, com a transcrição opcional pelo Gemini.
- `analise/`: código Python, notebook, banco em JSON e requisitos; `transcrever_v1.py` e `requirements_transcricao.txt` para a transcrição local.
- `sw.js`, `manifest.webmanifest`, `icons/`: instalação e modo offline.
- `fonts/jakarta.woff2` (Plus Jakarta Sans, licença OFL) e `js/vendor/qrcode.js` (qrcode-generator, licença MIT).
