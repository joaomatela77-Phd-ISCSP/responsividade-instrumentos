/**
 * Recetor dos dados da app "Responsividade · instrumentos".
 * Cola este código em Extensões > Apps Script, numa folha do Google Sheets.
 * Cada instrumento fica numa folha própria (erpj, ecpcre, ecpcrc, ficha, guiao).
 * As colunas novas são acrescentadas sozinhas. Fichas e guiões atualizam a linha existente (mesmo id).
 *
 * Gravações dos guiões: cada ficheiro de áudio fica numa pasta privada do Google Drive
 * e a folha "audio" regista uma linha por gravação (sessão, pergunta, duração, id do ficheiro).
 * Transcrição com o Gemini: opcional e desligada por defeito (ver o fim deste ficheiro e o LEIAME).
 */
const CHAVE_RECOLHA = 'MUDAR-chave-de-recolha';   // vai na ligação enviada aos respondentes
const CHAVE_LEITURA = 'MUDAR-chave-de-leitura';   // só para ti: permite ler os dados na página Resultados
const FOLHAS = ['erpj', 'ecpcre', 'ecpcrc', 'ficha', 'guiao'];
const FOLHA_AUDIO = 'audio';
const PASTA_AUDIO_ID = '';   // opcional: id de uma pasta tua do Drive; vazio = cria a pasta "Responsividade · áudio"

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.chave !== CHAVE_RECOLHA) return saida({ ok: false, erro: 'chave de recolha inválida' });
    if (d.tipo === 'audio') return saida(receberAudio(d));
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    const ids = [];
    try {
      for (const r of d.registos || []) {
        if (!r || !r.id || FOLHAS.indexOf(r.instrumento) < 0) continue;
        guardar(r); ids.push(r.id);
      }
    } finally { lock.releaseLock(); }
    return saida({ ok: true, ids: ids });
  } catch (err) {
    return saida({ ok: false, erro: String(err) });
  }
}

function doGet(e) {
  if (!e.parameter || e.parameter.chave !== CHAVE_LEITURA) return saida({ ok: false, erro: 'chave de leitura inválida' });
  const dados = {};
  FOLHAS.concat([FOLHA_AUDIO]).forEach(function (n) { dados[n] = lerFolha(n); });
  return saida({ ok: true, dados: dados });
}

function lerFolha(nome) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues(), cab = v.shift();
  return v.map(function (l) { const o = {}; cab.forEach(function (k, i) { o[k] = l[i]; }); return o; });
}

function guardar(r) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(r.instrumento) || ss.insertSheet(r.instrumento);
  if (r.instrumento !== FOLHA_AUDIO || !r.recebido) r.recebido = new Date().toISOString();
  let cab = sh.getLastRow() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : ['id'];
  const novas = Object.keys(r).filter(function (k) { return cab.indexOf(k) < 0; });
  if (novas.length || !sh.getLastRow()) {
    cab = cab.concat(novas);
    sh.getRange(1, 1, 1, cab.length).setValues([cab]);
    sh.setFrozenRows(1);
  }
  const linha = cab.map(function (k) { return limpar(r[k]); });
  const n = sh.getLastRow();
  const ids = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues().map(function (x) { return x[0]; }) : [];
  const i = ids.indexOf(r.id);
  if (i >= 0) sh.getRange(i + 2, 1, 1, cab.length).setValues([linha]);
  else sh.getRange(n + 1, 1, 1, cab.length).setValues([linha]);
}

// Evita que um texto escrito por um respondente seja lido como fórmula.
function limpar(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

function saida(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- Gravações (áudio) ---------------- */

// A app envia cada gravação em partes de base64 (cerca de 1,5 MB de áudio por pedido).
// As partes ficam numa subpasta temporária e juntam-se quando chega a última.
function receberAudio(d) {
  const c = d.clip || {};
  if (!c.clip_id || !/^[\w-]{6,64}$/.test(c.clip_id)) return { ok: false, erro: 'gravação sem identificador válido' };
  const partes = Math.max(1, parseInt(d.partes, 10) || 1), parte = parseInt(d.parte, 10) || 0;
  if (parte < 0 || parte >= partes || partes > 400) return { ok: false, erro: 'parte inválida' };
  if (typeof d.dados !== 'string' || !d.dados.length) return { ok: false, erro: 'parte vazia' };
  const ja = procurarAudio(c.clip_id);
  if (ja) return { ok: true, completo: true, fileId: ja.fileId, bytes: ja.bytes, repetido: true };
  const pasta = pastaAudio();
  if (partes === 1) return criarAudio(pasta, c, d.dados);
  const tmp = subpasta(pasta, '_partes_temporarias');
  apagarPorNome(tmp, c.clip_id + '.' + parte);
  tmp.createFile(c.clip_id + '.' + parte, d.dados, 'text/plain');
  if (parte < partes - 1) return { ok: true, parte: parte };
  let b64 = '';
  const usados = [];
  for (let i = 0; i < partes; i++) {
    const it = tmp.getFilesByName(c.clip_id + '.' + i);
    if (!it.hasNext()) return { ok: false, erro: 'falta a parte ' + (i + 1) + ' de ' + partes };
    const f = it.next();
    b64 += f.getBlob().getDataAsString();
    usados.push(f);
  }
  const r = criarAudio(pasta, c, b64);
  usados.forEach(function (f) { f.setTrashed(true); });
  return r;
}

function criarAudio(pasta, c, b64) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ja = procurarAudio(c.clip_id);
    if (ja) return { ok: true, completo: true, fileId: ja.fileId, bytes: ja.bytes, repetido: true };
    const mime = String(c.mime || 'audio/webm').split(';')[0];
    const nome = String(c.ficheiro || c.clip_id).replace(/[^\w.\-]/g, '_');
    const f = pasta.createFile(Utilities.newBlob(Utilities.base64Decode(b64), mime, nome));
    const linha = {};
    ['clip_id', 'sessao', 'guiao', 'q', 'pergunta', 'projeto', 'codigo', 'modo', 'ficheiro', 'mime', 'dur_s', 'criado', 'recuperado'].forEach(function (k) { if (c[k] !== undefined) linha[k] = c[k]; });
    linha.id = c.clip_id;
    linha.instrumento = FOLHA_AUDIO;
    linha.fileId = f.getId();
    linha.bytes = f.getSize();
    linha.link = f.getUrl();
    linha.transcricao_estado = '';
    guardar(linha);
    return { ok: true, completo: true, fileId: linha.fileId, bytes: linha.bytes };
  } finally { lock.releaseLock(); }
}

function procurarAudio(clipId) {
  const l = lerFolha(FOLHA_AUDIO);
  for (let i = 0; i < l.length; i++) if (l[i].id === clipId) return l[i];
  return null;
}

function pastaAudio() {
  if (PASTA_AUDIO_ID) return DriveApp.getFolderById(PASTA_AUDIO_ID);
  const it = DriveApp.getFoldersByName('Responsividade · áudio');
  return it.hasNext() ? it.next() : DriveApp.createFolder('Responsividade · áudio');
}

function subpasta(pasta, nome) {
  const it = pasta.getFoldersByName(nome);
  return it.hasNext() ? it.next() : pasta.createFolder(nome);
}

function apagarPorNome(pasta, nome) {
  const it = pasta.getFilesByName(nome);
  while (it.hasNext()) it.next().setTrashed(true);
}

/* ---------------- Transcrição com o Gemini (opcional) ----------------
 * Desligada por defeito. Para ligar:
 *  1. Cria uma chave da API do Gemini no Google AI Studio. A assinatura Google AI Pro não inclui a API:
 *     o uso da API é faturado à parte, ou fica no nível gratuito. No nível gratuito, a Google pode usar os
 *     conteúdos para melhorar os produtos: não é aceitável para entrevistas, sobretudo com menores.
 *  2. Em Definições do projeto (roda dentada) > Propriedades do script, cria GEMINI_API_KEY com a chave.
 *     A chave nunca fica escrita neste ficheiro.
 *  3. Muda GEMINI_ATIVO para true e confirma o nome do modelo na documentação da Google.
 *  4. Corre uma vez a função ativarTranscricaoAutomatica (transcreve de 10 em 10 minutos)
 *     ou corre transcreverPendentes à mão.
 * A transcrição envia a voz dos participantes para a Google: tem de constar do consentimento e do parecer ética.
 */
const GEMINI_ATIVO = false;
const GEMINI_MODELO = 'gemini-2.5-flash';   // a verificar: confirmar o nome do modelo disponível na tua conta
const GEMINI_API = 'https://generativelanguage.googleapis.com';
const GEMINI_MAX_INLINE = 14 * 1024 * 1024; // acima disto, o ficheiro vai primeiro pela File API
const GEMINI_TENTATIVAS = 3;

function transcreverPendentes() {
  if (!GEMINI_ATIVO) return 'GEMINI_ATIVO está desligado.';
  const chave = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!chave) throw new Error('Falta a propriedade do script GEMINI_API_KEY.');
  const t0 = Date.now();
  let feitas = 0;
  const linhas = lerFolha(FOLHA_AUDIO);
  for (let i = 0; i < linhas.length; i++) {
    const r = linhas[i];
    if (r.transcricao_estado === 'feita' || (r.transcricao_estado === 'erro' && +r.transcricao_tentativas >= GEMINI_TENTATIVAS)) continue;
    if (Date.now() - t0 > 4.5 * 60 * 1000) break; // fica abaixo do limite de 6 minutos por execução
    try {
      const t = transcreverAudio(r, chave);
      r.transcricao_literal = t.literal || '';
      r.transcricao_revista = t.revista || '';
      r.transcricao_notas = t.notas || '';
      r.transcricao_estado = 'feita';
      feitas++;
    } catch (err) {
      r.transcricao_estado = 'erro';
      r.transcricao_notas = String(err && err.message || err).slice(0, 500);
      r.transcricao_tentativas = (+r.transcricao_tentativas || 0) + 1;
    }
    r.transcricao_modelo = GEMINI_MODELO;
    r.transcricao_data = new Date().toISOString();
    r.instrumento = FOLHA_AUDIO;
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try { guardar(r); } finally { lock.releaseLock(); }
  }
  return feitas;
}

function transcreverAudio(r, chave) {
  const f = DriveApp.getFileById(r.fileId), blob = f.getBlob(), mime = String(r.mime || blob.getContentType()).split(';')[0];
  const audio = f.getSize() <= GEMINI_MAX_INLINE
    ? { inline_data: { mime_type: mime, data: Utilities.base64Encode(blob.getBytes()) } }
    : { file_data: { mime_type: mime, file_uri: carregarNoGemini(blob, mime, chave) } };
  const corpo = {
    contents: [{ role: 'user', parts: [{ text: pedidoTranscricao(r) }, audio] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json' }
  };
  const resp = UrlFetchApp.fetch(GEMINI_API + '/v1beta/models/' + GEMINI_MODELO + ':generateContent', {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(corpo), muteHttpExceptions: true, headers: { 'x-goog-api-key': chave }
  });
  const txt = resp.getContentText();
  if (resp.getResponseCode() !== 200) throw new Error('Gemini ' + resp.getResponseCode() + ': ' + txt.slice(0, 300));
  const j = JSON.parse(txt), cand = j.candidates && j.candidates[0];
  if (!cand || !cand.content) throw new Error('Gemini sem resposta: ' + txt.slice(0, 300));
  if (cand.finishReason && cand.finishReason !== 'STOP') throw new Error('Gemini terminou com ' + cand.finishReason + ' (gravação longa demais ou bloqueio).');
  return lerJson(cand.content.parts.map(function (p) { return p.text || ''; }).join(''));
}

function lerJson(t) {
  t = String(t).trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  const o = JSON.parse(t);
  if (typeof o.literal !== 'string') throw new Error('resposta sem o campo literal');
  return o;
}

function pedidoTranscricao(r) {
  const sessao = r.q === 'sessao';
  return [
    'És um transcritor para investigação qualitativa em ciências sociais. A gravação está em português europeu.',
    'Contexto: ' + (r.modo === 'participante' ? 'resposta gravada pelo próprio participante, à distância, ' : 'gravação de entrevista ou grupo de discussão, ') +
      'guião ' + r.guiao + ' de um estudo de doutoramento sobre a resposta às propostas dos jovens no Programa Escolhas.',
    sessao ? 'É a gravação da sessão completa, com entrevistador e participante(s).' : 'Pergunta a que a gravação responde: "' + r.pergunta + '"',
    'Devolve só um objeto JSON com três campos de texto:',
    '"literal": transcrição integral e fiel do que é dito, em português europeu. Mantém hesitações, repetições e construções orais. Não corrijas a gramática nem o vocabulário de quem fala. Assinala o que não se percebe com [impercetível] e as pausas longas com [pausa].' +
      (sessao ? ' Identifica os falantes como Entrevistador, Participante 1, Participante 2, e começa cada intervenção com o tempo no formato [mm:ss].' : ''),
    '"revista": a mesma transcrição, com a pontuação corrigida, sem hesitações (ah, hum) nem repetições involuntárias, e com os erros evidentes de reconhecimento corrigidos. Não alteres palavras, registo nem sentido. Não resumas, não acrescentes, não interpretes.',
    '"notas": dúvidas de transcrição (palavras incertas, nomes próprios, siglas) ou texto vazio, se não houver.',
    'Não inventes conteúdo. Se a gravação estiver vazia ou inaudível, deixa "literal" e "revista" vazios e explica em "notas".'
  ].join('\n');
}

// Ficheiros grandes (por exemplo, sessões completas): carregamento retomável na File API do Gemini.
function carregarNoGemini(blob, mime, chave) {
  const bytes = blob.getBytes();
  const ini = UrlFetchApp.fetch(GEMINI_API + '/upload/v1beta/files', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': chave, 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(bytes.length), 'X-Goog-Upload-Header-Content-Type': mime },
    payload: JSON.stringify({ file: { display_name: blob.getName() } })
  });
  const h = ini.getAllHeaders();
  let url = '';
  Object.keys(h).forEach(function (k) { if (k.toLowerCase() === 'x-goog-upload-url') url = h[k]; });
  if (!url) throw new Error('File API: ' + ini.getContentText().slice(0, 300));
  const up = UrlFetchApp.fetch(url, { method: 'post', muteHttpExceptions: true, contentType: mime, payload: bytes, headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' } });
  let file = JSON.parse(up.getContentText()).file;
  if (!file) throw new Error('File API: ' + up.getContentText().slice(0, 300));
  for (let i = 0; i < 20 && file.state === 'PROCESSING'; i++) {
    Utilities.sleep(3000);
    file = JSON.parse(UrlFetchApp.fetch(GEMINI_API + '/v1beta/' + file.name, { muteHttpExceptions: true, headers: { 'x-goog-api-key': chave } }).getContentText());
  }
  if (file.state && file.state !== 'ACTIVE') throw new Error('File API: ficheiro em estado ' + file.state);
  return file.uri;
}

function ativarTranscricaoAutomatica() {
  desativarTranscricaoAutomatica();
  ScriptApp.newTrigger('transcreverPendentes').timeBased().everyMinutes(10).create();
}

function desativarTranscricaoAutomatica() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'transcreverPendentes') ScriptApp.deleteTrigger(t); });
}
