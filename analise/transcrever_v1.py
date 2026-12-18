"""Transcrição local das gravações dos guiões (v1).

Corre no computador do investigador, com o Whisper (faster-whisper): a voz dos participantes
não sai do computador. Junta as gravações descarregadas do Google Drive com a folha "audio"
(e, se existir, a folha "guiao", para as marcas da gravação da sessão completa) e produz,
por sessão, uma transcrição organizada por pergunta em .docx e .csv.

Uso:
    pip install -r requirements_transcricao.txt
    python transcrever_v1.py --audio PASTA_DO_DRIVE --folha-audio audio.csv [--folha-guiao guiao.csv] [--modelo medium] [--saida transcricoes]

As folhas "audio" e "guiao" exportam-se no Google Sheets em Ficheiro > Transferir > CSV (uma folha de cada vez).
A transcrição é automática: tem de ser revista com o áudio antes de ser usada na análise.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
EXT_AUDIO = {'.webm', '.m4a', '.mp4', '.ogg', '.oga', '.mp3', '.wav', '.aac', '.flac'}
PADRAO_NOME = re.compile(r'^(?P<guiao>G\d+)_(?P<codigo>[^_]+)_(?P<q>q\d+|sessao)_(?P<clip>[\w-]+)\.\w+$', re.I)


# ---------------- Leitura ----------------

def ler_csv(caminho: Path | None) -> list[dict]:
    """Lê um CSV exportado do Google Sheets (vírgula) ou da app (ponto e vírgula)."""
    if not caminho:
        return []
    texto = caminho.read_text(encoding='utf-8-sig')
    try:
        dialeto = csv.Sniffer().sniff(texto[:4096], delimiters=',;')
    except csv.Error:
        dialeto = csv.excel
    return list(csv.DictReader(texto.splitlines(), dialect=dialeto))


def carregar_perguntas() -> dict[str, list[str]]:
    """Texto das perguntas de cada guião, a partir do banco exportado da app."""
    banco = AQUI / 'banco_v5.json'
    if not banco.exists():
        return {}
    dados = json.loads(banco.read_text(encoding='utf-8'))
    return {g['id']: [q for b in g['blocos'] for q in b['q']] for g in dados.get('GUIOES', [])}


def num_q(v) -> int | str:
    s = str(v).strip().lower()
    if s in ('sessao', 'sessão'):
        return 'sessao'
    s = s.lstrip('q')
    try:
        return int(float(s))
    except ValueError:
        return s


def listar_gravacoes(pasta: Path, linhas_audio: list[dict]) -> list[dict]:
    """Associa cada ficheiro de áudio à sua linha da folha "audio" (ou, sem folha, ao nome do ficheiro)."""
    ficheiros = {f.name: f for f in pasta.rglob('*') if f.suffix.lower() in EXT_AUDIO}
    gravacoes, usados = [], set()
    for r in linhas_audio:
        nome = (r.get('ficheiro') or '').strip()
        f = ficheiros.get(nome)
        if f is None:
            # o Drive pode acrescentar " (1)" a nomes repetidos ao descarregar
            f = next((v for k, v in ficheiros.items() if k.startswith(Path(nome).stem)), None)
        if f is None:
            print(f'  aviso: falta o ficheiro {nome!r} (gravação {r.get("clip_id")})', file=sys.stderr)
            continue
        usados.add(f.name)
        gravacoes.append({**r, 'q': num_q(r.get('q', '')), 'caminho': f})
    for nome, f in sorted(ficheiros.items()):
        if nome in usados:
            continue
        m = PADRAO_NOME.match(nome)
        if not m:
            print(f'  aviso: {nome!r} não está na folha "audio" nem segue o padrão de nomes da app; fica de fora', file=sys.stderr)
            continue
        gravacoes.append({'clip_id': m['clip'], 'guiao': m['guiao'].upper(), 'codigo': m['codigo'], 'sessao': f'{m["guiao"]}_{m["codigo"]}',
                          'q': num_q(m['q']), 'ficheiro': nome, 'caminho': f})
    return gravacoes


def marcas_por_gravacao(linhas_guiao: list[dict]) -> dict[str, list[tuple[float, int]]]:
    """Marcas do início de cada pergunta, feitas durante a gravação da sessão completa."""
    m: dict[str, list[tuple[float, int]]] = {}
    for r in linhas_guiao:
        try:
            lista = json.loads(r.get('marcas') or '[]')
        except json.JSONDecodeError:
            continue
        for x in lista:
            m.setdefault(x['clip_id'], []).append((float(x['t_s']), int(x['q'])))
    return {k: sorted(v) for k, v in m.items()}


# ---------------- Transcrição ----------------

_modelo = None


def transcrever_ficheiro(caminho: Path, modelo: str, dispositivo: str, contexto: str) -> list[tuple[float, float, str]]:
    """Devolve os segmentos (início, fim, texto) do Whisper para um ficheiro."""
    global _modelo
    from faster_whisper import WhisperModel  # importado aqui para o resto do script correr sem o modelo
    if _modelo is None:
        print(f'A carregar o modelo Whisper "{modelo}" (da primeira vez descarrega-o da internet)…')
        _modelo = WhisperModel(modelo, device=dispositivo, compute_type='int8' if dispositivo == 'cpu' else 'float16')
    segmentos, _ = _modelo.transcribe(str(caminho), language='pt', vad_filter=True, beam_size=5, initial_prompt=contexto)
    return [(s.start, s.end, s.text.strip()) for s in segmentos]


def contexto_whisper(g: dict, perguntas: dict[str, list[str]]) -> str:
    base = 'Entrevista em português europeu sobre o Programa Escolhas, os projetos, as equipas e as propostas dos jovens.'
    q = g['q']
    if isinstance(q, int):
        txt = g.get('pergunta') or (perguntas.get(g.get('guiao'), [])[q - 1:q] or [''])[0]
        if txt:
            base += ' Pergunta: ' + txt
    return base


def atribuir_perguntas(segmentos, marcas):
    """Distribui os segmentos de uma gravação de sessão pelas perguntas, segundo as marcas."""
    out = []
    for ini, fim, txt in segmentos:
        q = 0  # 0 = antes da primeira marca
        for t, n in marcas:
            if ini + 0.5 >= t:
                q = n
        out.append((q, ini, fim, txt))
    return out


# ---------------- Saída ----------------

def mmss(s: float) -> str:
    s = int(round(s))
    return f'{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}' if s >= 3600 else f'{s // 60}:{s % 60:02d}'


def nome_seguro(s: str) -> str:
    return re.sub(r'[^\w-]+', '-', str(s)).strip('-') or 'sessao'


def escrever_docx(caminho: Path, titulo: str, aviso: str, secoes: list[tuple[str, list[str]]]) -> Path:
    try:
        from docx import Document
        from docx.shared import Pt
    except ImportError:
        caminho = caminho.with_suffix('.md')
        linhas = [f'# {titulo}', '', f'*{aviso}*', '']
        for cab, pars in secoes:
            linhas += [f'## {cab}', ''] + [p + '\n' for p in pars]
        caminho.write_text('\n'.join(linhas), encoding='utf-8')
        return caminho
    doc = Document()
    doc.styles['Normal'].font.name = 'Calibri'
    doc.styles['Normal'].font.size = Pt(11)
    doc.add_heading(titulo, level=1)
    doc.add_paragraph().add_run(aviso).italic = True
    for cab, pars in secoes:
        doc.add_heading(cab, level=2)
        for p in pars or ['(sem gravação nesta pergunta)']:
            doc.add_paragraph(p)
    doc.save(caminho)
    return caminho


def processar(args) -> list[Path]:
    perguntas = carregar_perguntas()
    linhas_audio = ler_csv(args.folha_audio)
    linhas_guiao = ler_csv(args.folha_guiao)
    marcas = marcas_por_gravacao(linhas_guiao)
    gravacoes = listar_gravacoes(args.audio, linhas_audio)
    if args.sessao:
        gravacoes = [g for g in gravacoes if args.sessao in (g.get('sessao'), g.get('codigo'))]
    if not gravacoes:
        print('Não encontrei gravações para transcrever.')
        return []
    args.saida.mkdir(parents=True, exist_ok=True)
    sessoes: dict[str, list[dict]] = {}
    for g in gravacoes:
        sessoes.setdefault(g.get('sessao') or f'{g.get("guiao")}_{g.get("codigo")}', []).append(g)

    criados, linhas_csv = [], []
    for sid, grs in sessoes.items():
        guiao, codigo = grs[0].get('guiao', ''), grs[0].get('codigo', '') or sid[:8]
        lista_q = perguntas.get(guiao, [])
        por_q: dict[int | str, list[str]] = {}
        for g in sorted(grs, key=lambda x: (str(x['q']), x.get('criado', ''))):
            print(f'{guiao} {codigo}: {g["ficheiro"]}')
            segs = transcrever_ficheiro(g['caminho'], args.modelo, args.dispositivo, contexto_whisper(g, perguntas))
            if g['q'] == 'sessao' and marcas.get(g.get('clip_id')):
                itens = atribuir_perguntas(segs, marcas[g['clip_id']])
            else:
                itens = [(g['q'], a, b, t) for a, b, t in segs]
            for q, a, b, t in itens:
                rotulo = f'[{mmss(a)}] ' if g['q'] == 'sessao' else ''
                por_q.setdefault(q, []).append(rotulo + t)
                linhas_csv.append({'sessao': sid, 'guiao': guiao, 'codigo': codigo, 'q': q,
                                   'pergunta': lista_q[q - 1] if isinstance(q, int) and 0 < q <= len(lista_q) else '',
                                   'ficheiro': g['ficheiro'], 'inicio_s': round(a, 1), 'fim_s': round(b, 1), 'texto': t, 'motor': f'whisper {args.modelo}'})
            gem = (g.get('transcricao_revista') or g.get('transcricao_literal') or '').strip()
            if gem:
                por_q.setdefault(g['q'], []).append(f'[Para comparação: transcrição do Gemini ({g.get("transcricao_modelo") or "modelo não indicado"})] {gem}')
        secoes = []
        if 0 in por_q:
            secoes.append(('Antes da primeira pergunta marcada', por_q.pop(0)))
        for n, txt in enumerate(lista_q, start=1):
            if n in por_q or not args.so_com_audio:
                secoes.append((f'{n}. {txt}', por_q.pop(n, [])))
        for q, pars in por_q.items():
            secoes.append(('Sessão completa, sem marcas' if q == 'sessao' else f'Pergunta {q}', pars))
        aviso = (f'Transcrição automática com o Whisper (modelo {args.modelo}), feita localmente. '
                 'Rever com o áudio antes de usar: nomes próprios, siglas e falas sobrepostas são as falhas mais frequentes.')
        base = args.saida / f'transcricao_{nome_seguro(guiao)}_{nome_seguro(codigo)}_v1'
        criados.append(escrever_docx(base.with_suffix('.docx'), f'Transcrição · {guiao} · {codigo}', aviso, secoes))
    caminho_csv = args.saida / 'transcricoes_v1.csv'
    with caminho_csv.open('w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=['sessao', 'guiao', 'codigo', 'q', 'pergunta', 'ficheiro', 'inicio_s', 'fim_s', 'texto', 'motor'], delimiter=';')
        w.writeheader()
        w.writerows(linhas_csv)
    criados.append(caminho_csv)
    return criados


def main(argv=None):
    ap = argparse.ArgumentParser(description='Transcrição local das gravações dos guiões (Whisper).')
    ap.add_argument('--audio', type=Path, required=True, help='pasta com as gravações descarregadas do Google Drive')
    ap.add_argument('--folha-audio', type=Path, help='CSV da folha "audio" do Google Sheets')
    ap.add_argument('--folha-guiao', type=Path, help='CSV da folha "guiao" (marcas da gravação da sessão completa)')
    ap.add_argument('--modelo', default='medium', help='modelo Whisper: small (rápido), medium (recomendado) ou large-v3 (mais exato e lento)')
    ap.add_argument('--dispositivo', default='cpu', choices=['cpu', 'cuda'])
    ap.add_argument('--sessao', help='transcrever só esta sessão (id ou código)')
    ap.add_argument('--so-com-audio', action='store_true', help='no .docx, mostrar só as perguntas com gravação')
    ap.add_argument('--saida', type=Path, default=Path('transcricoes'))
    args = ap.parse_args(argv)
    for c in processar(args):
        print('Criado:', c)


if __name__ == '__main__':
    main()
