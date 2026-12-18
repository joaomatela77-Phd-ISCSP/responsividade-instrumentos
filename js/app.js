/* App de recolha: ERP-J, ECPCR-E, ECPCR-C, ficha de acompanhamento, guiões,
   perfil por projeto e índice de discrepância. Sem dependências. */
{
const BA = window.BANCO;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } }
};
const uid = () => (self.crypto?.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtN = (x, d = 2) => x == null || isNaN(x) ? '–' : x.toLocaleString('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d });

let cfg = Object.assign({ url: '', chave: '', leitura: '', projetos: [], cpcj: true, inv: false, manterAudio: true }, LS.get('erp_cfg', {}));
const PADRAO = window.CONFIG || {};
if (!cfg.url && PADRAO.url) { cfg.url = PADRAO.url; if (!cfg.chave) cfg.chave = PADRAO.chave || ''; }
let fixo = Object.assign({ projeto: '', inst: '', guiao: '', sessao: '' }, LS.get('erp_fixo', {}));
let gp = LS.get('erp_gp', null);
let regs = LS.get('erp_registos', []);
let run = LS.get('erp_rascunho', null);
let remotos = [];
const gCfg = () => LS.set('erp_cfg', cfg), gRegs = () => LS.set('erp_registos', regs), gRun = () => run ? LS.set('erp_rascunho', run) : LS.del('erp_rascunho');
const gGP = () => gp ? LS.set('erp_gp', gp) : LS.del('erp_gp');

/* Parâmetros de ligação: ?i=instrumento&p=projeto&s=url&k=chave
   ou, para responder a um guião à distância: ?g=G1&c=código-da-sessão&p=…&s=…&k=… */
const qp = new URLSearchParams(location.search);
if ([...qp.keys()].length) {
  if (qp.get('s')) cfg.url = qp.get('s');
  if (qp.get('k')) cfg.chave = qp.get('k');
  if (qp.get('p')) fixo.projeto = qp.get('p');
  if (qp.get('i')) Object.assign(fixo, { inst: qp.get('i'), guiao: '', sessao: '' });
  if (qp.get('g')) Object.assign(fixo, { inst: 'guiao', guiao: qp.get('g'), sessao: qp.get('c') || '' });
  gCfg(); LS.set('erp_fixo', fixo);
  /* Tira da barra de endereço só o endereço e a chave; o instrumento, o projeto e o código ficam,
     para que a app instalada no ecrã principal (sobretudo no iPhone) abra no mesmo sítio. */
  const fica = new URLSearchParams(); for (const n of ['i', 'g', 'c', 'p']) if (qp.get(n)) fica.set(n, qp.get(n));
  try { history.replaceState(null, '', location.pathname + (fica.toString() ? '?' + fica : '') + (fixo.inst && fixo.inst !== 'guiao' ? '#' + fixo.inst : '')); } catch { }
}

const INST = {
  erpj: { nome: 'ERP-J', longo: 'Escala de Responsividade Percebida pelos Jovens', quem: 'Jovens dos 15 aos 24 anos', cor: '#c8553d' },
  ecpcre: { nome: 'ECPCR-E', longo: 'Capacidade Psicossocial Comunitária de Resposta · equipas', quem: 'Coordenadores, técnicos, dinamizadores e monitores', cor: '#2f9a6e' },
  ecpcrc: { nome: 'ECPCR-C', longo: 'Capacidade Psicossocial Comunitária de Resposta · consórcio', quem: 'Entidade promotora, gestora e parceiros', cor: '#6b5ba7' }
};
const todosItens = { erpj: [...BA.ERPJ_NUCLEO, ...BA.ERPJ_CPCJ, ...BA.ERPJ_COND], ecpcre: BA.ECPCRE, ecpcrc: BA.ECPCRC };
const dimDe = { erpj: BA.DIM_ERPJ, ecpcre: BA.DIM_E, ecpcrc: BA.DIM_C };
const porId = {}; for (const k in todosItens) for (const it of todosItens[k]) porId[k + ':' + it.id] = it;

/* ---------- Diálogo na página ---------- */
function dialogo(txt, botoes) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = `<div class="dlg-c" role="dialog" aria-modal="true"><p>${esc(txt)}</p><div class="row">${botoes.map((b, i) => `<button class="${i ? 'btn' : 'btn sec'}" data-i="${i}">${esc(b)}</button>`).join('')}</div></div>`;
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { d.remove(); res(+b.dataset.i); } });
    document.body.append(d); d.querySelector('button:last-child').focus();
  });
}
function aviso(txt) { const t = $('#toast'); t.textContent = txt; t.classList.add('on'); clearTimeout(aviso.t); aviso.t = setTimeout(() => t.classList.remove('on'), 2600); }

/* ---------- Sincronização com Google Sheets (Apps Script) ---------- */
let aEnviar = false, audioPend = 0, audioProg = '';
async function sincronizar(manual) {
  if (manual && !regs.some(r => !r._env) && !audioPend) { aviso('Nada por enviar.'); return; }
  await enviarRegistos(manual);
  await enviarAudio(manual);
}
const plano = r => { const o = {}; for (const [k, v] of Object.entries(r)) if (k !== '_env') o[k] = v && typeof v === 'object' ? JSON.stringify(v) : v; return o; };
async function enviarRegistos(manual) {
  const pend = regs.filter(r => !r._env);
  atualizarEstado();
  if (!pend.length) return;
  if (!cfg.url) { if (manual) aviso('Falta o endereço do Google Sheets (Dados e definições).'); return; }
  if (aEnviar || !navigator.onLine) { if (manual && !navigator.onLine) aviso('Sem ligação. Os dados ficam guardados neste aparelho.'); return; }
  aEnviar = true;
  try {
    const corpo = { chave: cfg.chave, registos: pend.map(plano) };
    const resp = await fetch(cfg.url, { method: 'POST', body: JSON.stringify(corpo) });
    const j = await resp.json();
    if (!j.ok) throw new Error(j.erro || 'recusado');
    const ok = new Set(j.ids || []);
    regs.forEach(r => { if (ok.has(r.id)) r._env = Date.now(); });
    gRegs(); if (manual) aviso(`Enviados ${ok.size} registos.`);
  } catch (e) {
    if (manual) aviso('Não foi possível enviar: ' + e.message + '. Os dados continuam guardados.');
  } finally { aEnviar = false; atualizarEstado(); }
}
async function enviarAudio(manual) {
  if (!self.AUDIO) return;
  try {
    if (cfg.url) {
      // Participante: guarda a cópia enquanto responde (para ouvir e regravar) e apaga-a no fim, depois do envio confirmado.
      const part = fixo.inst === 'guiao', aResponder = !!(gp && !gp.feito && !gp.previa);
      const r = await AUDIO.enviar(cfg, { manter: part ? aResponder : cfg.manterAudio,
        progresso: p => { audioProg = `A enviar áudio ${p.clip} de ${p.clips}${p.partes > 1 ? ` (${Math.round(100 * (p.parte - 1) / p.partes)}%)` : ''}`; atualizarEstado(); } });
      if (manual && r.enviados) aviso(`Enviadas ${r.enviados} gravações para o Google Drive.`);
      if (manual && r.falhas) aviso(`Falhou o envio de ${r.falhas} gravações: ${r.erro}. Ficam guardadas neste aparelho.`);
      if (part && !aResponder) await AUDIO.apagarCopiasEnviadas();
      if (r.enviados || r.falhas) document.dispatchEvent(new Event('audio-atualizado'));
    }
    audioPend = (await AUDIO.contagem()).porEnviar;
  } catch { }
  audioProg = ''; atualizarEstado();
}
function atualizarEstado() {
  const n = regs.filter(r => !r._env).length, el = $('#estado');
  const t = [n ? `${n} por enviar` : '', audioPend ? `${audioPend} ${audioPend === 1 ? 'gravação' : 'gravações'} por enviar` : ''].filter(Boolean).join(' · ');
  if (el) el.textContent = audioProg || t || (cfg.url ? 'Tudo enviado' : 'Só neste aparelho');
  const ge = $('#gp_estado');
  if (ge && gp?.previa) ge.textContent = 'Pré-visualização: nada foi guardado nem enviado.';
  else if (ge) {
    const tu = gp && gp.guiao === 'G3';
    ge.textContent = (n || audioPend || audioProg)
      ? (navigator.onLine && cfg.url ? `${audioProg || 'A enviar'}… ${tu ? 'não feches' : 'não feche'} esta página.` : `Sem ligação: as respostas ficam guardadas neste aparelho e são enviadas quando ${tu ? 'abrires' : 'abrir'} de novo esta página com rede.`)
      : `Respostas enviadas. ${tu ? 'Já podes' : 'Já pode'} fechar esta página.`;
  }
}
addEventListener('online', () => sincronizar());

/* ---------- Construção dos passos de cada questionário ---------- */
function passos(r) {
  const it = item => ({ t: 'item', item });
  const T = BA.TEXTOS;
  if (r.inst === 'erpj') return [
    { t: 'consent', txt: T.erpj.consentimento, idade: true },
    { t: 'info', txt: T.erpj.instrucao },
    it({ id: 'F1', dim: 'FI', txt: T.erpj.filtro, fmt: 'simnao', ori: 'Pergunta de filtro' }),
    ...(r.resp.F1 === 1 ? [{ t: 'multi', id: 'F2', txt: T.erpj.filtroMeio, op: T.erpj.meios }] : []),
    ...BA.ERPJ_NUCLEO.map(it),
    ...(cfg.cpcj ? BA.ERPJ_CPCJ.map(it) : []),
    ...BA.ERPJ_COND.map(it),
    { t: 'choice', id: 'genero', txt: 'Por fim: como te identificas?', op: ['rapariga', 'rapaz', 'outro', 'prefiro não responder'] },
    { t: 'fim' }];
  if (r.inst === 'ecpcre') {
    const P = T.ecpcre.partes, grp = p => BA.ECPCRE.filter(i => p === 'A' ? i.id.startsWith('EA') : p === 'C' ? i.dim === 'C' : !i.id.startsWith('EA') && i.dim !== 'C');
    return [{ t: 'consent', txt: T.ecpcre.consentimento },
      { t: 'choice', id: 'funcao', txt: 'Qual é a tua função no projeto?', op: T.ecpcre.funcoes },
      { t: 'info', txt: P.A }, ...grp('A').map(it), { t: 'info', txt: P.B }, ...grp('B').map(it), { t: 'info', txt: P.C }, ...grp('C').map(it), { t: 'fim' }];
  }
  return [{ t: 'consent', txt: T.ecpcrc.consentimento },
    { t: 'choice', id: 'entidade', txt: 'Que entidade representa?', op: T.ecpcrc.entidades },
    { t: 'info', txt: T.ecpcrc.instrucao }, ...BA.ECPCRC.map(it), { t: 'fim' }];
}

function iniciar(inst, previa) {
  run = { inst, i: 0, resp: {}, meta: { projeto: fixo.projeto || '' }, inicio: new Date().toISOString(), ...(previa ? { previa: true } : {}) };
  gRun();
  if (location.hash === '#q') render(); else location.hash = 'q';
}

function vQuestionario() {
  if (!run) { location.hash = ''; return ''; }
  document.body.classList.add('resp');
  const ps = passos(run), p = ps[Math.min(run.i, ps.length - 1)];
  const itens = ps.filter(x => x.t === 'item'), pos = p.t === 'item' ? itens.indexOf(p) + 1 : itens.filter((x, k) => ps.indexOf(x) < run.i).length;
  const pct = Math.round(100 * pos / itens.length);
  const topo = (run.previa ? barraPrevia() : '') + `<div class="qtopo"><span>${esc(INST[run.inst].nome)}${run.meta.projeto ? ' · ' + esc(run.meta.projeto) : ''}</span><div class="barra" aria-label="Progresso ${pct}%"><i style="width:${pct}%"></i></div><button class="lnk" id="sair">Sair</button></div>`;
  let corpo = '';
  if (p.t === 'consent') {
    const projs = cfg.projetos.map(x => `<option value="${esc(x)}">`).join('');
    corpo = `<div class="qcard">${ico(run.inst, INST[run.inst].cor)}<h2>${esc(INST[run.inst].longo)}</h2><p>${esc(p.txt)}</p>
      ${fixo.projeto ? '' : `<label>Projeto<input id="c_proj" list="lp" value="${esc(run.meta.projeto)}" autocomplete="off" placeholder="Código do projeto"><datalist id="lp">${projs}</datalist></label>`}
      ${p.idade ? `<label>Idade<select id="c_idade"><option value="">Escolhe</option>${Array.from({ length: 10 }, (_, k) => 15 + k).map(a => `<option ${run.meta.idade == a ? 'selected' : ''}>${a}</option>`).join('')}<option value="outra" ${run.meta.idade === 'outra' ? 'selected' : ''}>Outra idade</option></select></label>
      <label class="chk" id="l_enc" hidden><input type="checkbox" id="c_enc" ${run.meta.consent_enc ? 'checked' : ''}> O meu encarregado de educação autorizou a minha participação.</label>` : ''}
      <label class="chk"><input type="checkbox" id="c_ok" ${run.meta.consent ? 'checked' : ''}> ${run.inst === 'ecpcrc' ? 'Li a informação e aceito participar.' : 'Li a informação e aceito participar.'}</label>
      <p class="erro" id="c_erro"></p><button class="btn big" id="c_go">Começar</button></div>`;
  } else if (p.t === 'info') {
    corpo = `<div class="qcard info">${ILUS_INFO}<p class="lead">${esc(p.txt)}</p><button class="btn big" id="seg">Continuar</button></div>`;
  } else if (p.t === 'item') {
    const it = p.item, E = BA.ESCALAS[it.fmt], v = run.resp[it.id];
    const num = ['conc', 'concA', 'freqE', 'cec'].includes(it.fmt) && E.op.some(o => !o[1]);
    const ops = E.op.map(([val, l]) => `<button class="op v${it.fmt === 'cec' ? val + 1 : val} ${v === val ? 'sel' : ''}" data-v="${val}" aria-pressed="${v === val}">${['simnao', 'a4', 'a5', 'a10'].includes(it.fmt) ? '' : `<b>${val}</b>`}<span>${esc(l)}</span></button>`).join('');
    const d = dimDe[run.inst][it.dim];
    corpo = `<div class="qcard item" style="--c:${d?.cor || '#2e7fa8'}"><p class="cont">${pos} de ${itens.length}</p>${cfg.inv ? `<p class="meta">${esc(it.id)} · ${esc(d?.nome || it.dim)} · ${esc(it.ori)}</p>` : ''}
      <h2 class="q">${esc(it.txt)}</h2>
      <div class="ops ${num ? 'linha' : 'col'}">${ops}</div>
      ${num ? `<div class="ext"><span>${esc(E.op[0][1])}</span><span>${esc(E.op.at(-1)[1])}</span></div>` : ''}
      ${E.ns ? `<button class="op ns ${v === 'NS' ? 'sel' : ''}" data-v="NS">Não sei</button>` : ''}
      <div class="nav"><button class="btn sec" id="ant">Anterior</button><button class="btn sec" id="seg">${v === undefined ? 'Saltar' : 'Seguinte'}</button></div></div>`;
  } else if (p.t === 'multi') {
    const v = run.resp[p.id] || [];
    corpo = `<div class="qcard"><h2 class="q">${esc(p.txt)}</h2><p class="meta">Podes escolher mais do que um.</p>
      ${p.op.map((o, k) => `<label class="chk op2"><input type="checkbox" data-o="${esc(o)}" ${v.includes(o) ? 'checked' : ''}> ${esc(o)}</label>`).join('')}
      <div class="nav"><button class="btn sec" id="ant">Anterior</button><button class="btn" id="seg">Seguinte</button></div></div>`;
  } else if (p.t === 'choice') {
    const v = run.meta[p.id];
    corpo = `<div class="qcard"><h2 class="q">${esc(p.txt)}</h2><div class="ops col">${p.op.map(o => `<button class="op ch ${v === o ? 'sel' : ''}" data-c="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <div class="nav"><button class="btn sec" id="ant">Anterior</button><button class="btn sec" id="seg">Seguinte</button></div></div>`;
  } else if (p.t === 'fim') {
    if (!run.feito) concluir();
    corpo = `<div class="qcard info">${ILUS_FIM}<h2>Obrigado!</h2><p class="lead">As tuas respostas ficaram registadas.</p>
      <button class="btn big" id="nova">Nova resposta</button>${fixo.inst ? '' : '<button class="btn sec" id="inicio">Voltar ao início</button>'}</div>`;
  }
  return topo + corpo;
}

function concluir() {
  if (run.previa) { run.feito = true; gRun(); return; }
  const fim = new Date();
  const rec = { id: uid(), instrumento: run.inst, versao: BA.versao, projeto: run.meta.projeto, inicio: run.inicio, fim: fim.toISOString(), duracao_s: Math.round((fim - new Date(run.inicio)) / 1000) };
  for (const k of ['idade', 'consent', 'consent_enc', 'genero', 'funcao', 'entidade']) if (run.meta[k] !== undefined) rec[k] = run.meta[k];
  if (run.inst === 'erpj') rec.cpcj_incluido = cfg.cpcj;
  for (const [k, v] of Object.entries(run.resp)) rec[k] = Array.isArray(v) ? v.join('; ') : v;
  regs.push(rec); gRegs(); run.feito = true; gRun(); sincronizar();
}

function ligarQuestionario() {
  const ps = passos(run), p = ps[Math.min(run.i, ps.length - 1)];
  const ir = d => { run.i = Math.max(0, Math.min(passos(run).length - 1, run.i + d)); gRun(); render(); scrollTo(0, 0); };
  $('#sair')?.addEventListener('click', async () => {
    if (run.previa) return sairPrevia();
    if (run.feito || await dialogo('Sair do questionário? As respostas dadas até aqui não ficam guardadas.', ['Continuar', 'Sair']) === 1) { run = null; gRun(); document.body.classList.remove('resp'); location.hash = ''; }
  });
  $('#ant')?.addEventListener('click', () => ir(-1));
  $('#seg')?.addEventListener('click', () => {
    if (p.t === 'multi') run.resp[p.id] = [...document.querySelectorAll('[data-o]:checked')].map(x => x.dataset.o);
    ir(1);
  });
  if (p.t === 'consent') {
    const idade = $('#c_idade'), enc = $('#l_enc');
    const upd = () => { if (enc) enc.hidden = !(idade.value && idade.value !== 'outra' && +idade.value < 18); };
    idade?.addEventListener('change', upd); upd();
    $('#c_go').addEventListener('click', () => {
      const err = $('#c_erro'), proj = fixo.projeto || $('#c_proj').value.trim();
      if (!proj) return err.textContent = 'Indica o projeto.';
      if (idade && !idade.value) return err.textContent = 'Indica a tua idade.';
      if (idade && idade.value === 'outra') return err.textContent = 'Este questionário destina-se a jovens dos 15 aos 24 anos.';
      if (enc && !enc.hidden && !$('#c_enc').checked) return err.textContent = 'Para participar com menos de 18 anos é preciso a autorização do encarregado de educação.';
      if (!$('#c_ok').checked) return err.textContent = 'Para continuar, assinala que aceitas participar.';
      Object.assign(run.meta, { projeto: proj, consent: true });
      if (idade) { run.meta.idade = +idade.value; run.meta.consent_enc = +idade.value < 18 ? true : ''; }
      ir(1);
    });
  }
  document.querySelectorAll('.op[data-v]').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.v === 'NS' ? 'NS' : +b.dataset.v;
    run.resp[p.item.id] = v;
    document.querySelectorAll('.op').forEach(x => x.classList.toggle('sel', x === b));
    gRun(); setTimeout(() => ir(1), 220);
  }));
  document.querySelectorAll('.op[data-c]').forEach(b => b.addEventListener('click', () => {
    run.meta[p.id] = b.dataset.c; document.querySelectorAll('.op').forEach(x => x.classList.toggle('sel', x === b));
    gRun(); setTimeout(() => ir(1), 220);
  }));
  $('#nova')?.addEventListener('click', () => { const i = run.inst, pj = run.meta.projeto; iniciar(i, run.previa); if (!fixo.projeto) { run.meta.projeto = pj; gRun(); render(); } });
  $('#inicio')?.addEventListener('click', () => { if (run.previa) return sairPrevia(); run = null; gRun(); document.body.classList.remove('resp'); location.hash = ''; });
}

/* ---------- Ilustrações e ícones (SVG em linha) ---------- */
const ICO = {
  erpj: '<path d="M6 9a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5h-5l-6 5v-5a5 5 0 0 1-4-5z"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="16" cy="12" r="1.4" fill="currentColor"/><circle cx="20" cy="12" r="1.4" fill="currentColor"/>',
  ecpcre: '<circle cx="11" cy="10" r="4"/><circle cx="22" cy="11" r="3.2"/><path d="M3 26c0-5 3.6-8 8-8s8 3 8 8M18.5 19.2c4.6-.8 8.5 1.6 8.5 6.8"/>',
  ecpcrc: '<circle cx="16" cy="6.5" r="3.2"/><circle cx="6.5" cy="24" r="3.2"/><circle cx="25.5" cy="24" r="3.2"/><path d="M14.4 9.3 8 21.2M17.6 9.3 24 21.2M9.7 24h12.6"/>',
  ficha: '<rect x="7" y="5" width="18" height="23" rx="3"/><path d="M12 5V3.5h8V5M11.5 13l2.2 2.2 4.3-4.4M11.5 21h9"/>',
  guioes: '<rect x="12" y="3.5" width="8" height="14" rx="4"/><path d="M7.5 14a8.5 8.5 0 0 0 17 0M16 22.5V28M11.5 28h9"/>',
  analise: '<path d="M4 26c4-1 6-14 12-14s8 13 12 14"/><path d="M4 28h24"/><circle cx="9" cy="8" r="1.6" fill="currentColor"/><circle cx="16" cy="5" r="1.6" fill="currentColor"/><circle cx="23" cy="9" r="1.6" fill="currentColor"/>',
  resultados: '<path d="M5 27h22"/><rect x="7" y="15" width="4" height="9" rx="1"/><rect x="14" y="9" width="4" height="15" rx="1"/><rect x="21" y="4" width="4" height="20" rx="1"/>'
};
const ico = (k, c) => `<span class="ico" style="--c:${c}"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg></span>`;
function ilustracao() {
  const n = [[60, 210, '#2e7fa8', 'Condição'], [130, 120, '#2f9a6e', 'Processo'], [215, 175, '#d9952b', 'Resultado'], [290, 90, '#c8553d', 'Circuito'], [355, 175, '#8b7bd1', 'Retorno']];
  return `<svg class="ilus" viewBox="0 0 420 330" role="img" aria-label="Percurso de um contributo dos jovens em cinco elos: condição, processo, resultado, circuito e retorno">
    <defs><radialGradient id="gl" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    <circle cx="210" cy="150" r="150" fill="url(#gl)"/>
    <path d="M14 70h66a12 12 0 0 1 12 12v26a12 12 0 0 1-12 12H44l-16 14v-14H14A12 12 0 0 1 2 108V82a12 12 0 0 1 12-12z" fill="#fff"/>
    <circle cx="30" cy="95" r="4.5" fill="#16324f"/><circle cx="47" cy="95" r="4.5" fill="#16324f"/><circle cx="64" cy="95" r="4.5" fill="#16324f"/>
    <path d="M40 140 C 50 190, 60 205, 60 210 S 100 130, 130 120 S 190 170, 215 175 S 265 95, 290 90 S 340 150, 355 175" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>
    ${n.map(([x, y, c, l], i) => `<g><circle cx="${x}" cy="${y}" r="27" fill="${c}"/><circle cx="${x}" cy="${y}" r="27" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="6"/>
      <text x="${x}" y="${y + 7}" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">${i + 1}</text>
      <text x="${x}" y="${y + (i % 2 ? -38 : 48)}" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">${l}</text></g>`).join('')}
    <path d="M372 232 C 350 312, 120 318, 52 282" fill="none" stroke="#ffd27a" stroke-width="3" stroke-linecap="round"/>
    <path d="M58 270 50 281l13 4" fill="none" stroke="#ffd27a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="215" y="324" text-anchor="middle" font-size="13" font-weight="600" fill="#ffd27a">resposta fundamentada que desce até aos jovens</text></svg>`;
}
const ILUS_INFO = '<svg class="ilus-p" viewBox="0 0 160 90" aria-hidden="true"><path d="M10 12h70a10 10 0 0 1 10 10v22a10 10 0 0 1-10 10H40l-14 12V54H10A10 10 0 0 1 0 44V22a10 10 0 0 1 10-10z" fill="#2e7fa8"/><path d="M80 34h70a10 10 0 0 1 10 10v22a10 10 0 0 1-10 10h-16v12l-14-12H80a10 10 0 0 1-10-10V44a10 10 0 0 1 10-10z" fill="#d9952b"/><circle cx="28" cy="33" r="4" fill="#fff"/><circle cx="45" cy="33" r="4" fill="#fff"/><circle cx="62" cy="33" r="4" fill="#fff"/><path d="M98 56l10 9 20-20" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ILUS_FIM = '<svg class="ilus-p fim" viewBox="0 0 160 120" aria-hidden="true">' + [[20, 20, '#c8553d'], [140, 28, '#2f9a6e'], [30, 96, '#6b5ba7'], [132, 100, '#d9952b'], [12, 60, '#2e7fa8'], [150, 66, '#c8553d'], [52, 8, '#d9952b'], [110, 112, '#2e7fa8']].map(([x, y, c], i) => i % 2 ? `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" rx="2" fill="${c}" transform="rotate(30 ${x} ${y})"/>` : `<circle cx="${x}" cy="${y}" r="6" fill="${c}"/>`).join('') + '<circle cx="80" cy="60" r="40" fill="#2f9a6e"/><path d="M62 61l12 12 24-26" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* ---------- Início ---------- */
let pedidoInstalar = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedidoInstalar = e; if (!location.hash || location.hash === '#inicio') render(); });

function vInicio() {
  if (fixo.inst === 'guiao') {
    const g = guiaoAtual();
    if (!g) return '<section class="hero solo"><h1>Ligação inválida</h1><p>Pede uma ligação nova ao investigador.</p></section>';
    const tu = jovemG(g.id);
    return `<section class="hero solo" style="--c:#2e7fa8">${ico('guioes', '#2e7fa8')}<h1>${esc(tu ? 'Uma conversa sobre as ideias e propostas dos jovens' : g.nome)}</h1>
      <p>${tu ? 'Respondes por voz ou por escrito, ao teu ritmo.' : 'Resposta à distância, por voz ou por escrito, ao seu ritmo.'}${fixo.projeto ? ' · ' + esc(fixo.projeto) : ''}</p>
      ${gp && !gp.feito && gp.guiao === g.id ? '<button class="btn big" id="gp_retomar">Continuar onde fiquei</button>' : ''}<button class="btn big" id="gp_comecar">${gp && !gp.feito ? 'Começar de novo' : 'Começar'}</button>${instalarHTML()}</section>`;
  }
  if (fixo.inst && INST[fixo.inst]) {
    const I = INST[fixo.inst];
    return `<section class="hero solo" style="--c:${I.cor}">${ico(fixo.inst, I.cor)}<h1>${esc(I.longo)}</h1><p>${esc(I.quem)}${fixo.projeto ? ' · Projeto ' + esc(fixo.projeto) : ''}</p>
      ${run && !run.feito ? '<button class="btn big" id="retomar">Retomar questionário</button>' : ''}<button class="btn big" data-ini="${fixo.inst}">Começar</button>${instalarHTML()}</section>`;
  }
  const n = { erpj: 0, ecpcre: 0, ecpcrc: 0, ficha: 0, guiao: 0 };
  for (const r of regs) n[r.instrumento] = (n[r.instrumento] || 0) + 1;
  const cards = Object.entries(INST).map(([k, I]) => `<article class="card" style="--c:${I.cor}">${ico(k, I.cor)}<h3>${esc(I.nome)}</h3><p>${esc(I.longo)}</p><p class="meta">${esc(I.quem)}</p>
    <div class="row"><button class="btn" data-ini="${k}">Responder</button><span class="meta">${n[k]} neste aparelho</span></div></article>`).join('');
  return `<section class="hero"><div><p class="sobre">Doutoramento em Política Social · instrumentos provisórios</p><h1>O que acontece às propostas dos jovens?</h1>
    <p>Recolha dos instrumentos do ${esc(BA.versao)}: questionários para jovens, equipas e consórcios, ficha de acompanhamento de decisões e guiões das entrevistas. Funciona sem rede e envia para o Google Sheets quando houver ligação.</p>
    ${run && !run.feito ? `<button class="btn big" id="retomar">Retomar ${esc(INST[run.inst].nome)} em curso</button>` : ''}${instalarHTML()}</div>
    ${ilustracao()}</section>
    <h2 class="sec">Questionários</h2><section class="grid">${cards}</section><h2 class="sec">Acompanhamento e análise</h2><section class="grid">
    <article class="card" style="--c:#d9952b">${ico('ficha', '#d9952b')}<h3>Ficha de acompanhamento</h3><p>Rasto de cada contributo dos jovens que exija decisão, da entrada à devolução.</p><div class="row"><a class="btn" href="#ficha">Abrir fichas</a><span class="meta">${n.ficha} fichas</span></div></article>
    <article class="card" style="--c:#2e7fa8">${ico('guioes', '#2e7fa8')}<h3>Guiões G1 a G7</h3><p>Entrevistas e grupos de discussão, com notas por pergunta.</p><div class="row"><a class="btn" href="#guioes">Abrir guiões</a><span class="meta">${n.guiao} sessões</span></div></article>
    <article class="card" style="--c:#16324f">${ico('resultados', '#3a6a9a')}<h3>Resultados</h3><p>Perfil por projeto e índice de discrepância entre equipa e jovens.</p><div class="row"><a class="btn" href="#resultados">Ver resultados</a></div></article>
    <article class="card" style="--c:#8b5cb8">${ico('analise', '#8b5cb8')}<h3>Análise estatística</h3><p>Simulação, fiabilidade, AFE, AFC e ICC em Python, no browser. Para validar depois em SPSS.</p><div class="row"><a class="btn" href="#analise">Abrir análise</a></div></article>
    </section>`;
}
function instalarHTML() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), inst = matchMedia('(display-mode: standalone)').matches;
  if (inst) return '';
  if (pedidoInstalar) return '<button class="btn sec" id="instalar">Instalar no telemóvel</button>';
  if (ios) return '<p class="meta">Para instalar no iPhone: botão Partilhar, depois "Adicionar ao ecrã principal".</p>';
  return '';
}

/* ---------- Ficha de acompanhamento ---------- */
let fichaAberta = null;
function estadoFicha(f) {
  if (!f.decisao || f.decisao === 'ainda sem decisão') return ['pend', 'Sem decisão'];
  if (f.jovens_informados !== 'sim') return ['dev', 'Falta devolução'];
  return ['ok', 'Fechada'];
}
function vFicha() {
  if (fichaAberta) {
    const f = fichaAberta, projs = cfg.projetos.map(x => `<option value="${esc(x)}">`).join('');
    const campo = c => {
      const v = esc(f[c.id] ?? ''), id = 'f_' + c.id;
      if (c.t === 'area') return `<label>${esc(c.l)}<textarea id="${id}" rows="3">${v}</textarea></label>`;
      if (c.t === 'sel') return `<label>${esc(c.l)}<select id="${id}"><option value=""></option>${c.op.map(o => `<option ${f[c.id] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
      if (c.t === 'projeto') return `<label>${esc(c.l)}<input id="${id}" list="lpf" value="${v}" autocomplete="off"><datalist id="lpf">${projs}</datalist></label>`;
      return `<label>${esc(c.l)}<input id="${id}" type="${c.t === 'num' ? 'number' : c.t === 'date' ? 'date' : 'text'}" value="${v}"></label>`;
    };
    return `<div class="titulo"><h1>Ficha de acompanhamento</h1><p>Uma ficha por cada contributo dos jovens que exija decisão. Não regista nomes de jovens.</p></div>
      <form id="fform" class="ficha">${BA.FICHA.map(s => `<fieldset><legend><b>${s.s}</b> ${esc(s.nome)} <small>${esc(s.sub)}</small></legend>
      <div class="campos">${s.campos.map(campo).join('')}</div>${cfg.inv ? `<p class="meta">Base: ${esc(s.base)}</p>` : ''}</fieldset>`).join('')}
      <div class="row"><button class="btn" type="submit">Guardar ficha</button><button class="btn sec" type="button" id="fcanc">Cancelar</button></div></form>`;
  }
  const fs = regs.filter(r => r.instrumento === 'ficha').sort((a, b) => (b.data_contributo || '').localeCompare(a.data_contributo || ''));
  const pend = fs.filter(f => estadoFicha(f)[0] !== 'ok').length;
  return `<div class="titulo"><h1>Ficha de acompanhamento de decisões</h1><p>${fs.length} fichas · ${pend} pendentes até terem decisão e devolução.</p>
    <button class="btn" id="fnova">Nova ficha</button></div>
    <div class="lista">${fs.map(f => { const [c, t] = estadoFicha(f); return `<button class="linha-f" data-f="${esc(f.id)}"><span class="chip ${c}">${t}</span><b>${esc(f.n_registo || 's/ n.º')}</b> ${esc(f.projeto)} · ${esc(f.data_contributo)}<span class="txt">${esc((f.proposta || '').slice(0, 140))}</span></button>`; }).join('') || '<p class="meta">Ainda não há fichas neste aparelho.</p>'}</div>`;
}
function ligarFicha() {
  $('#fnova')?.addEventListener('click', () => {
    const n = regs.filter(r => r.instrumento === 'ficha').length + 1;
    fichaAberta = { id: uid(), instrumento: 'ficha', versao: BA.versao, projeto: fixo.projeto || cfg.projetos[0] || '', n_registo: String(n).padStart(3, '0'), data_contributo: hoje() };
    render();
  });
  document.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { fichaAberta = { ...regs.find(r => r.id === b.dataset.f) }; render(); }));
  $('#fcanc')?.addEventListener('click', () => { fichaAberta = null; render(); });
  $('#fform')?.addEventListener('submit', e => {
    e.preventDefault();
    for (const s of BA.FICHA) for (const c of s.campos) { const v = $('#f_' + c.id).value; fichaAberta[c.id] = c.t === 'num' && v !== '' ? +v : v; }
    fichaAberta.atualizado = new Date().toISOString(); delete fichaAberta._env;
    const i = regs.findIndex(r => r.id === fichaAberta.id);
    if (i >= 0) regs[i] = fichaAberta; else regs.push(fichaAberta);
    gRegs(); fichaAberta = null; aviso('Ficha guardada.'); sincronizar(); render();
  });
}

/* ---------- Guiões ---------- */
let guiaoAberto = null;
const fmtT = s => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
const fmtMB = b => fmtN((b || 0) / 1048576, 1) + ' MB';
const perguntasDe = g => g.blocos.flatMap(b => b.q.map(txt => ({ txt, bloco: b.nome }))).map((p, i) => ({ ...p, n: i + 1 }));
const jovemG = id => id === 'G3';
const podeGravar = () => !!self.AUDIO?.suportado();
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21.5"/></svg>';
function botaoGravar(sessao, q, rotulo, extra = '') {
  const a = self.AUDIO?.ativo(), meu = a && a.sessao === sessao && String(a.q) === String(q);
  return `<button type="button" class="grav ${extra} ${meu ? 'rec' : ''}" data-grav="${q}" ${a && !meu ? 'disabled' : ''} aria-pressed="${!!meu}">${MIC}<span>${meu ? 'Parar' : rotulo}</span>${meu ? `<span class="t" data-rec-t>${fmtT((Date.now() - a.t0) / 1000)}</span>` : ''}</button>`;
}
setInterval(() => { const a = self.AUDIO?.ativo(); if (a) document.querySelectorAll('[data-rec-t]').forEach(e => { e.textContent = fmtT((Date.now() - a.t0) / 1000); }); }, 500);

function vGuioes() {
  if (guiaoAberto) {
    const G = guiaoAberto, g = BA.GUIOES.find(x => x.id === G.guiao), perg = perguntasDe(g);
    const a = self.AUDIO?.ativo(), sesRec = a && a.sessao === G.id && a.q === 'sessao', marcas = G.marcas || [];
    const marcaDe = n => marcas.filter(m => m.q === n).at(-1);
    let bl = 0;
    return `<div class="titulo"><h1><span class="tag">${g.id}</span> ${esc(g.nome)}</h1><p>${esc(g.info)}</p>${G.modo === 'participante' ? '<p class="aviso">Respostas dadas pelo participante, à distância.</p>' : ''}</div>
      <div class="aviso">Antes de começar: consentimento informado, garantia de confidencialidade e declaração da dupla condição do investigador. Gravação só com autorização.</div>
      <div class="campos sessao"><label>Projeto ou contexto<input id="s_contexto" value="${esc(G.contexto || '')}"></label><label>Data<input type="date" id="s_data" value="${esc(G.data || hoje())}"></label>
      <label>N.º de participantes<input type="number" id="s_n" value="${esc(G.n_participantes || '')}"></label><label>Código da sessão<input id="s_cod" value="${esc(G.codigo || '')}"></label></div>
      <section class="painel gravacao"><h2>${MIC} Gravação e transcrição</h2>
      ${podeGravar() ? `<label class="chk"><input type="checkbox" id="s_cgrav" ${G.consent_gravacao ? 'checked' : ''}> ${esc(BA.TEXTOS.guiao.gravacao)}</label>
        <div class="row">${botaoGravar(G.id, 'sessao', 'Gravar a sessão completa')}<button type="button" class="btn sec" id="s_transc">Carregar transcrições</button></div>
        <p class="meta">Grava a resposta a cada pergunta ou a sessão inteira. Durante a gravação da sessão, marca o início de cada pergunta: as marcas servem para dividir a transcrição. Em entrevistas por Zoom ou Teams, a app só capta o que o microfone deste aparelho ouve; para melhor qualidade, grava na própria plataforma.</p>
        <div class="clips" data-clips="sessao"></div>` : `<p class="meta">Este browser não permite gravar áudio: é preciso a app aberta em https e um browser recente.</p>${(G.audios || []).length ? '<div class="clips" data-clips="sessao"></div>' : ''}`}
      </section>
      ${g.blocos.map((b, k) => `<section class="bloco"><h3>Bloco ${k + 1}. ${esc(b.nome)} ${b.oe ? `<small>${esc(b.oe)}</small>` : ''}</h3>
        ${b.q.map(() => { const p = perg[bl++], n = p.n, mk = marcaDe(n); return `<div class="pq"><p><b>${n}.</b> ${esc(p.txt)}</p><textarea id="n_q${n}" rows="2" placeholder="Notas">${esc(G['q' + n] || '')}</textarea>
          ${podeGravar() ? `<div class="pq-a">${sesRec ? `<button type="button" class="marcar ${mk ? 'on' : ''}" data-marca="${n}">${mk ? 'Marcada aos ' + fmtT(mk.t_s) + ' · marcar de novo' : 'Marcar início desta pergunta'}</button>` : `${botaoGravar(G.id, n, 'Gravar resposta', 'peq')}${mk ? `<span class="meta">Marcada aos ${fmtT(mk.t_s)} na gravação da sessão</span>` : ''}`}</div>` : ''}
          <div class="clips" data-clips="${n}"></div></div>`; }).join('')}</section>`).join('')}
      ${g.fecho ? `<p class="meta">${esc(g.fecho)}</p>` : ''}
      <div class="row"><button class="btn" id="g_ok">Guardar notas</button><button class="btn sec" id="g_x">Fechar</button></div>`;
  }
  const ses = regs.filter(r => r.instrumento === 'guiao');
  return `<div class="titulo"><h1>Guiões das entrevistas e dos grupos de discussão</h1><p>Semiestruturados. Cada bloco liga-se a um objetivo específico e a uma dimensão da responsividade. Cada pergunta aceita notas e gravações de voz.</p></div>
    <div class="grid">${BA.GUIOES.map(g => `<article class="card"><h3><span class="tag">${g.id}</span> ${esc(g.nome)}</h3><p class="meta">${esc(g.info)}</p>
      <div class="row"><button class="btn" data-g="${g.id}">Nova sessão</button>${BA.TEXTOS.guiao.participante.includes(g.id) ? `<button class="btn sec" data-previa="${g.id}">Ver como participante</button>` : ''}<span class="meta">${ses.filter(s => s.guiao === g.id).length} sessões</span></div></article>`).join('')}</div>
    ${ses.length ? `<h2>Sessões registadas</h2><div class="lista">${ses.map(s => `<button class="linha-f" data-s="${esc(s.id)}"><span class="tag">${esc(s.guiao)}</span> ${esc(s.contexto)} · ${esc(s.data)} ${esc(s.codigo || '')}${s.modo === 'participante' ? ' · <span class="chip ok">à distância</span>' : ''}${(s.audios || []).length ? ` · ${(s.audios || []).length} gravações` : ''}</button>`).join('')}</div>` : ''}`;
}
function lerGuiao() {
  const g = guiaoAberto;
  if (!g || !$('#s_contexto')) return;
  Object.assign(g, { contexto: $('#s_contexto').value, data: $('#s_data').value, n_participantes: $('#s_n').value, codigo: $('#s_cod').value });
  if ($('#s_cgrav')) g.consent_gravacao = $('#s_cgrav').checked;
  document.querySelectorAll('[id^=n_q]').forEach(t => { g[t.id.slice(2)] = t.value; });
}
function guardarGuiao(silencioso) {
  const g = guiaoAberto;
  if (!g) return;
  lerGuiao();
  g.atualizado = new Date().toISOString(); delete g._env;
  const i = regs.findIndex(r => r.id === g.id);
  if (i >= 0) regs[i] = { ...g }; else regs.push({ ...g });
  gRegs(); if (!silencioso) aviso('Notas guardadas.');
}
function rerender() { lerGuiao(); const y = scrollY; render(); document.querySelectorAll('.qcard').forEach(c => c.classList.add('sem-anim')); scrollTo(0, y); }
function ligarGuioes() {
  document.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { guiaoAberto = { id: uid(), instrumento: 'guiao', modo: 'investigador', guiao: b.dataset.g, versao: BA.versao }; render(); scrollTo(0, 0); }));
  document.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => { guiaoAberto = { ...regs.find(r => r.id === b.dataset.s) }; render(); scrollTo(0, 0); }));
  $('#g_x')?.addEventListener('click', async () => { if (self.AUDIO?.ativo()) await AUDIO.parar(); guardarGuiao(true); guiaoAberto = null; render(); sincronizar(); });
  $('#g_ok')?.addEventListener('click', () => { guardarGuiao(); sincronizar(); });
  $('#s_cgrav')?.addEventListener('change', () => guardarGuiao(true));
  $('#s_transc')?.addEventListener('click', async () => { if (await carregarRemotos()) preencherClips(); });
  if (guiaoAberto) preencherClips();
}

/* Gravar, marcar e apagar (o mesmo código serve o investigador e o participante). */
function registoDaSessao(id) {
  if (guiaoAberto?.id === id) return guiaoAberto;
  if (gp?.id === id) return gp;
  return regs.find(r => r.id === id);
}
function guardarSessao(o) {
  if (o === guiaoAberto) guardarGuiao(true);
  else if (o === gp) gGP();
  else if (o) { delete o._env; gRegs(); }
}
function anexarClip(clip) {
  const o = clip && registoDaSessao(clip.sessao);
  if (o && !(o.audios || []).some(x => x.clip_id === clip.clip_id)) {
    o.audios = [...(o.audios || []), { clip_id: clip.clip_id, q: clip.q, dur_s: clip.dur_s, ficheiro: clip.ficheiro, ...(clip.recuperado ? { recuperado: true } : {}) }];
    guardarSessao(o);
  }
  if (['#guioes', '#gp'].includes(location.hash)) rerender();
  // O participante pode ouvir e regravar: a gravação só segue quando avança para a pergunta seguinte.
  if (o !== gp || gp?.feito) { enviarRegistos(); enviarAudio(); }
}
async function alternarGravacao(q) {
  if (AUDIO.ativo()) { await AUDIO.parar(); return; }
  let o, dados;
  if (location.hash === '#gp' && gp) {
    const p = perguntasDe(guiaoAtual())[+q - 1];
    o = gp; dados = { guiao: gp.guiao, q: +q, pergunta: p.txt, projeto: gp.meta.projeto || '', codigo: gp.meta.codigo || '', modo: gp.previa ? 'previa' : 'participante' };
  } else if (guiaoAberto) {
    lerGuiao();
    if (!guiaoAberto.consent_gravacao) return aviso('Assinala primeiro que o consentimento para a gravação foi obtido.');
    guardarGuiao(true);
    const g = BA.GUIOES.find(x => x.id === guiaoAberto.guiao), p = q === 'sessao' ? null : perguntasDe(g)[+q - 1];
    o = guiaoAberto; dados = { guiao: g.id, q: q === 'sessao' ? 'sessao' : +q, pergunta: p ? p.txt : '', projeto: o.contexto || '', codigo: o.codigo || '', modo: 'investigador' };
  } else return;
  try { await AUDIO.iniciar({ sessao: o.id, ...dados }, { max_s: q === 'sessao' ? 3 * 3600 : 900, aoParar: anexarClip }); }
  catch (e) { return aviso(e.message); }
  rerender();
}
function marcar(n) {
  const a = AUDIO.ativo(), g = guiaoAberto;
  if (!a || !g || a.q !== 'sessao') return;
  const t = Math.round((Date.now() - a.t0) / 1000);
  g.marcas = [...(g.marcas || []).filter(m => !(m.clip_id === a.clip_id && m.q === n)), { clip_id: a.clip_id, q: n, t_s: t }];
  guardarGuiao(true); rerender();
}
async function apagarClip(id) {
  const part = location.hash === '#gp' && gp, o = part ? gp : guiaoAberto;
  const c = (await AUDIO.porSessao(o?.id)).find(x => x.clip_id === id);
  const enviado = c?.estado === 'enviado';
  const txt = part ? (enviado ? 'Apagar esta gravação? Já foi enviada: fica assinalada para o investigador a apagar do arquivo.' : 'Apagar esta gravação?')
    : (enviado ? 'Apagar esta gravação deste aparelho? No Google Drive continua; apaga lá, se for preciso.' : 'Apagar esta gravação? Ainda não foi enviada: perde-se de vez.');
  if (await dialogo(txt, ['Cancelar', 'Apagar']) !== 1) return;
  await AUDIO.apagar(id);
  if (o) {
    o.audios = (o.audios || []).filter(x => x.clip_id !== id);
    if (o.marcas) o.marcas = o.marcas.filter(m => m.clip_id !== id);
    if (enviado) o.audios_apagados = [...(o.audios_apagados || []), id];
    guardarSessao(o);
  }
  audioPend = (await AUDIO.contagem()).porEnviar; atualizarEstado();
  rerender();
}
let geracaoClips = 0;
const urlsClips = [];
async function preencherClips() {
  const caixas = [...document.querySelectorAll('[data-clips]')], o = location.hash === '#gp' ? gp : guiaoAberto;
  if (!caixas.length || !self.AUDIO || !o) return;
  const ger = ++geracaoClips;
  let clips = [];
  try { clips = await AUDIO.porSessao(o.id); } catch { }
  const conhecidos = new Set(clips.map(c => c.clip_id));
  for (const m of o.audios || []) if (!conhecidos.has(m.clip_id)) clips.push({ ...m, estado: 'enviado', local: false, remoto: true });
  const tr = new Map(remotos.filter(r => r.instrumento === 'audio').map(r => [r.clip_id || r.id, r]));
  const part = o === gp, novos = [], html = {};
  for (const c of clips) {
    if (c.estado === 'a_gravar') continue;
    let src = '';
    if (c.local) { const b = await AUDIO.blob(c.clip_id); if (b) { src = URL.createObjectURL(b); novos.push(src); } }
    const t = tr.get(c.clip_id), txt = t && (t.transcricao_revista || t.transcricao_literal);
    (html[String(c.q)] ||= []).push(`<div class="clip">
      <div class="clip-l">${src ? `<audio controls preload="metadata" src="${src}"></audio>` : `<span class="meta">${part ? 'Gravação enviada' : 'Áudio no Google Drive'}</span>`}
      <span class="dur">${fmtT(c.dur_s)}</span><span class="chip ${c.estado === 'enviado' ? 'ok' : 'dev'}">${c.estado === 'enviado' ? 'Enviada' : part ? 'Gravada' : 'No aparelho'}</span>${c.recuperado ? '<span class="chip pend">Recuperada</span>' : ''}
      ${src && !part ? `<a class="lnk" href="${src}" download="${esc(c.ficheiro)}">Descarregar</a>` : ''}${c.fileId && !part ? `<a class="lnk" href="https://drive.google.com/file/d/${encodeURIComponent(c.fileId)}/view" target="_blank" rel="noopener">Abrir no Drive</a>` : ''}${c.remoto ? '' : `<button type="button" class="lnk" data-apagar-clip="${esc(c.clip_id)}">Apagar</button>`}</div>
      ${c.erro && c.estado !== 'enviado' && !part ? `<p class="meta erro">Envio ainda não feito: ${esc(c.erro)}</p>` : ''}
      ${txt && !part ? `<details class="transc"><summary>Transcrição automática${t.transcricao_modelo ? ` (${esc(t.transcricao_modelo)})` : ''}: rever antes de usar</summary>
        ${t.transcricao_revista ? `<p><b>Versão revista</b></p><p class="tx">${esc(t.transcricao_revista)}</p>` : ''}${t.transcricao_literal ? `<p><b>Versão literal</b></p><p class="tx">${esc(t.transcricao_literal)}</p>` : ''}
        ${t.transcricao_notas ? `<p class="meta"><b>Dúvidas</b> ${esc(t.transcricao_notas)}</p>` : ''}${c.q !== 'sessao' ? `<button type="button" class="btn sec" data-copiar="${esc(c.clip_id)}">Copiar para as notas</button>` : ''}</details>`
        : t?.transcricao_estado === 'erro' && !part ? `<p class="meta erro">Transcrição falhou: ${esc(t.transcricao_notas)}</p>` : ''}</div>`);
  }
  if (ger !== geracaoClips) { novos.forEach(u => URL.revokeObjectURL(u)); return; }
  urlsClips.splice(0).forEach(u => URL.revokeObjectURL(u)); urlsClips.push(...novos);
  for (const cx of caixas) if (cx.isConnected) cx.innerHTML = (html[cx.dataset.clips] || []).join('');
}
function copiarTranscricao(id) {
  const t = remotos.find(r => r.instrumento === 'audio' && (r.clip_id || r.id) === id), m = (guiaoAberto?.audios || []).find(x => x.clip_id === id);
  const ta = m && $('#n_q' + m.q);
  if (!t || !ta) return;
  ta.value = (ta.value ? ta.value + '\n' : '') + (t.transcricao_revista || t.transcricao_literal);
  guardarGuiao(true); aviso('Transcrição copiada para as notas. Revê-a antes de guardar.');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-grav],[data-marca],[data-apagar-clip],[data-copiar]');
  if (!b || !$('#v').contains(b)) return;
  if (b.dataset.grav !== undefined) alternarGravacao(b.dataset.grav);
  else if (b.dataset.marca) marcar(+b.dataset.marca);
  else if (b.dataset.apagarClip) apagarClip(b.dataset.apagarClip);
  else if (b.dataset.copiar) copiarTranscricao(b.dataset.copiar);
});
document.addEventListener('audio-atualizado', () => { if (['#guioes', '#gp'].includes(location.hash)) preencherClips(); });

/* ---------- Pré-visualização: o investigador vê o que o participante vê, sem guardar nem enviar ---------- */
const barraPrevia = () => '<div class="previa" role="status"><span><b>Pré-visualização</b> · nada é guardado nem enviado</span><button class="lnk" id="sair_previa">Voltar ao modo investigador</button></div>';
async function sairPrevia() {
  if (self.AUDIO?.ativo()) await AUDIO.parar();
  if (gp?.previa) { try { for (const c of await AUDIO.porSessao(gp.id)) await AUDIO.apagar(c.clip_id); } catch { } gp = null; gGP(); }
  if (run?.previa) { run = null; gRun(); }
  document.body.classList.remove('resp');
  location.hash = 'dados';
}
function previsualizar(v) {
  if (/^G\d/.test(v)) iniciarGP(true, v); else iniciar(v, true);
}

/* ---------- Guião em modo participante (resposta à distância) ---------- */
const guiaoAtual = () => BA.GUIOES.find(x => x.id === (gp?.guiao || fixo.guiao));
const textosG = id => BA.TEXTOS.guiao[jovemG(id) ? 'jovens' : 'formal'];
function iniciarGP(previa, guiao) {
  gp = { id: uid(), guiao: guiao || fixo.guiao, i: 0, meta: { projeto: fixo.projeto || '', codigo: fixo.sessao || '' }, resp: {}, audios: [], inicio: new Date().toISOString(), ...(previa ? { previa: true } : {}) };
  gGP();
  if (location.hash === '#gp') render(); else location.hash = 'gp'; // a mudança de endereço já desenha a vista
}
function passosGP() { return [{ t: 'consent' }, { t: 'info' }, ...perguntasDe(guiaoAtual()).map(p => ({ t: 'q', p })), { t: 'fim' }]; }
function vGP() {
  const g = guiaoAtual(), T = textosG(g.id), tu = jovemG(g.id);
  document.body.classList.add('resp');
  const ps = passosGP(), p = ps[Math.min(gp.i, ps.length - 1)], N = ps.length - 3;
  const pos = p.t === 'q' ? p.p.n : p.t === 'fim' ? N : 0, pct = Math.round(100 * pos / N);
  const voz = gp.meta.consent_voz && podeGravar();
  const topo = (gp.previa ? barraPrevia() : '') + `<div class="qtopo"><span>${esc(g.id)}${gp.meta.projeto ? ' · ' + esc(gp.meta.projeto) : ''}</span><div class="barra" aria-label="Progresso ${pct}%"><i style="width:${pct}%"></i></div><button class="lnk" id="gp_sair">Sair</button></div>`;
  let c = '';
  if (p.t === 'consent') {
    const m = gp.meta;
    c = `<div class="qcard">${ico('guioes', '#2e7fa8')}<h2>${esc(tu ? 'Uma conversa sobre as ideias e propostas dos jovens' : g.nome)}</h2><p>${esc(T.consentimento)}</p>
      ${fixo.projeto ? '' : `<label>${tu ? 'Projeto' : 'Projeto ou entidade'}<input id="gp_proj" value="${esc(m.projeto)}" autocomplete="off"></label>`}
      ${tu ? `<label>Idade<select id="gp_idade"><option value="">Escolhe</option>${Array.from({ length: 10 }, (_, k) => 15 + k).map(a => `<option ${m.idade == a ? 'selected' : ''}>${a}</option>`).join('')}<option value="outra">Outra idade</option></select></label>
        <label class="chk" id="gp_lenc" hidden><input type="checkbox" id="gp_enc" ${m.consent_enc ? 'checked' : ''}> O meu encarregado de educação autorizou a minha participação.</label>` : ''}
      <label class="chk"><input type="checkbox" id="gp_ok" ${m.consent ? 'checked' : ''}> Li a informação e aceito participar.</label>
      ${podeGravar() ? `<label class="chk"><input type="checkbox" id="gp_voz" ${m.consent_voz ? 'checked' : ''}> ${esc(T.voz)}</label><p class="meta">${tu ? 'Se não aceitares a gravação, respondes por escrito.' : 'Sem gravação, a resposta é por escrito.'}</p>`
        : `<p class="meta">${tu ? 'Neste aparelho só podes responder por escrito.' : 'Neste aparelho só é possível responder por escrito.'}</p>`}
      <p class="erro" id="gp_erro"></p><button class="btn big" id="gp_go">Começar</button></div>`;
  } else if (p.t === 'info') {
    c = `<div class="qcard info">${ILUS_INFO}<p class="lead">${esc(voz ? T.info : (tu ? 'Responde a cada pergunta por escrito, com as tuas palavras. Podes saltar as que não quiseres responder.' : 'Responda a cada pergunta por escrito. Pode saltar as perguntas a que não queira responder.'))}</p><button class="btn big" id="gp_seg">Continuar</button></div>`;
  } else if (p.t === 'q') {
    const n = p.p.n;
    c = `<div class="qcard item gpq" style="--c:#2e7fa8"><p class="cont">Pergunta ${n} de ${N} · ${esc(p.p.bloco)}</p><h2 class="q">${esc(p.p.txt)}</h2>
      ${voz ? `<div class="gp-voz">${botaoGravar(gp.id, n, 'Gravar resposta', 'grande')}<div class="clips" data-clips="${n}"></div></div>` : ''}
      <label>${esc(voz ? T.escrever : (tu ? 'A tua resposta' : 'A sua resposta'))}<textarea id="gp_txt" rows="${voz ? 3 : 6}">${esc(gp.resp['q' + n] || '')}</textarea></label>
      <p class="meta dica">${esc(T.dica)}</p>
      <div class="nav"><button class="btn sec" id="gp_ant">Anterior</button><button class="btn" id="gp_seg">${n === N ? 'Terminar' : 'Seguinte'}</button></div></div>`;
  } else {
    if (!gp.feito) concluirGP();
    c = `<div class="qcard info">${ILUS_FIM}<h2>Obrigado!</h2><p class="lead">${esc(T.fim)}</p><p class="meta" id="gp_estado"></p>
      <button class="btn sec" id="gp_inicio">Voltar ao início</button></div>`;
  }
  return topo + c;
}
function concluirGP() {
  if (gp.previa) { gp.feito = true; gGP(); return; }
  const fim = new Date(), g = guiaoAtual();
  const rec = { id: gp.id, instrumento: 'guiao', modo: 'participante', guiao: g.id, versao: BA.versao, projeto: gp.meta.projeto, contexto: gp.meta.projeto, codigo: gp.meta.codigo, data: hoje(),
    inicio: gp.inicio, fim: fim.toISOString(), duracao_s: Math.round((fim - new Date(gp.inicio)) / 1000), consent: true, consent_voz: !!gp.meta.consent_voz };
  if (jovemG(g.id)) Object.assign(rec, { idade: gp.meta.idade, consent_enc: gp.meta.consent_enc });
  Object.assign(rec, gp.resp, { audios: gp.audios || [] });
  if (gp.audios_apagados) rec.audios_apagados = gp.audios_apagados;
  const i = regs.findIndex(r => r.id === rec.id);
  if (i >= 0) regs[i] = rec; else regs.push(rec);
  gRegs(); gp.feito = true; gGP(); sincronizar();
}
function ligarGP() {
  const ps = passosGP(), p = ps[Math.min(gp.i, ps.length - 1)], tu = jovemG(gp.guiao);
  const guardarTxt = () => { const t = $('#gp_txt'); if (t && p.t === 'q') { gp.resp['q' + p.p.n] = t.value; gGP(); } };
  const ir = async d => { guardarTxt(); if (AUDIO?.ativo()) await AUDIO.parar(); gp.i = Math.max(0, Math.min(ps.length - 1, gp.i + d)); gGP(); render(); scrollTo(0, 0); enviarAudio(); };
  $('#gp_txt')?.addEventListener('input', guardarTxt);
  $('#gp_ant')?.addEventListener('click', () => ir(-1));
  $('#gp_seg')?.addEventListener('click', () => ir(1));
  $('#gp_sair')?.addEventListener('click', async () => {
    if (gp.previa) return sairPrevia();
    if (gp.feito) { gp = null; gGP(); location.hash = ''; return; }
    if (await dialogo(tu ? 'Sair? O que já respondeste fica guardado neste aparelho e podes continuar mais tarde.' : 'Sair? O que já respondeu fica guardado neste aparelho e pode continuar mais tarde.', ['Continuar', 'Sair']) === 1) {
      guardarTxt(); if (AUDIO?.ativo()) await AUDIO.parar(); document.body.classList.remove('resp'); location.hash = '';
    }
  });
  $('#gp_inicio')?.addEventListener('click', () => { if (gp.previa) return sairPrevia(); gp = null; gGP(); document.body.classList.remove('resp'); location.hash = ''; });
  if (p.t === 'consent') {
    const idade = $('#gp_idade'), lenc = $('#gp_lenc');
    const upd = () => { if (lenc) lenc.hidden = !(idade.value && idade.value !== 'outra' && +idade.value < 18); };
    idade?.addEventListener('change', upd); upd();
    $('#gp_go').addEventListener('click', () => {
      const err = $('#gp_erro'), proj = fixo.projeto || $('#gp_proj')?.value.trim() || '';
      if (idade && !idade.value) return err.textContent = 'Indica a tua idade.';
      if (idade && idade.value === 'outra') return err.textContent = 'Esta conversa destina-se a jovens dos 15 aos 24 anos.';
      if (lenc && !lenc.hidden && !$('#gp_enc').checked) return err.textContent = 'Com menos de 18 anos é preciso a autorização do encarregado de educação.';
      if (!$('#gp_ok').checked) return err.textContent = tu ? 'Para continuar, assinala que aceitas participar.' : 'Para continuar, assinale que aceita participar.';
      Object.assign(gp.meta, { projeto: proj, consent: true, consent_voz: !!$('#gp_voz')?.checked });
      if (idade) Object.assign(gp.meta, { idade: +idade.value, consent_enc: +idade.value < 18 ? true : '' });
      ir(1);
    });
  }
  if (p.t === 'q') preencherClips();
  atualizarEstado();
}

/* ---------- Resultados: perfil e índice de discrepância ---------- */
const numV = v => (v === '' || v == null || v === 'NS' || isNaN(+v)) ? null : +v;
const media = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const mediaResp = (r, ids) => media(ids.map(id => numV(r[id])));
function dados() {
  const m = new Map(); for (const r of [...remotos, ...regs]) if (r.id) m.set(r.id, r);
  return [...m.values()];
}
function grupos(lista) { const g = {}; for (const r of lista) (g[r.projeto || '(sem projeto)'] ||= []).push(r); return g; }
function perfil(inst, dims) {
  const lista = dados().filter(r => r.instrumento === inst), g = grupos(lista);
  const itemsDe = ds => todosItens[inst].filter(i => ds.includes(i.dim) && !['simnao', 'a4', 'a5', 'a10'].includes(i.fmt)).map(i => i.id);
  return Object.entries(g).sort().map(([p, rs]) => ({ p, n: rs.length, v: dims.map(([, ds]) => media(rs.map(r => mediaResp(r, itemsDe(ds))))) }));
}
function tabelaPerfil(titulo, inst, dims, max) {
  const rows = perfil(inst, dims);
  if (!rows.length) return `<h3>${titulo}</h3><p class="meta">Sem respostas.</p>`;
  return `<h3>${titulo}</h3><div class="scroll"><table class="perfil"><thead><tr><th>Projeto</th><th>n</th>${dims.map(([l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr><td>${esc(r.p)}</td><td>${r.n}</td>${r.v.map(v => `<td><span class="barra-c"><i style="width:${v == null ? 0 : Math.round(100 * v / max)}%"></i></span>${fmtN(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function vResultados() {
  const ds = dados(), g = { e: grupos(ds.filter(r => r.instrumento === 'ecpcre')), j: grupos(ds.filter(r => r.instrumento === 'erpj')) };
  const projs = [...new Set([...Object.keys(g.e), ...Object.keys(g.j)])].sort();
  const linhas = projs.map(p => {
    const E = g.e[p] || [], J = g.j[p] || [];
    return { p, ne: E.length, nj: J.length, v: BA.DISCREPANCIA.map(d => { const a = media(E.map(r => mediaResp(r, d.equipa))), b = media(J.map(r => mediaResp(r, d.jovens))); return a == null || b == null ? null : a - b; }) };
  });
  const cor = v => { if (v == null) return ''; const a = Math.min(1, Math.abs(v) / 2); return `background:${v > 0 ? `rgba(200,85,61,${(0.12 + 0.6 * a).toFixed(2)})` : `rgba(46,127,168,${(0.12 + 0.6 * a).toFixed(2)})`}`; };
  return `<div class="titulo"><h1>Resultados por projeto</h1><p>${ds.filter(r => ['erpj', 'ecpcre', 'ecpcrc'].includes(r.instrumento)).length} questionários (${regs.length} registos neste aparelho${remotos.length ? `, ${remotos.filter(r => r.instrumento !== 'audio').length} do Google Sheets` : ''}).</p>
    <button class="btn sec" id="r_carregar">Carregar dados do Google Sheets</button></div>
    <section class="painel"><h2>Índice de discrepância entre informantes</h2>
    <p>Média da equipa nos itens espelho da ECPCR-E (Parte B) menos a média dos jovens nos itens correspondentes da ERP-J. Calcula-se a média de cada respondente nos itens da dimensão e, depois, a média dos respondentes do projeto. "Não sei" fica fora do cálculo. Serve para orientar o acompanhamento e a capacitação, e não para classificar equipas.</p>
    <p class="legenda"><span class="sw q"></span>Positivo: a equipa declara práticas que os jovens não percebem <span class="sw f"></span>Negativo: os jovens percebem mais do que a equipa declara</p>
    ${linhas.length ? `<div class="scroll"><table class="disc"><thead><tr><th>Projeto</th><th>n equipa</th><th>n jovens</th>${BA.DISCREPANCIA.map(d => `<th class="${d.sub ? 'sub' : ''}">${esc(d.nome.trim())}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map(l => `<tr><td>${esc(l.p)}</td><td>${l.ne}</td><td>${l.nj}</td>${l.v.map(v => `<td style="${cor(v)}">${v == null ? '–' : (v > 0 ? '+' : '') + fmtN(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="meta">Ainda não há respostas de equipas e de jovens.</p>'}
    </section>
    <section class="painel"><h2>Perfil por projeto</h2><p class="meta">Médias por dimensão. Ficam de fora os itens Sim/Não e de três categorias.</p>
    ${tabelaPerfil('ERP-J (1 a 5)', 'erpj', [['Espaço e voz', ['CP']], ['D1', ['D1']], ['D2', ['D2F', 'D2D']], ['D3', ['D3M', 'D3S']], ['Alcance', ['AL']], ['CPC-J seg.', ['SE']], ['CPC-J conf.', ['CT']]], 5)}
    ${tabelaPerfil('ECPCR-E (1 a 5)', 'ecpcre', [['A1', ['A1']], ['A2', ['A2']], ['A3', ['A3']], ['A4', ['A4']], ['B', ['BD1', 'BD2F', 'BD2D', 'BD3', 'BRA']], ['C', ['C']]], 5)}
    ${tabelaPerfil('ECPCR-C (0 a 4)', 'ecpcrc', [['Participação jovem', ['PJ']], ['Influência', ['DI']], ['Registo', ['RM']]], 4)}</section>`;
}
async function carregarRemotos() {
  if (!cfg.url || !cfg.leitura) { aviso('Indica o endereço e a chave de leitura em Dados e definições.'); return false; }
  try {
    const u = new URL(cfg.url); u.searchParams.set('chave', cfg.leitura);
    const j = await (await fetch(u)).json(); if (!j.ok) throw new Error(j.erro);
    remotos = Object.entries(j.dados).flatMap(([inst, rows]) => rows.map(r => ({ ...r, instrumento: r.instrumento || inst })));
    const na = remotos.filter(r => r.instrumento === 'audio'), nt = na.filter(r => r.transcricao_literal || r.transcricao_revista).length;
    aviso(`Carregados ${remotos.length - na.length} registos e ${na.length} gravações (${nt} com transcrição).`);
    return true;
  } catch (e) { aviso('Falhou: ' + e.message); return false; }
}
function ligarResultados() {
  $('#r_carregar')?.addEventListener('click', async () => { if (await carregarRemotos()) render(); });
}

/* ---------- Banco de itens ---------- */
let filtroBanco = 'erpj', buscaBanco = '';
function vBanco() {
  const lista = todosItens[filtroBanco], D = dimDe[filtroBanco], q = buscaBanco.toLowerCase();
  const visiveis = lista.filter(i => !q || [i.id, i.txt, i.base, i.ori, i.nota].join(' ').toLowerCase().includes(q));
  const res = {}; for (const i of lista) { const r = (res[i.dim] ||= { pre: 0, resp: 0, novo: 0 }); r[i.tipo]++; }
  let dimAnt = '';
  return `<div class="titulo"><h1>Banco de itens</h1><p>${esc(BA.versao)}. Os itens em pares candidatos aparecem lado a lado; a escolha faz-se na validação.</p>
    <div class="row"><select id="b_inst" aria-label="Instrumento">${Object.entries(INST).map(([k, I]) => `<option value="${k}" ${k === filtroBanco ? 'selected' : ''}>${I.nome}</option>`).join('')}</select>
    <input id="b_q" type="search" placeholder="Procurar no texto, base ou nota" value="${esc(buscaBanco)}"></div></div>
    <div class="scroll"><table class="resumo"><thead><tr><th>Dimensão</th><th>Pré-projeto</th><th>RESPONSIVE</th><th>Novos</th><th>Total</th></tr></thead><tbody>
    ${Object.entries(res).map(([d, r]) => `<tr><td>${esc(D[d]?.nome || d)}</td><td>${r.pre}</td><td>${r.resp}</td><td>${r.novo}</td><td><b>${r.pre + r.resp + r.novo}</b></td></tr>`).join('')}</tbody></table></div>
    <div class="banco">${visiveis.map(i => { const h = i.dim !== dimAnt ? `<h3 style="--c:${D[i.dim]?.cor}">${esc(D[i.dim]?.nome || i.dim)}</h3>` : ''; dimAnt = i.dim;
      return h + `<div class="bitem"><b class="cod">${esc(i.id)}</b><div><p>${esc(i.txt)}</p><p class="meta"><span class="chip t-${i.tipo}">${esc(i.ori)}</span> Escala: ${esc(nomeEscala(i.fmt))}</p>
      <p class="meta"><b>Base</b> ${esc(i.base)}${i.nota ? ` · <b>Nota</b> ${esc(i.nota)}` : ''}</p>${i.orig ? `<p class="meta orig"><b>Original</b> "${esc(i.orig)}"</p>` : ''}</div></div>`; }).join('')}</div>`;
}
const nomeEscala = f => ({ freq: 'frequência 1 a 5, com "não sei"', conc: 'concordância 1 a 5, com "não sei"', concA: 'concordância 1 a 5', freqE: 'frequência 1 a 5, com "não sei"', simnao: 'Sim / Não', a4: 'Não, nunca / Sim, algumas vezes / Sim, frequentemente', a5: 'Não / Sim, com dúvidas / Sim', a10: 'Não / Sim, com dificuldade / Sim, sem dificuldade', cec: '0 a 4 (CEC-P)' }[f] || f);
function ligarBanco() {
  $('#b_inst')?.addEventListener('change', e => { filtroBanco = e.target.value; render(); });
  $('#b_q')?.addEventListener('input', e => { buscaBanco = e.target.value; const p = e.target.selectionStart; render(); const n = $('#b_q'); n.focus(); n.setSelectionRange(p, p); });
}

/* ---------- Dados e definições ---------- */
function csv(rows, cols) {
  const c = v => { const s = v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '\ufeff' + [cols.join(';'), ...rows.map(r => cols.map(k => c(r[k])).join(';'))].join('\n');
}
function colunas(inst, rows) {
  const meta = ['id', 'instrumento', 'versao', 'projeto', 'inicio', 'fim', 'duracao_s'];
  const itens = inst in todosItens ? (inst === 'erpj' ? ['F1', 'F2'] : []).concat(todosItens[inst].map(i => i.id)) : [];
  const resto = [...new Set(rows.flatMap(Object.keys))].filter(k => !meta.includes(k) && !itens.includes(k) && k !== '_env');
  return [...meta, ...resto, ...itens];
}
function livroCodigos() {
  const rows = [];
  for (const [k, lista] of Object.entries(todosItens)) for (const i of lista) {
    const E = BA.ESCALAS[i.fmt];
    rows.push({ instrumento: INST[k].nome, codigo: i.id, dimensao: dimDe[k][i.dim]?.nome || i.dim, texto: i.txt, escala: nomeEscala(i.fmt), valores: E.op.map(([v, l]) => `${v}=${l || v}`).join(' | ') + (E.ns ? ' | NS=Não sei' : ''), origem: i.ori, base: i.base, nota: i.nota, original: i.orig });
  }
  return csv(rows, ['instrumento', 'codigo', 'dimensao', 'texto', 'escala', 'valores', 'origem', 'base', 'nota', 'original']);
}
function descarregar(nome, txt) {
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = nome; document.body.append(a); a.click(); a.remove(); } catch { }
}
function vDados() {
  const cont = k => regs.filter(r => r.instrumento === k);
  const tipos = [['erpj', 'ERP-J'], ['ecpcre', 'ECPCR-E'], ['ecpcrc', 'ECPCR-C'], ['ficha', 'Fichas'], ['guiao', 'Guiões']];
  return `<div class="titulo"><h1>Dados e definições</h1><p>Os registos ficam guardados neste aparelho até serem enviados para o Google Sheets.</p></div>
    <section class="painel"><h2>Registos neste aparelho</h2>
    <div class="scroll"><table><thead><tr><th>Instrumento</th><th>Total</th><th>Por enviar</th><th>Exportar</th></tr></thead><tbody>
    ${tipos.map(([k, l]) => `<tr><td>${l}</td><td>${cont(k).length}</td><td>${cont(k).filter(r => !r._env).length}</td><td><button class="lnk" data-csv="${k}">CSV</button> <button class="lnk" data-cp="${k}">Copiar</button></td></tr>`).join('')}</tbody></table></div>
    <div class="row"><button class="btn" id="d_sync">Enviar agora</button><button class="btn sec" id="d_livro">Livro de códigos (CSV)</button><button class="btn sec" id="d_limpar">Apagar registos já enviados</button></div></section>
    <section class="painel"><h2>Gravações dos guiões</h2><div id="d_audio"><p class="meta">A contar…</p></div>
    <label class="chk"><input type="checkbox" id="d_manter" ${cfg.manterAudio ? 'checked' : ''}> Manter uma cópia das gravações neste aparelho depois do envio. Sem esta opção, a cópia só é apagada depois de o Drive confirmar o tamanho do ficheiro.</label>
    <div class="row"><button class="btn" id="d_audio_env">Enviar gravações agora</button><button class="btn sec" id="d_audio_apagar">Apagar cópias já enviadas</button></div></section>
    <section class="painel"><h2>Ligação ao Google Sheets</h2>${PADRAO.url ? `<p class="meta">${cfg.url === PADRAO.url ? 'Este aparelho usa a configuração pré-definida da app (js/config.js): os participantes não precisam de configurar nada.' : 'Atenção: este aparelho usa um endereço diferente do pré-definido na app.'}</p>` : ''}
    <div class="campos"><label>Endereço da app web do Apps Script<input id="d_url" value="${esc(cfg.url)}" placeholder="https://script.google.com/macros/s/.../exec"></label>
    <label>Chave de recolha<input id="d_chave" value="${esc(cfg.chave)}" autocomplete="off"></label>
    <label>Chave de leitura (só investigador)<input id="d_leit" type="password" value="${esc(cfg.leitura)}" autocomplete="off"></label>
    <label>Projetos (um código por linha)<textarea id="d_proj" rows="4">${esc(cfg.projetos.join('\n'))}</textarea></label></div>
    <label class="chk"><input type="checkbox" id="d_cpcj" ${cfg.cpcj ? 'checked' : ''}> Incluir o módulo opcional CPC-J na ERP-J</label>
    <label class="chk"><input type="checkbox" id="d_inv" ${cfg.inv ? 'checked' : ''}> Modo investigador: mostrar código, dimensão e origem dos itens</label>
    <div class="row"><button class="btn" id="d_gravar">Guardar definições</button><button class="btn sec" id="d_testar">Testar a ligação</button><button class="btn sec" id="d_outro">Configurar outro aparelho</button></div><p id="d_teste" class="meta" aria-live="polite"></p><div id="d_outro_out"></div></section>
    <section class="painel"><h2>Ligação para um projeto ou para uma entrevista à distância</h2><p>Gera uma ligação que abre diretamente o questionário, ou um guião para resposta à distância por voz ou por escrito, com o projeto e o envio já configurados. Serve para enviar aos jovens, às equipas ou aos entrevistados, ou para preparar um tablet do projeto.</p>
    <div class="campos"><label>Instrumento<select id="l_inst"><optgroup label="Questionários">${Object.entries(INST).map(([k, I]) => `<option value="${k}">${I.nome}</option>`).join('')}</optgroup>
      <optgroup label="Guiões: resposta à distância">${BA.TEXTOS.guiao.participante.map(id => `<option value="${id}">${id} · ${esc(BA.GUIOES.find(g => g.id === id).nome.split('(')[0].trim())}</option>`).join('')}</optgroup></select></label>
    <label>Projeto<input id="l_proj" list="lpl"><datalist id="lpl">${cfg.projetos.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
    <label id="l_lcod" hidden>Código da sessão ou do entrevistado (sem nomes)<input id="l_cod" autocomplete="off"></label></div><p class="aviso" id="l_nota" hidden></p>
    <div class="row"><button class="btn sec" id="l_gerar">Gerar ligação</button><button class="btn sec" id="l_previa">Pré-visualizar como participante</button></div><div id="l_out"></div></section>
    <section class="painel"><h2>Este aparelho</h2><p>${fixo.inst ? `Está fixado no ${esc(fixo.inst === 'guiao' ? 'guião ' + fixo.guiao : INST[fixo.inst]?.nome || fixo.inst)}${fixo.projeto ? ', projeto ' + esc(fixo.projeto) : ''}.` : 'Modo completo (todos os instrumentos).'}</p>
    ${fixo.inst || fixo.projeto ? '<button class="btn sec" id="d_desfixar">Voltar ao modo completo</button>' : ''}</section>`;
}
function ligarDados() {
  document.querySelectorAll('[data-csv],[data-cp]').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.csv || b.dataset.cp, rows = regs.filter(r => r.instrumento === k), txt = csv(rows, colunas(k, rows));
    if (b.dataset.csv) descarregar(`${k}_${hoje()}.csv`, txt);
    else try { await navigator.clipboard.writeText(txt); aviso('Copiado.'); } catch { aviso('Não foi possível copiar.'); }
  }));
  $('#d_sync').addEventListener('click', () => sincronizar(true));
  $('#d_livro').addEventListener('click', () => descarregar('livro_de_codigos_v5.csv', livroCodigos()));
  $('#d_limpar').addEventListener('click', async () => {
    const n = regs.filter(r => r._env).length;
    if (!n) return aviso('Não há registos enviados para apagar.');
    if (await dialogo(`Apagar ${n} registos já enviados deste aparelho? Continuam no Google Sheets.`, ['Cancelar', 'Apagar']) === 1) { regs = regs.filter(r => !r._env); gRegs(); render(); }
  });
  $('#d_gravar').addEventListener('click', () => {
    Object.assign(cfg, { url: $('#d_url').value.trim(), chave: $('#d_chave').value.trim(), leitura: $('#d_leit').value.trim(), projetos: $('#d_proj').value.split('\n').map(s => s.trim()).filter(Boolean), cpcj: $('#d_cpcj').checked, inv: $('#d_inv').checked });
    gCfg(); aviso('Definições guardadas.'); render(); sincronizar();
  });
  $('#d_desfixar')?.addEventListener('click', () => { fixo = { projeto: '', inst: '', guiao: '', sessao: '' }; LS.set('erp_fixo', fixo); try { history.replaceState(null, '', location.pathname); } catch { } render(); });
  const infoAudio = async () => {
    const el = $('#d_audio'); if (!el) return;
    if (!self.AUDIO || !self.indexedDB) { el.innerHTML = '<p class="meta">Este browser não guarda gravações.</p>'; return; }
    const c = await AUDIO.contagem(); let est = null;
    try { est = await navigator.storage?.estimate?.(); } catch { }
    el.innerHTML = `<p>${c.total} gravações neste aparelho: ${c.porEnviar} por enviar e ${c.enviados} enviadas para o Google Drive. Ocupam ${fmtMB(c.bytes)}${est?.quota ? ` (espaço livre para a app: cerca de ${fmtMB(est.quota - est.usage)})` : ''}.</p>
      <p class="meta">Formato de gravação neste browser: ${esc(AUDIO.tipo() || 'o predefinido do browser')}${podeGravar() ? '' : ' · gravação indisponível (é preciso https)'}.</p>`;
  };
  infoAudio();
  $('#d_manter').addEventListener('change', e => { cfg.manterAudio = e.target.checked; gCfg(); });
  $('#d_audio_env').addEventListener('click', async () => { if (!cfg.url) return aviso('Falta o endereço do Google Sheets.'); await enviarAudio(true); infoAudio(); });
  $('#d_audio_apagar').addEventListener('click', async () => {
    if (!self.AUDIO) return;
    if (await dialogo('Apagar deste aparelho as cópias das gravações já enviadas? Continuam no Google Drive.', ['Cancelar', 'Apagar']) !== 1) return;
    const n = await AUDIO.apagarCopiasEnviadas(); aviso(`Apagadas ${n} cópias.`); infoAudio();
  });
  const updLig = () => {
    const v = $('#l_inst').value, gui = /^G\d/.test(v);
    $('#l_lcod').hidden = !gui;
    const nota = $('#l_nota');
    nota.hidden = !gui;
    nota.textContent = v === 'G3' ? 'Prova de conceito: o G3 em resposta individual à distância envolve jovens, incluindo menores. Só usar depois da aprovação da comissão de ética e da revisão dos textos de consentimento. As perguntas foram escritas para grupo de discussão e podem precisar de adaptação.'
      : 'O entrevistado responde por voz ou por escrito, no telemóvel ou no computador. As gravações seguem para a pasta privada do Google Drive e a sessão aparece nos Guiões. Textos de consentimento provisórios.';
  };
  $('#l_inst').addEventListener('change', updLig); updLig();
  $('#l_previa').addEventListener('click', () => previsualizar($('#l_inst').value));
  $('#d_outro').addEventListener('click', () => {
    if (!cfg.url) return aviso('Guarda primeiro o endereço e a chave de recolha.');
    const u = new URL(location.href.split('#')[0].split('?')[0]);
    u.searchParams.set('s', cfg.url); if (cfg.chave) u.searchParams.set('k', cfg.chave);
    $('#d_outro_out').innerHTML = `<p>Abre esta ligação no outro aparelho (telemóvel ou tablet), ou lê o código QR com a câmara. O aparelho fica com o endereço e a chave de recolha, em modo completo. A chave de leitura não vai na ligação: se precisares dela nesse aparelho, escreve-a lá.</p>
      <p class="url"><code>${esc(u.href)}</code></p><div class="row"><button class="btn sec" id="d_outro_cp">Copiar ligação</button></div><div id="qr2" class="qr"></div>`;
    $('#d_outro_cp').addEventListener('click', async () => { try { await navigator.clipboard.writeText(u.href); aviso('Ligação copiada.'); } catch { aviso('Não foi possível copiar.'); } });
    desenharQR(u.href, '#qr2');
  });
  $('#d_testar').addEventListener('click', async () => {
    const out = $('#d_teste'), url = $('#d_url').value.trim(), chave = $('#d_chave').value.trim(), leit = $('#d_leit').value.trim();
    if (!url) return out.textContent = 'Falta o endereço da app web do Apps Script.';
    out.textContent = 'A testar…';
    try {
      const rp = await (await fetch(url, { method: 'POST', body: JSON.stringify({ chave, registos: [] }) })).json();
      if (!rp.ok) return out.textContent = `O Apps Script respondeu, mas recusou a chave de recolha (${rp.erro}). Confirma que é igual à CHAVE_RECOLHA do Code.gs.`;
      if (!leit) return out.textContent = 'Envio a funcionar. Para testar também a leitura e o Drive, preenche a chave de leitura.';
      const u = new URL(url); u.searchParams.set('chave', leit);
      const j = await (await fetch(u)).json();
      if (!j.ok) return out.textContent = `Envio a funcionar, mas a leitura foi recusada (${j.erro}). Confirma a CHAVE_LEITURA.`;
      if (!('audio' in j.dados)) return out.textContent = 'Envio e leitura a funcionar, mas o Apps Script é a versão antiga, sem gravações: cola o novo Code.gs e publica uma nova versão (Implementar > Gerir implementações > Nova versão).';
      const nr = Object.entries(j.dados).filter(([k]) => k !== 'audio').reduce((s, [, l]) => s + l.length, 0);
      out.textContent = `Tudo a funcionar: ${nr} registos e ${j.dados.audio.length} gravações no Google Sheets. As gravações ficam na pasta "Responsividade · áudio" do teu Google Drive.`;
    } catch (e) { out.textContent = 'Não foi possível contactar o Apps Script. Confirma o endereço (termina em /exec) e que a implementação tem acesso "Qualquer pessoa".'; }
  });
  $('#l_gerar').addEventListener('click', () => {
    const u = new URL(location.href.split('#')[0].split('?')[0]), v = $('#l_inst').value;
    if (/^G\d/.test(v)) { u.searchParams.set('g', v); if ($('#l_cod').value.trim()) u.searchParams.set('c', $('#l_cod').value.trim()); }
    else u.searchParams.set('i', v);
    if ($('#l_proj').value.trim()) u.searchParams.set('p', $('#l_proj').value.trim());
    /* Com a configuração pré-definida (js/config.js) a ligação dispensa o endereço e a chave. */
    if (cfg.url && cfg.url !== PADRAO.url) u.searchParams.set('s', cfg.url);
    if (cfg.chave && (cfg.chave !== PADRAO.chave || cfg.url !== PADRAO.url)) u.searchParams.set('k', cfg.chave);
    $('#l_out').innerHTML = `<p class="url"><code>${esc(u.href)}</code></p><div class="row"><button class="btn sec" id="l_copiar">Copiar ligação</button></div><div id="qr"></div>`;
    $('#l_copiar').addEventListener('click', async () => { try { await navigator.clipboard.writeText(u.href); aviso('Ligação copiada.'); } catch { aviso('Não foi possível copiar.'); } });
    desenharQR(u.href);
  });
}
function desenharQR(txt, alvo = '#qr') {
  const fazer = () => { try { const q = qrcode(0, 'M'); q.addData(txt); q.make(); $(alvo).innerHTML = q.createSvgTag({ cellSize: 4, margin: 2 }); } catch { } };
  if (self.qrcode) return fazer();
  const s = document.createElement('script'); s.src = 'js/vendor/qrcode.js'; s.onload = fazer; document.head.append(s);
}

/* ---------- Análise estatística em Python (Pyodide, no browser) ---------- */
const PY_URL = LS.get('erp_pyodide', null) || 'https://cdn.jsdelivr.net/pyodide/v0.29.0/full/';
let py = null, pyRes = null, pyMsg = '', pyOcupado = false;
let pyOpc = { fonte: 'simulacao', matriz: 'policorica', n_fatores: '', sim: { n_jovens: 300, n_projetos: 20, icc: 0.10, r_fatores: 0.5, estrutura: '3 fatores', r_sub: 0.7, carga: 0.7, p_ns: 0.03, semente: 1 } };
async function carregarPython(msg) {
  if (py) return py;
  msg('A descarregar o Python (cerca de 20 MB, só da primeira vez)…');
  if (!self.loadPyodide) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = PY_URL + 'pyodide.js'; s.onload = ok; s.onerror = () => ko(new Error('não foi possível descarregar o Python. Verifica a ligação.')); document.head.append(s); });
  const p = await loadPyodide({ indexURL: PY_URL });
  msg('A preparar numpy, scipy e pandas…');
  await p.loadPackage(['numpy', 'scipy', 'pandas']);
  let codigo = document.getElementById('py-analise')?.textContent;
  if (!codigo) codigo = await (await fetch('analise/analise.py')).text();
  p.FS.writeFile('/home/pyodide/analise.py', codigo);
  await p.runPythonAsync('import sys\nsys.path.insert(0, "/home/pyodide")\nimport analise');
  return py = p;
}
const fmt3 = v => v == null ? '–' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : fmtN(v, 3)) : esc(v);
function tabelaPy(t, opc = {}) {
  if (!t || !t.linhas?.length) return '<p class="meta">Sem dados.</p>';
  return `<div class="scroll"><table class="py">${opc.sem ? '' : `<thead><tr>${t.colunas.map(c => `<th>${esc(c === 'index' ? '' : c)}</th>`).join('')}</tr></thead>`}
    <tbody>${t.linhas.map(l => `<tr>${l.map((v, i) => { const c = opc.cel ? opc.cel(v, i, l) : ''; return `<td class="${c}">${fmt3(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function vAnalise() {
  const S = pyOpc.sim, n = dados().filter(r => r.instrumento === 'erpj').length;
  const num = (id, l, v, st, mn, mx) => `<label>${l}<input id="${id}" type="number" step="${st}" min="${mn}" max="${mx}" value="${v}"></label>`;
  let r = '';
  if (pyRes?.erro) r = `<div class="aviso">${esc(pyRes.erro)}</div>`;
  else if (pyRes) {
    const pa = pyRes.paralela, k = Math.min(10, pa.observados.length), mx = Math.max(...pa.observados.slice(0, k), 1);
    const afc = pyRes.afc, iA = afc.colunas.indexOf('AIC'), iB = afc.colunas.indexOf('BIC');
    const minA = Math.min(...afc.linhas.map(l => l[iA])), minB = Math.min(...afc.linhas.map(l => l[iB]));
    const um = Object.entries(pyRes.afc_um_item).filter(([, v]) => v.length);
    r = `<div class="aviso"><b>Resultados exploratórios.</b> Servem para simular e verificar o circuito de análise. Os resultados da tese validam-se em SPSS, JASP ou R; a sintaxe SPSS equivalente está no fim.</div>
    <section class="painel"><h2>Amostra</h2><p>${pyRes.n.respondentes} respondentes, ${pyRes.n.projetos} projetos, ${pyRes.n.itens} itens nas dimensões D1 a D3; ${pyRes.n['casos completos']} casos completos.</p></section>
    <section class="painel"><h2>Fiabilidade por dimensão</h2><p class="meta">Alfa com casos completos. Ómega de um fator, sobre correlações de Pearson (comparável com o SPSS) e policóricas.</p>${tabelaPy(pyRes.fiabilidade, { cel: (v, i) => i >= 3 && typeof v === 'number' && v < 0.7 ? 'baixo' : '' })}
    ${pyRes.fiabilidade_equipas ? `<h3>ECPCR-E</h3>${tabelaPy(pyRes.fiabilidade_equipas, { cel: (v, i) => i >= 3 && typeof v === 'number' && v < 0.7 ? 'baixo' : '' })}` : ''}</section>
    <section class="painel"><h2>Análise paralela: ${pa.fatores_sugeridos} ${pa.fatores_sugeridos === 1 ? 'fator sugerido' : 'fatores sugeridos'}</h2><p class="meta">Valores próprios observados contra o percentil 95 de dados aleatórios. Retêm-se os fatores cuja barra escura ultrapassa a clara.</p>
      <div class="pa">${pa.observados.slice(0, k).map((o, i) => `<div class="pa-l"><span>${i + 1}</span><div><i class="o ${o > pa.aleatorios_p95[i] ? 'ret' : ''}" style="width:${100 * o / mx}%"></i><i class="a" style="width:${100 * pa.aleatorios_p95[i] / mx}%"></i></div><small>${fmtN(o)} · ${fmtN(pa.aleatorios_p95[i])}</small></div>`).join('')}</div></section>
    <section class="painel"><h2>AFE com ${pyRes.afe_k} fatores (eixo principal, promax)</h2><p class="meta">Cargas de padrão; a negrito as de 0,30 ou mais. h2 = comunalidade.</p>${tabelaPy(pyRes.afe, { cel: (v, i, l) => i > 0 && i < l.length - 1 && Math.abs(v) >= 0.3 ? 'forte' : i > 0 && i < l.length - 1 ? 'fraco' : '' })}
      ${pyRes.afe_k > 1 ? `<h3>Correlações entre fatores</h3>${tabelaPy(pyRes.afe_cor)}` : ''}</section>
    <section class="painel"><h2>AFC: 3 fatores contra 5 fatores</h2><p class="meta">Máxima verosimilhança. Valores de referência habituais: CFI e TLI ≥ 0,95, RMSEA ≤ 0,06. Entre modelos, AIC e BIC mais baixos indicam melhor equilíbrio entre ajustamento e parcimónia (a verde).</p>
      ${tabelaPy(afc, { cel: (v, i) => (i === iA && v === minA) || (i === iB && v === minB) ? 'melhor' : '' })}
      ${um.length ? `<p class="aviso">No modelo de 5 fatores, ${esc(um.map(([, v]) => v.join(', ')).join('; '))} tem um só item (J28): a variância residual foi fixada a zero. Para testar este fator como dimensão autónoma são precisos pelo menos dois ou três itens.</p>` : ''}
      <details><summary>Cargas estandardizadas</summary>${Object.entries(pyRes.afc_cargas).map(([m, t]) => `<h3>${esc(m)}</h3>${tabelaPy(t)}`).join('')}</details></section>
    <section class="painel"><h2>Variância entre projetos (ICC)</h2><p class="meta">ICC(1) da média de cada dimensão por projeto. Efeito de desenho acima de 2 sugere que a agregação e a análise devem considerar a estrutura multinível.</p>${tabelaPy(pyRes.icc)}</section>
    ${pyRes.discrepancia ? `<section class="painel"><h2>Índice de discrepância${pyOpc.fonte === 'simulacao' ? ' (dados simulados)' : ''}</h2>${tabelaPy(pyRes.discrepancia)}</section>` : ''}
    <section class="painel"><h2>Validar em SPSS</h2><p>${pyRes.csv_jovens ? 'Exporta os dados simulados, abre-os no SPSS e corre a sintaxe: os valores devem coincidir com os desta página (a rotação promax pode diferir na segunda casa decimal).' : 'Exporta a folha erpj em CSV e corre a sintaxe no SPSS.'}</p>
      <div class="row">${pyRes.csv_jovens ? '<button class="btn sec" id="a_csvj">Dados simulados ERP-J (CSV)</button><button class="btn sec" id="a_csve">Dados simulados ECPCR-E (CSV)</button>' : ''}<button class="btn sec" id="a_sps">Sintaxe SPSS (.sps)</button><button class="btn sec" id="a_cps">Copiar sintaxe</button></div>
      <details><summary>Ver sintaxe</summary><pre>${esc(pyRes.spss)}</pre></details></section>`;
  }
  return `<div class="titulo"><h1>Análise estatística</h1><p>Python a correr no próprio browser: os dados não saem do aparelho. Fiabilidade, análise paralela, AFE, AFC (3 contra 5 fatores), ICC e índice de discrepância, segundo o plano de validação (secção E.11).</p></div>
    <section class="painel"><div class="campos">
      <label>Dados<select id="a_fonte"><option value="simulacao" ${pyOpc.fonte === 'simulacao' ? 'selected' : ''}>Simulação</option><option value="dados" ${pyOpc.fonte === 'dados' ? 'selected' : ''}>Respostas recolhidas (${n} ERP-J)</option></select></label>
      <label>Matriz de correlações<select id="a_matriz"><option value="policorica" ${pyOpc.matriz === 'policorica' ? 'selected' : ''}>Policórica (itens ordinais)</option><option value="pearson" ${pyOpc.matriz === 'pearson' ? 'selected' : ''}>Pearson (como o SPSS)</option></select></label>
      <label>N.º de fatores na AFE<input id="a_k" type="number" min="1" max="8" placeholder="pela análise paralela" value="${esc(pyOpc.n_fatores)}"></label></div>
      <fieldset class="sim" ${pyOpc.fonte === 'simulacao' ? '' : 'hidden'}><legend>Parâmetros da simulação</legend><div class="campos">
      ${num('s_n', 'Jovens', S.n_jovens, 10, 20, 5000)}${num('s_p', 'Projetos', S.n_projetos, 1, 2, 200)}${num('s_icc', 'ICC entre projetos', S.icc, 0.01, 0, 0.5)}
      ${num('s_r', 'Correlação entre fatores', S.r_fatores, 0.05, 0, 0.9)}${num('s_l', 'Carga dos itens', S.carga, 0.05, 0.3, 0.9)}${num('s_ns', 'Proporção de "não sei"', S.p_ns, 0.01, 0, 0.3)}
      <label>Estrutura verdadeira<select id="s_e"><option ${S.estrutura === '3 fatores' ? 'selected' : ''}>3 fatores</option><option ${S.estrutura === '5 fatores' ? 'selected' : ''}>5 fatores</option></select></label>
      ${num('s_rs', 'Correlação entre subdimensões (se 5 fatores)', S.r_sub, 0.05, 0, 0.95)}${num('s_seed', 'Semente', S.semente, 1, 1, 99999)}</div>
      <p class="meta">A simulação gera respostas com uma estrutura conhecida, para ver se as análises a recuperam e que dimensão de amostra é precisa.</p></fieldset>
      <div class="row"><button class="btn" id="a_ir" ${pyOcupado ? 'disabled' : ''}>Correr análise</button><span class="meta" id="a_msg">${esc(pyMsg)}</span></div></section>
    <div id="a_res">${r}</div>`;
}
function ligarAnalise() {
  const ler = () => {
    pyOpc.fonte = $('#a_fonte').value; pyOpc.matriz = $('#a_matriz').value; pyOpc.n_fatores = $('#a_k').value;
    const g = id => +$(id).value;
    Object.assign(pyOpc.sim, { n_jovens: g('#s_n'), n_projetos: g('#s_p'), icc: g('#s_icc'), r_fatores: g('#s_r'), carga: g('#s_l'), p_ns: g('#s_ns'), estrutura: $('#s_e').value, r_sub: g('#s_rs'), semente: g('#s_seed') });
  };
  $('#a_fonte').addEventListener('change', () => { ler(); $('.sim').hidden = pyOpc.fonte !== 'simulacao'; });
  $('#a_ir').addEventListener('click', async () => {
    ler(); pyOcupado = true; $('#a_ir').disabled = true;
    const msg = t => { pyMsg = t; const m = $('#a_msg'); if (m) m.textContent = t; };
    try {
      const p = await carregarPython(msg);
      msg('A calcular… (as correlações policóricas podem demorar até um minuto)');
      await new Promise(r => setTimeout(r, 60));
      const ped = { banco: BA, fonte: pyOpc.fonte, matriz: pyOpc.matriz, n_fatores: pyOpc.n_fatores ? +pyOpc.n_fatores : null, sim: pyOpc.sim,
        dados: pyOpc.fonte === 'dados' ? dados().filter(r => ['erpj', 'ecpcre'].includes(r.instrumento)).map(r => { const o = { ...r }; delete o._env; return o; }) : [] };
      p.globals.set('pedido', JSON.stringify(ped));
      const t0 = performance.now();
      pyRes = JSON.parse(await p.runPythonAsync('analise.correr_app(pedido)'));
      msg(pyRes.erro ? '' : `Concluído em ${fmtN((performance.now() - t0) / 1000, 1)} s.`);
    } catch (e) { pyRes = { erro: 'Erro: ' + e.message }; msg(''); }
    pyOcupado = false; if (location.hash === '#analise') render();
  });
  $('#a_csvj')?.addEventListener('click', () => descarregar(`simulacao_erpj_semente${pyOpc.sim.semente}.csv`, '\ufeff' + pyRes.csv_jovens));
  $('#a_csve')?.addEventListener('click', () => descarregar(`simulacao_ecpcre_semente${pyOpc.sim.semente}.csv`, '\ufeff' + pyRes.csv_equipas));
  $('#a_sps')?.addEventListener('click', () => descarregar('validacao_erpj.sps', pyRes.spss));
  $('#a_cps')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(pyRes.spss); aviso('Sintaxe copiada.'); } catch { aviso('Não foi possível copiar.'); } });
}

/* ---------- Encaminhamento ---------- */
const VISTAS = {
  '': [vInicio, () => { }], inicio: [vInicio, () => { }], q: [vQuestionario, ligarQuestionario], ficha: [vFicha, ligarFicha], guioes: [vGuioes, ligarGuioes],
  resultados: [vResultados, ligarResultados], analise: [vAnalise, ligarAnalise], banco: [vBanco, ligarBanco], dados: [vDados, ligarDados], gp: [vGP, ligarGP]
};
function render() {
  let h = location.hash.slice(1);
  if (INST[h]) { if (!run || run.inst !== h || run.feito) { iniciar(h); return; } h = 'q'; }
  if (h === 'gp' && (!gp || (fixo.inst !== 'guiao' && !gp.previa) || !guiaoAtual())) h = '';
  if (h !== 'q' && h !== 'gp') document.body.classList.remove('resp');
  document.body.classList.toggle('fixo', !!fixo.inst);
  const [v, ligar] = VISTAS[h] || VISTAS[''];
  $('#v').innerHTML = v();
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + h));
  document.querySelectorAll('[data-ini]').forEach(b => b.addEventListener('click', () => iniciar(b.dataset.ini)));
  $('#retomar')?.addEventListener('click', () => { location.hash = 'q'; });
  $('#gp_retomar')?.addEventListener('click', () => { location.hash = 'gp'; });
  $('#gp_comecar')?.addEventListener('click', () => iniciarGP());
  $('#sair_previa')?.addEventListener('click', sairPrevia);
  document.querySelectorAll('[data-previa]').forEach(b => b.addEventListener('click', () => previsualizar(b.dataset.previa)));
  $('#instalar')?.addEventListener('click', async () => { if (pedidoInstalar) { pedidoInstalar.prompt(); pedidoInstalar = null; render(); } });
  if (h === 'q' && !run) return;
  ligar(); atualizarEstado();
}
addEventListener('hashchange', () => {
  if (self.AUDIO?.ativo()) { lerGuiao(); guardarGuiao(true); AUDIO.parar(); }
  fichaAberta = null; guiaoAberto = null; render();
});
render();
(async () => {
  if (self.AUDIO && self.indexedDB) {
    try { for (const c of await AUDIO.recuperar()) anexarClip(c); audioPend = (await AUDIO.contagem()).porEnviar; } catch { }
  }
  sincronizar();
})();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  try { navigator.serviceWorker.register('sw.js').catch(() => { }); } catch { }
}
}
