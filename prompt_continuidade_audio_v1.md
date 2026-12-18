# Prompt de continuidade: áudio e transcrição nos guiões (v1)

Copia tudo o que está abaixo da linha para a nova conversa do Claude Code, com o repositório `joaomatela77-Phd-ISCSP/responsividade-instrumentos` ligado à sessão.

---

Continuação de trabalho anterior. Sou o João Matela, doutorando em Política Social no ISCSP. Responde em português europeu (AO90), por tu, de forma concisa.

## Contexto

O repositório `joaomatela77-Phd-ISCSP/responsividade-instrumentos` (público, publicado no GitHub Pages em https://joaomatela77-phd-iscsp.github.io/responsividade-instrumentos/) tem uma PWA em JavaScript simples, sem passo de compilação. A PWA operacionaliza os instrumentos provisórios do Anexo E v5 do meu doutoramento.

**Instrumentos:**
- questionários ERP-J, ECPCR-E e ECPCR-C;
- ficha de acompanhamento;
- guiões G1 a G7;
- resultados e índice de discrepância.

**Restantes módulos:**
- análise estatística em Python (no browser, via Pyodide 0.29.0, e num notebook);
- exportação para CSV;
- recolha para o Google Sheets através de um Apps Script.

**Ficheiros principais:**
- `index.html`
- `css/app.css`
- `js/dados.js` (`window.BANCO`, com os itens, as escalas e os `GUIOES`)
- `js/app.js` (lógica e vistas, com encaminhamento por `#hash`)
- `sw.js` (cache `erp-v2`, que tem de ser incrementada quando os ficheiros mudam)
- `apps-script/Code.gs` (`doPost` com upsert por `id` e `doGet` com chave de leitura)
- `analise/analise.py`
- `analise/analise_instrumentos_v1.ipynb`
- `LEIAME.md`

**Funcionamento atual dos dados:**
- Os dados ficam no `localStorage` (`erp_registos`, `erp_cfg`) e são sincronizados por POST `text/plain` com JSON.
- Os guiões estão em `vGuioes()`, em `js/app.js`, por volta da linha 316. Cada sessão é um registo `{id, instrumento:'guiao', guiao, contexto, data, n_participantes, codigo, q1..qN}`, com notas de texto por pergunta.

**Quem participa em cada guião:**
- G1 e G2: decisores e chefias. O G1 prevê, em alternativa, resposta escrita ao guião.
- G3: grupo de discussão com jovens dos 15 aos 24 anos, o que inclui menores.
- G4 a G6: dinamizadores, técnicos e consórcio.
- G7: devolução dos resultados.

Lê primeiro o `LEIAME.md` e o código dos guiões antes de mexer.

## Tarefa

Acrescentar áudio aos guiões e preparar a transcrição, para facilitar as entrevistas à distância, em que responder por voz é mais acessível do que escrever.

### 1. Gravação por pergunta (modo investigador)

**Na interface de cada pergunta:**
- Junto à caixa de notas de cada pergunta, acrescentar um botão Gravar/Parar, com contador de tempo.
- Cada gravação fica numa lista própria, com reprodução e eliminação.
- Pode haver mais de uma gravação por pergunta.

**Formato do áudio:**
- Usar a `MediaRecorder` e detetar o tipo suportado com `MediaRecorder.isTypeSupported`: `audio/webm;codecs=opus` no Android e no Chrome, `audio/mp4` no iPhone (Safari).
- Usar `audioBitsPerSecond` de cerca de 32000, com um limite de cerca de 15 minutos por gravação.

**Consentimento da gravação:**
- Gravar só depois de marcada, na sessão, uma caixa obrigatória: "Consentimento para gravação de voz obtido".
- O texto é PROVISÓRIO. Assinala-o no código, como já se faz nos outros consentimentos, porque tem de passar pela comissão de ética.

**Armazenamento e registo:**
- Guardar os ficheiros de áudio em IndexedDB, nunca no `localStorage`.
- O registo da sessão guarda só os metadados: `q{n}_audio` com a lista de `{clip_id, duracao_s, mime, estado}`.

### 2. Gravação da sessão completa (opcional na mesma vista)

**Funcionamento:**
- Um botão "Gravar sessão completa" grava a entrevista inteira.
- Durante a gravação, o investigador pode marcar a pergunta em curso, e a app guarda marcas de tempo: `marcas: [{q, t_s}]`.
- As marcas servem para dividir a transcrição por pergunta.

**Ressalva sobre o Zoom e o Teams:**
- Em entrevistas por Zoom ou Teams, a app não capta o som da outra pessoa, a menos que se use altifalante.
- O `LEIAME.md` deve recomendar gravar nessas ferramentas e usar a app só para as marcas.

### 3. Envio para o Google Drive

**Fila de envio:**
- Criar uma fila de envio própria para o áudio, que funcione sem rede e tente de novo quando falhar.

**No Apps Script:**
- Acrescentar ao `doPost` um tipo de pedido `audio`, com o ficheiro em base64.
- Se o tamanho o exigir, dividir em blocos de cerca de 4 MB e juntá-los no servidor.
- Gravar numa pasta privada do Drive, com o identificador configurável no topo do `Code.gs`.
- Nomear os ficheiros `G?_codigo-sessao_q?_clip.ext`.
- Registar numa folha `audio` o `fileId`, a sessão, a pergunta, a duração e a data.
- Nunca partilhar os ficheiros publicamente.
- Documentar no `LEIAME.md` que é preciso autorizar de novo o Apps Script, por causa da permissão do Drive, e publicar uma nova versão.

**Na app:**
- Apagar a cópia local só depois da confirmação de envio, com uma opção para a manter.
- Na vista Dados, mostrar o espaço ocupado e os ficheiros por enviar.

### 4. Modo participante, para resposta à distância por voz (fase 2: confirma comigo antes de implementar)

- Um link com código de sessão, ao estilo dos parâmetros `?i=…&p=…&s=…&k=…` que já existem, abre um guião em modo participante.
- Nesse modo, aparece uma pergunta por ecrã, com resposta por voz ou por escrito.
- Este modo serve sobretudo para o G1 (decisores sem tempo para a entrevista), para o G2 e para o G6.
- Para os jovens (G3), não implementar sem decisão minha, por causa dos menores e da comissão de ética.

### 5. Transcrição local (no computador do investigador)

**Script `analise/transcrever_v1.py`:**
- Usar o `faster-whisper` (ou o `openai-whisper`), a correr localmente, com a língua `pt`.
- Ler os ficheiros descarregados do Drive e a folha `audio` exportada.
- Produzir uma transcrição por sessão, organizada por pergunta (usando as marcas, no caso da sessão completa), em `.docx` e em `.csv`.
- Incluir as marcas de tempo e o aviso "transcrição automática, rever manualmente".

**Privacidade e documentação:**
- Nada de serviços de transcrição na nuvem, por causa do RGPD e dos menores.
- Acrescentar `requirements` próprios e uma secção no `LEIAME.md` com instruções para o Windows e o macOS.
- A transcrição no telemóvel fica fora do âmbito, por ser lenta e pouco fiável em português europeu.

### 6. Testes e entrega

**Testes:**
- Fazer um teste de ponta a ponta com Playwright e com o Chromium pré-instalado, usando as flags `--use-fake-device-for-media-stream` e `--use-fake-ui-for-media-stream`.
- Usar um servidor simulado para o `/exec` do Apps Script.
- Verificar a gravação, o IndexedDB, a fila, o envio e a eliminação local.
- Testar o `transcrever_v1.py` com um áudio sintético. Se a rede bloquear o download do modelo (Hugging Face), diz-mo e deixa o teste por fazer, sem o simular.

**Na app e na documentação:**
- Incrementar a cache do `sw.js` para `erp-v3`.
- Atualizar o livro de códigos e a exportação CSV com as colunas de áudio.
- Atualizar o `LEIAME.md`.
- Manter o aspeto gráfico atual (navy #12304d/#1d4a73, fonte Jakarta, cartões e ícones SVG).

**Commits:**
- Fazer commit no `main`, com o autor "João Matela" e o email `joaomatela77-Phd-ISCSP@users.noreply.github.com`, seguido de push.

**No fim, dizer-me:**
- o que ficou testado e o que não ficou (por exemplo, iPhone real, Apps Script real, Drive);
- os passos que tenho de fazer no Apps Script.

## Cuidados

- Não pôr chaves reais nem identificadores reais de pastas no repositório, que é público.
- Não recolher nomes de jovens.
- O áudio é um dado pessoal identificável. Lembrar a revisão do consentimento pela comissão de ética e pela orientação.
