/* Áudio dos guiões: gravação (MediaRecorder), armazenamento no aparelho (IndexedDB)
   e envio por partes para o Apps Script, que guarda cada ficheiro numa pasta privada do Google Drive.
   As partes da gravação são escritas no aparelho de 3 em 3 segundos: se a app fechar a meio,
   a gravação recupera-se na abertura seguinte. */
(() => {
  const uid = () => (self.crypto?.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const MAXK = Number.MAX_SAFE_INTEGER;

  /* ---------- IndexedDB ---------- */
  let dbp = null;
  function db() {
    return dbp ||= new Promise((ok, ko) => {
      const r = indexedDB.open('erp_audio', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('clips')) d.createObjectStore('clips', { keyPath: 'clip_id' }).createIndex('sessao', 'sessao');
        if (!d.objectStoreNames.contains('partes')) d.createObjectStore('partes', { keyPath: ['clip_id', 'n'] });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  }
  const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const loja = async (nome, modo = 'readonly') => (await db()).transaction(nome, modo).objectStore(nome);
  const put = async (nome, v) => req((await loja(nome, 'readwrite')).put(v));
  const get = async (nome, k) => req((await loja(nome)).get(k));
  const todos = async nome => req((await loja(nome)).getAll());
  const intervalo = id => IDBKeyRange.bound([id, 0], [id, MAXK]);
  const partesDe = async id => (await req((await loja('partes')).getAll(intervalo(id)))).sort((a, b) => a.n - b.n);
  const apagarPartes = async id => req((await loja('partes', 'readwrite')).delete(intervalo(id)));

  /* ---------- Formato ---------- */
  const TIPOS = ['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
  function tipo() {
    for (const t of TIPOS) try { if (MediaRecorder.isTypeSupported(t)) return t; } catch { }
    return '';
  }
  const ext = m => /mp4|aac|m4a/.test(m) ? 'm4a' : /ogg/.test(m) ? 'ogg' : 'webm';
  const suportado = () => !!(self.isSecureContext && navigator.mediaDevices?.getUserMedia && self.MediaRecorder && self.indexedDB);
  const limpo = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const nomeFicheiro = c => [limpo(c.guiao) || 'G', limpo(c.codigo) || String(c.sessao).slice(0, 8), c.q === 'sessao' ? 'sessao' : 'q' + c.q, String(c.clip_id).slice(0, 8)].join('_') + '.' + ext(c.mime);
  const META = ['clip_id', 'sessao', 'guiao', 'q', 'pergunta', 'projeto', 'codigo', 'modo', 'mime', 'ficheiro', 'dur_s', 'bytes', 'criado', 'recuperado'];
  const meta = c => Object.fromEntries(META.filter(k => c[k] !== undefined).map(k => [k, c[k]]));

  /* ---------- Gravação ---------- */
  let ativo = null;
  async function iniciar(dados, opc = {}) {
    if (ativo) throw new Error('Já há uma gravação em curso.');
    if (!suportado()) throw new Error('Este browser não permite gravar áudio.');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'O acesso ao microfone foi recusado. Autoriza o microfone nas definições do browser.' : 'Não foi possível usar o microfone.'); }
    const t = tipo(), o = { audioBitsPerSecond: 32000 };
    if (t) o.mimeType = t;
    let mr;
    try { mr = new MediaRecorder(stream, o); } catch { mr = new MediaRecorder(stream); }
    const clip = { ...dados, clip_id: uid(), mime: mr.mimeType || t || 'audio/webm', criado: new Date().toISOString(), estado: 'a_gravar', bytes: 0 };
    clip.ficheiro = nomeFicheiro(clip);
    await put('clips', clip);
    try { navigator.storage?.persist?.(); } catch { }
    const a = ativo = { mr, stream, clip, t0: Date.now(), n: 0, pend: Promise.resolve(), aoParar: opc.aoParar };
    mr.ondataavailable = e => {
      if (!e.data || !e.data.size) return;
      const n = a.n++, parte = e.data, quando = Date.now();
      a.pend = a.pend.then(async () => put('partes', { clip_id: clip.clip_id, n, buf: await parte.arrayBuffer(), t: quando })).catch(() => { });
    };
    a.fim = new Promise(ok => { mr.onstop = ok; });
    mr.start(3000);
    a.limite = setTimeout(() => parar(), (opc.max_s || 900) * 1000);
    return clip;
  }
  async function parar() {
    const a = ativo;
    if (!a) return null;
    clearTimeout(a.limite);
    if (a.mr.state !== 'inactive') a.mr.stop();
    await a.fim;
    await a.pend;
    a.stream.getTracks().forEach(t => t.stop());
    ativo = null;
    const clip = await fechar(a.clip.clip_id, Math.round((Date.now() - a.t0) / 1000));
    try { a.aoParar?.(clip); } catch { }
    return clip;
  }
  async function fechar(id, dur) {
    const c = await get('clips', id);
    if (!c) return null;
    const ps = await partesDe(id);
    const blob = new Blob(ps.map(p => p.buf), { type: c.mime });
    if (dur == null) { dur = ps.length ? Math.round((ps.at(-1).t - Date.parse(c.criado)) / 1000) : 0; c.recuperado = true; }
    if (!blob.size) { await apagar(id); return null; }
    Object.assign(c, { buf: await blob.arrayBuffer(), bytes: blob.size, dur_s: dur, estado: 'local' });
    await put('clips', c);
    await apagarPartes(id);
    return c;
  }
  /* Gravações interrompidas (app fechada a meio): junta as partes guardadas. */
  async function recuperar() {
    if (!self.indexedDB) return [];
    const r = [];
    for (const c of await todos('clips')) if (c.estado === 'a_gravar' && c.clip_id !== ativo?.clip.clip_id) { const f = await fechar(c.clip_id); if (f) r.push(meta(f)); }
    return r;
  }

  /* ---------- Consulta e limpeza ---------- */
  async function porSessao(sessao) {
    if (!self.indexedDB) return [];
    const l = await req((await loja('clips')).index('sessao').getAll(sessao));
    return l.sort((a, b) => a.criado.localeCompare(b.criado)).map(c => ({ ...meta(c), estado: c.estado, fileId: c.fileId, erro: c.erro, local: !!c.buf }));
  }
  async function blob(id) { const c = await get('clips', id); return c?.buf ? new Blob([c.buf], { type: c.mime }) : null; }
  async function apagar(id) { await req((await loja('clips', 'readwrite')).delete(id)); await apagarPartes(id); }
  async function apagarCopiasEnviadas() {
    let n = 0;
    for (const c of await todos('clips')) if (c.estado === 'enviado' && c.buf) { delete c.buf; await put('clips', c); n++; }
    return n;
  }
  async function contagem() {
    if (!self.indexedDB) return { total: 0, porEnviar: 0, enviados: 0, bytes: 0 };
    const l = await todos('clips');
    return { total: l.length, porEnviar: l.filter(c => c.estado === 'local' && c.modo !== 'previa').length, enviados: l.filter(c => c.estado === 'enviado').length, bytes: l.reduce((s, c) => s + (c.buf ? c.buf.byteLength : 0), 0) };
  }

  /* ---------- Envio ---------- */
  const PARTE = 2 * 1024 * 1024; // carateres de base64 por pedido (múltiplo de 4)
  function b64(buf) {
    const u = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  let enviando = false;
  async function enviar(cfg, opc = {}) {
    if (enviando) return { enviados: 0, falhas: 0, ocupado: true };
    if (!cfg.url || !navigator.onLine || !self.indexedDB) return { enviados: 0, falhas: 0 };
    enviando = true;
    let enviados = 0, falhas = 0, erro = '';
    try {
      const pend = (await todos('clips')).filter(c => c.estado === 'local' && c.buf && c.modo !== 'previa');
      for (const [k, c] of pend.entries()) {
        try {
          const s = b64(c.buf), n = Math.max(1, Math.ceil(s.length / PARTE));
          let r = null;
          for (let i = 0; i < n; i++) {
            opc.progresso?.({ clip: k + 1, clips: pend.length, parte: i + 1, partes: n });
            const corpo = { chave: cfg.chave, tipo: 'audio', clip: meta(c), parte: i, partes: n, dados: s.slice(i * PARTE, (i + 1) * PARTE) };
            r = await (await fetch(cfg.url, { method: 'POST', body: JSON.stringify(corpo) })).json();
            if (!r.ok) throw new Error(r.erro || 'recusado');
            if (r.completo) break;
          }
          if (!r?.completo) throw new Error('envio incompleto');
          if (r.bytes != null && +r.bytes !== c.bytes) throw new Error(`tamanho diferente no Drive (${r.bytes} em vez de ${c.bytes})`);
          Object.assign(c, { estado: 'enviado', fileId: r.fileId, enviado: new Date().toISOString() });
          delete c.erro;
          if (!opc.manter) delete c.buf;
          await put('clips', c);
          enviados++;
        } catch (e) {
          falhas++; erro = e.message || String(e);
          c.erro = erro; await put('clips', c).catch(() => { });
        }
      }
    } finally { enviando = false; }
    return { enviados, falhas, erro };
  }

  window.AUDIO = { suportado, tipo, iniciar, parar, ativo: () => ativo && { ...ativo.clip, t0: ativo.t0 }, recuperar, porSessao, blob, apagar, apagarCopiasEnviadas, contagem, enviar, b64 };
})();
