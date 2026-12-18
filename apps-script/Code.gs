/**
 * Recetor dos dados da app "Responsividade · instrumentos".
 * Cola este código em Extensões > Apps Script, numa folha do Google Sheets.
 * Cada instrumento fica numa folha própria (erpj, ecpcre, ecpcrc, ficha, guiao).
 * As colunas novas são acrescentadas sozinhas. Fichas e guiões atualizam a linha existente (mesmo id).
 */
const CHAVE_RECOLHA = 'MUDAR-chave-de-recolha';   // vai na ligação enviada aos respondentes
const CHAVE_LEITURA = 'MUDAR-chave-de-leitura';   // só para ti: permite ler os dados na página Resultados
const FOLHAS = ['erpj', 'ecpcre', 'ecpcrc', 'ficha', 'guiao'];

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.chave !== CHAVE_RECOLHA) return saida({ ok: false, erro: 'chave de recolha inválida' });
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
  const ss = SpreadsheetApp.getActiveSpreadsheet(), dados = {};
  FOLHAS.forEach(function (n) {
    const sh = ss.getSheetByName(n);
    if (!sh || sh.getLastRow() < 2) { dados[n] = []; return; }
    const v = sh.getDataRange().getValues(), cab = v.shift();
    dados[n] = v.map(function (l) { const o = {}; cab.forEach(function (k, i) { o[k] = l[i]; }); return o; });
  });
  return saida({ ok: true, dados: dados });
}

function guardar(r) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(r.instrumento) || ss.insertSheet(r.instrumento);
  r.recebido = new Date().toISOString();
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
