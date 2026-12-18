"""
Análise exploratória dos instrumentos do Anexo E v5 (ERP-J, ECPCR-E, ECPCR-C).

O mesmo código corre no notebook (Python normal) e na app (Pyodide, no browser).
Usa só numpy, scipy e pandas.

AVISO: os resultados são exploratórios e servem para simular e para verificar o
circuito de análise. Os resultados finais da tese devem ser validados em SPSS,
JASP ou R (lavaan/psych). A função `sintaxe_spss` gera a sintaxe equivalente.

Opções de cálculo, para replicar noutro programa:
- "Não sei" (NS) é tratado como valor em falta.
- Alfa de Cronbach: casos completos (listwise), como no RELIABILITY do SPSS.
- Correlações policóricas: estimador em dois passos (limiares pelas marginais,
  rho por máxima verosimilhança), aos pares (pairwise).
- AFE: fatorização pelo eixo principal iterada (PAF), comunalidades iniciais
  pelo R² múltiplo, rotação promax (kappa = 4) com normalização de Kaiser,
  como no FACTOR do SPSS.
- Análise paralela de Horn: valores próprios (componentes principais) da matriz
  observada contra o percentil 95 de matrizes de dados aleatórios normais.
- Ómega de McDonald: modelo de um fator (PAF) por dimensão.
- AFC: máxima verosimilhança (ML) sobre a matriz de covariâncias de Pearson ou
  sobre a matriz policórica. O estimador recomendado para itens ordinais é o
  WLSMV (lavaan/JASP/Mplus); o ML aqui é uma aproximação.
- ICC(1): estimador ANOVA a um fator sobre a média de cada respondente na
  dimensão, com dimensão média ajustada dos grupos (k0).
"""
import json
import numpy as np
import pandas as pd
from scipy import optimize, stats

LIKERT = ('conc', 'freq', 'concA', 'freqE')

# ---------------------------------------------------------------------------
# Estrutura do banco de itens
# ---------------------------------------------------------------------------

def carregar_banco(fonte):
    """Aceita um dict (window.BANCO), uma string JSON ou um caminho de ficheiro."""
    if isinstance(fonte, dict):
        return fonte
    if isinstance(fonte, str) and fonte.lstrip().startswith('{'):
        return json.loads(fonte)
    with open(fonte, encoding='utf-8') as f:
        return json.load(f)


def itens_por_dimensao(banco, lista='ERPJ_NUCLEO', so_likert=True):
    out = {}
    for it in banco[lista]:
        if so_likert and it['fmt'] not in LIKERT:
            continue
        out.setdefault(it['dim'], []).append(it['id'])
    return out


def modelos_erpj(banco):
    """Modelos a comparar (secção E.2): 3 fatores contra 5 fatores.
    Espaço e voz (condição prévia) e alcance (extensão multinível) ficam fora."""
    d = itens_por_dimensao(banco)
    return {
        '3 fatores': {
            'Consideração': d['D1'],
            'Resposta fundamentada': d['D2F'] + d['D2D'],
            'Incorporação': d['D3M'] + d['D3S'],
        },
        '5 fatores': {
            'Consideração': d['D1'],
            'Resposta fundamentada': d['D2F'],
            'Devolução': d['D2D'],
            'Incorporação': d['D3M'],
            'Seguimento': d['D3S'],
        },
    }


def dimensoes_fiabilidade(banco):
    """Dimensões usadas na fiabilidade, por instrumento."""
    d = itens_por_dimensao(banco)
    e = itens_por_dimensao(banco, 'ECPCRE')
    c = {}
    for it in banco['ECPCRC']:
        c.setdefault(it['dim'], []).append(it['id'])
    nomes_c = {k: v['nome'] for k, v in banco['DIM_C'].items()}
    return {
        'ERP-J': {
            'Espaço e voz': d['CP'],
            'D1 Consideração': d['D1'],
            'D2 Resposta fundamentada': d['D2F'] + d['D2D'],
            '  D2 · fundamentação': d['D2F'],
            '  D2 · devolução': d['D2D'],
            'D3 Incorporação': d['D3M'] + d['D3S'],
            'Alcance': d['AL'],
            'CPC-J Segurança emocional': [i['id'] for i in banco['ERPJ_CPCJ'] if i['dim'] == 'SE'],
            'CPC-J Confiança nos técnicos': [i['id'] for i in banco['ERPJ_CPCJ'] if i['dim'] == 'CT'],
        },
        'ECPCR-E': {
            'A1 Estabilidade e contenção': e['A1'],
            'A2 Capacidade para promover a participação': e['A2'],
            'A3 Vínculo e confiança': e['A3'],
            'A4 Reflexividade': e['A4'],
            'B Práticas de resposta': e['BD1'] + e['BD2F'] + e['BD2D'] + e['BD3'] + e['BRA'],
            'C Circuito acima do projeto': e['C'],
        },
        'ECPCR-C': {nomes_c[k]: v for k, v in c.items()},
    }


# ---------------------------------------------------------------------------
# Preparação dos dados
# ---------------------------------------------------------------------------

def preparar(df, itens):
    """Converte para números; 'NS' e vazios passam a NaN."""
    X = df.reindex(columns=itens).replace({'NS': np.nan, '': np.nan})
    return X.apply(pd.to_numeric, errors='coerce')


# ---------------------------------------------------------------------------
# Simulação
# ---------------------------------------------------------------------------

def _corr_fatores(nomes, r, r_sub=None, pares_sub=()):
    k = len(nomes)
    P = np.full((k, k), r, dtype=float)
    np.fill_diagonal(P, 1.0)
    if r_sub is not None:
        for a, b in pares_sub:
            i, j = nomes.index(a), nomes.index(b)
            P[i, j] = P[j, i] = r_sub
    return P


def _discretizar(z, limiares):
    return 1 + np.searchsorted(np.asarray(limiares), z)


def simular_jovens(banco, n_jovens=300, n_projetos=20, icc=0.10, r_fatores=0.5,
                   estrutura='3 fatores', r_sub=0.7, carga=0.7, p_ns=0.03,
                   limiares=(-1.6, -0.8, 0.0, 0.8), semente=1, cpcj=True):
    """Gera respostas fictícias à ERP-J com estrutura fatorial e efeito de projeto conhecidos.

    estrutura='3 fatores': D2 e D3 são fatores únicos.
    estrutura='5 fatores': fundamentação/devolução e mudança/seguimento são fatores
    distintos, com correlação r_sub entre si.
    """
    rng = np.random.default_rng(int(semente))
    d = itens_por_dimensao(banco)
    if estrutura == '5 fatores':
        grupos = {'CP': d['CP'], 'D1': d['D1'], 'D2F': d['D2F'], 'D2D': d['D2D'],
                  'D3M': d['D3M'], 'D3S': d['D3S'], 'AL': d['AL']}
        pares = [('D2F', 'D2D'), ('D3M', 'D3S')]
    else:
        grupos = {'CP': d['CP'], 'D1': d['D1'], 'D2': d['D2F'] + d['D2D'],
                  'D3': d['D3M'] + d['D3S'], 'AL': d['AL']}
        pares = []
    if cpcj:
        grupos['SE'] = [i['id'] for i in banco['ERPJ_CPCJ'] if i['dim'] == 'SE']
        grupos['CT'] = [i['id'] for i in banco['ERPJ_CPCJ'] if i['dim'] == 'CT']
    nomes = list(grupos)
    P = _corr_fatores(nomes, r_fatores, r_sub if pares else None, pares)
    L = np.linalg.cholesky(P)
    proj = rng.integers(0, int(n_projetos), size=int(n_jovens))
    u = rng.standard_normal((int(n_projetos), len(nomes))) @ L.T
    e = rng.standard_normal((int(n_jovens), len(nomes))) @ L.T
    eta = np.sqrt(icc) * u[proj] + np.sqrt(1 - icc) * e
    dados = {'id': [f'sim{i + 1:04d}' for i in range(int(n_jovens))],
             'instrumento': 'erpj',
             'projeto': [f'P{p + 1:02d}' for p in proj]}
    for f, itens in grupos.items():
        j = nomes.index(f)
        for it in itens:
            z = carga * eta[:, j] + np.sqrt(1 - carga ** 2) * rng.standard_normal(int(n_jovens))
            v = _discretizar(z, limiares).astype(object)
            v[rng.random(int(n_jovens)) < p_ns] = 'NS'
            dados[it] = v
    # itens que não são de 1 a 5 (J4 e condições), para o ficheiro ficar completo
    for it in banco['ERPJ_NUCLEO'] + banco['ERPJ_COND']:
        if it['id'] not in dados:
            ops = [o[0] for o in banco['ESCALAS'][it['fmt']]['op']]
            dados[it['id']] = rng.choice(ops, size=int(n_jovens))
    return pd.DataFrame(dados)


def simular_equipas(banco, jovens, por_projeto=4, vies=0.5, carga=0.7, semente=2,
                    limiares=(-1.6, -0.8, 0.0, 0.8)):
    """Gera respostas fictícias à ECPCR-E. As equipas sobrestimam as práticas em
    `vies` desvios-padrão (para o índice de discrepância ter algo a mostrar)."""
    rng = np.random.default_rng(int(semente))
    projetos = sorted(jovens['projeto'].unique())
    linhas = []
    for p in projetos:
        base = rng.normal(vies, 0.5)
        for t in range(int(por_projeto)):
            r = {'id': f'{p}-e{t + 1}', 'instrumento': 'ecpcre', 'projeto': p}
            eta = base + rng.normal(0, np.sqrt(0.75))
            for it in banco['ECPCRE']:
                z = carga * eta + np.sqrt(1 - carga ** 2) * rng.standard_normal()
                r[it['id']] = int(_discretizar(z, limiares))
            linhas.append(r)
    return pd.DataFrame(linhas)


# ---------------------------------------------------------------------------
# Fiabilidade
# ---------------------------------------------------------------------------

def alfa_cronbach(X):
    X = X.dropna()
    k = X.shape[1]
    if k < 2 or len(X) < 3:
        return np.nan, len(X)
    v = X.var(ddof=1)
    tot = X.sum(axis=1).var(ddof=1)
    return float(k / (k - 1) * (1 - v.sum() / tot)), len(X)


def omega_mcdonald(R):
    """Ómega total a partir de um modelo de um fator (PAF) sobre a matriz R."""
    R = np.asarray(R, float)
    if R.shape[0] < 3:
        return np.nan
    lam = np.abs(paf(R, 1)['cargas'][:, 0])
    s = lam.sum() ** 2
    return float(s / (s + np.sum(1 - lam ** 2)))


# ---------------------------------------------------------------------------
# Correlações policóricas
# ---------------------------------------------------------------------------

_GL = {n: np.polynomial.legendre.leggauss(n) for n in (6, 12, 20)}


def _gl(n):
    x, w = _GL[n]
    m = x < 0
    return x[m], w[m]


def _bvnu(h, k, r):
    """P(X > h, Y > k) da normal bivariada padrão com correlação r (algoritmo de Genz)."""
    h = np.asarray(h, float)
    k = np.asarray(k, float)
    ar = abs(r)
    x, w = _gl(6 if ar < 0.3 else 12 if ar < 0.75 else 20)
    hk = h * k
    if ar < 0.925:
        hs = (h * h + k * k) / 2
        asr = np.arcsin(r)
        b = 0.0
        for xi, wi in zip(x, w):
            for s in (-1, 1):
                sn = np.sin(asr * (s * xi + 1) / 2)
                b = b + wi * np.exp((sn * hk - hs) / (1 - sn * sn))
        return b * asr / (4 * np.pi) + stats.norm.cdf(-h) * stats.norm.cdf(-k)
    if r < 0:
        k = -k
        hk = -hk
    b = np.zeros(np.broadcast(h, k).shape)
    if ar < 1:
        a2 = (1 - r) * (1 + r)
        a = np.sqrt(a2)
        bs = (h - k) ** 2
        c = (4 - hk) / 8
        d = (12 - hk) / 16
        b = a * np.exp(-(bs / a2 + hk) / 2) * (1 - c * (bs - a2) * (1 - d * bs / 5) / 3 + c * d * a2 * a2 / 5)
        bb = np.sqrt(bs)
        corr = np.exp(-hk / 2) * np.sqrt(2 * np.pi) * stats.norm.cdf(-bb / a) * bb * (1 - c * bs * (1 - d * bs / 5) / 3)
        b = b - np.where(hk > -160, corr, 0.0)
        a = a / 2
        for xi, wi in zip(x, w):
            for s in (-1, 1):
                xs = (a * (s * xi + 1)) ** 2
                rs = np.sqrt(1 - xs)
                asr = -(bs / xs + hk) / 2
                termo = a * wi * np.exp(asr) * (np.exp(-hk * xs / (2 * (1 + rs) ** 2)) / rs - (1 + c * xs * (1 + d * xs)))
                b = b + np.where(asr > -100, termo, 0.0)
        b = -b / (2 * np.pi)
    if r > 0:
        return b + stats.norm.cdf(-np.maximum(h, k))
    b = -b
    extra = np.where(h < 0, stats.norm.cdf(k) - stats.norm.cdf(h), stats.norm.cdf(-h) - stats.norm.cdf(-k))
    return b + np.where(k > h, extra, 0.0)


def bvn_cdf(h, k, r):
    """P(X < h, Y < k)."""
    return _bvnu(-np.asarray(h, float), -np.asarray(k, float), r)


def _limiares(x, cats):
    p = np.array([(x <= c).mean() for c in cats[:-1]])
    return np.concatenate([[-8.0], stats.norm.ppf(np.clip(p, 1e-6, 1 - 1e-6)), [8.0]])


def policorica_par(x, y):
    m = ~(np.isnan(x) | np.isnan(y))
    x, y = x[m], y[m]
    cx, cy = np.unique(x), np.unique(y)
    if len(cx) < 2 or len(cy) < 2:
        return np.nan
    tx, ty = _limiares(x, cx), _limiares(y, cy)
    tab = pd.crosstab(pd.Categorical(x, cx), pd.Categorical(y, cy), dropna=False).to_numpy()

    def nll(r):
        F = bvn_cdf(tx[:, None], ty[None, :], r)
        P = F[1:, 1:] - F[:-1, 1:] - F[1:, :-1] + F[:-1, :-1]
        return -np.sum(tab * np.log(np.clip(P, 1e-12, None)))

    r0 = np.corrcoef(x, y)[0, 1]
    res = optimize.minimize_scalar(nll, bounds=(-0.995, 0.995), method='bounded',
                                   options={'xatol': 1e-5})
    return float(res.x) if res.success else float(r0)


def matriz_policorica(X):
    X = X.to_numpy(float) if hasattr(X, 'to_numpy') else np.asarray(X, float)
    p = X.shape[1]
    R = np.eye(p)
    for i in range(p):
        for j in range(i + 1, p):
            R[i, j] = R[j, i] = policorica_par(X[:, i], X[:, j])
    return _pd_mais_proxima(R)


def _pd_mais_proxima(R, eps=1e-6):
    """Corrige uma matriz que não seja definida positiva (acontece com policóricas aos pares)."""
    w, V = np.linalg.eigh(R)
    if w.min() > eps:
        return R
    R2 = V @ np.diag(np.maximum(w, eps)) @ V.T
    d = np.sqrt(np.diag(R2))
    return R2 / np.outer(d, d)


def matriz_pearson(X):
    return X.corr().to_numpy()


# ---------------------------------------------------------------------------
# Análise fatorial exploratória
# ---------------------------------------------------------------------------

def paf(R, n, max_iter=200, tol=1e-5):
    """Fatorização pelo eixo principal iterada (como o PAF do SPSS)."""
    R = np.asarray(R, float)
    h2 = 1 - 1 / np.diag(np.linalg.inv(R))
    for _ in range(max_iter):
        Rr = R.copy()
        np.fill_diagonal(Rr, h2)
        w, V = np.linalg.eigh(Rr)
        idx = np.argsort(w)[::-1][:n]
        L = V[:, idx] * np.sqrt(np.maximum(w[idx], 0))
        novo = np.sum(L ** 2, axis=1)
        if np.max(np.abs(novo - h2)) < tol:
            h2 = novo
            break
        h2 = np.minimum(novo, 0.9999)
    L = L * np.sign(L.sum(axis=0))
    return {'cargas': L, 'comunalidades': np.sum(L ** 2, axis=1)}


def varimax(L, normalizar=True, max_iter=500, tol=1e-7):
    L = np.asarray(L, float)
    p, k = L.shape
    if k < 2:
        return L, np.eye(k)
    h = np.sqrt(np.sum(L ** 2, axis=1)) if normalizar else np.ones(p)
    A = L / h[:, None]
    T = np.eye(k)
    d_old = 0
    for _ in range(max_iter):
        B = A @ T
        U, s, Vt = np.linalg.svd(A.T @ (B ** 3 - B @ np.diag(np.sum(B ** 2, axis=0)) / p))
        T = U @ Vt
        d = s.sum()
        if d_old != 0 and d / d_old < 1 + tol:
            break
        d_old = d
    return (A @ T) * h[:, None], T


def promax(L, kappa=4):
    """Rotação promax (como no SPSS: varimax com normalização de Kaiser, potência kappa)."""
    L = np.asarray(L, float)
    k = L.shape[1]
    if k < 2:
        return L, np.eye(1)
    V, _ = varimax(L)
    Q = V * np.abs(V) ** (kappa - 1)
    U = np.linalg.lstsq(V, Q, rcond=None)[0]
    d = np.diag(np.linalg.inv(U.T @ U))
    U = U @ np.diag(np.sqrt(d))
    P = V @ U
    Phi = np.linalg.inv(U.T @ U)
    s = np.sign(P.sum(axis=0))
    P = P * s
    Phi = Phi * np.outer(s, s)
    return P, Phi


def analise_paralela(R, n_obs, n_iter=100, percentil=95, semente=7):
    R = np.asarray(R, float)
    p = R.shape[0]
    obs = np.sort(np.linalg.eigvalsh(R))[::-1]
    rng = np.random.default_rng(semente)
    sim = np.empty((n_iter, p))
    for i in range(n_iter):
        Z = rng.standard_normal((int(n_obs), p))
        sim[i] = np.sort(np.linalg.eigvalsh(np.corrcoef(Z, rowvar=False)))[::-1]
    lim = np.percentile(sim, percentil, axis=0)
    n_sug = int(np.argmax(obs <= lim)) if np.any(obs <= lim) else p
    return {'observados': obs, 'aleatorios_p95': lim, 'media_aleatorios': sim.mean(axis=0),
            'fatores_sugeridos': n_sug}


def afe(R, itens, n_fatores):
    res = paf(R, n_fatores)
    P, Phi = promax(res['cargas']) if n_fatores > 1 else (res['cargas'], np.eye(1))
    cols = [f'F{i + 1}' for i in range(n_fatores)]
    cargas = pd.DataFrame(P, index=itens, columns=cols)
    cargas['h2'] = res['comunalidades']
    return {'cargas': cargas, 'cor_fatores': pd.DataFrame(Phi, index=cols, columns=cols)}


# ---------------------------------------------------------------------------
# Análise fatorial confirmatória (ML)
# ---------------------------------------------------------------------------

def afc(S, n_obs, modelo, itens=None):
    """AFC por máxima verosimilhança.

    S: matriz de covariâncias ou correlações (DataFrame com nomes, ou array + itens).
    modelo: dict {fator: [itens]}. Fatores com um só item têm a variância residual
    fixada a zero (o item é tratado como medido sem erro) e são assinalados.
    """
    if isinstance(S, pd.DataFrame):
        itens = list(S.columns)
        S = S.to_numpy(float)
    S = np.asarray(S, float)
    usar = [i for f in modelo.values() for i in f if i in itens]
    idx = [itens.index(i) for i in usar]
    S = S[np.ix_(idx, idx)]
    p = len(usar)
    fatores = [f for f, v in modelo.items() if any(i in usar for i in v)]
    k = len(fatores)
    pos = [(usar.index(i), fatores.index(f)) for f, v in modelo.items() for i in v if i in usar]
    um_item = {f for f in fatores if sum(1 for i in modelo[f] if i in usar) == 1}
    theta_livre = [i for i, it in enumerate(usar)
                   if not any(it in modelo[f] for f in um_item)]
    n_l, n_c = len(pos), k * (k - 1) // 2

    def desempacotar(th):
        L = np.zeros((p, k))
        for (i, j), v in zip(pos, th[:n_l]):
            L[i, j] = v
        C = np.eye(k)
        C[np.tril_indices(k, -1)] = th[n_l:n_l + n_c]
        C = C / np.linalg.norm(C, axis=1, keepdims=True)
        Phi = C @ C.T
        T = np.zeros(p)
        T[theta_livre] = np.exp(th[n_l + n_c:])
        return L, Phi, T

    logdetS = np.linalg.slogdet(S)[1]

    def F(th):
        L, Phi, T = desempacotar(th)
        Sig = L @ Phi @ L.T + np.diag(T + 1e-8)
        sg, ld = np.linalg.slogdet(Sig)
        if sg <= 0:
            return 1e10
        return ld + np.trace(S @ np.linalg.inv(Sig)) - logdetS - p

    sd = np.sqrt(np.diag(S))
    th0 = np.concatenate([[0.7 * sd[i] for i, _ in pos], np.zeros(n_c),
                          np.log(0.5 * sd[theta_livre] ** 2)])
    res = optimize.minimize(F, th0, method='L-BFGS-B', options={'maxiter': 5000, 'maxfun': 200000})
    L, Phi, T = desempacotar(res.x)
    q = n_l + (k * (k - 1)) // 2 + len(theta_livre)
    gl = p * (p + 1) // 2 - q
    chi2 = (n_obs - 1) * res.fun
    chi2_0 = (n_obs - 1) * (np.sum(np.log(np.diag(S))) - logdetS)
    gl0 = p * (p - 1) // 2
    cfi = 1 - max(chi2 - gl, 0) / max(chi2_0 - gl0, chi2 - gl, 1e-12)
    tli = ((chi2_0 / gl0) - (chi2 / gl)) / ((chi2_0 / gl0) - 1) if gl > 0 else np.nan
    rmsea = np.sqrt(max(chi2 - gl, 0) / (gl * (n_obs - 1))) if gl > 0 else np.nan
    # cargas estandardizadas
    var_tot = np.diag(L @ Phi @ L.T) + T
    Ls = L / np.sqrt(var_tot)[:, None]
    cargas = pd.DataFrame(Ls, index=usar, columns=fatores)
    return {
        'ajustamento': {'qui2': chi2, 'gl': gl, 'p': float(stats.chi2.sf(chi2, gl)) if gl > 0 else np.nan,
                        'CFI': cfi, 'TLI': tli, 'RMSEA': rmsea,
                        'AIC': chi2 + 2 * q, 'BIC': chi2 + q * np.log(n_obs),
                        'convergiu': bool(res.success), 'parametros': q},
        'cargas': cargas,
        'cor_fatores': pd.DataFrame(Phi, index=fatores, columns=fatores),
        'fatores_um_item': sorted(um_item),
    }


# ---------------------------------------------------------------------------
# Estrutura multinível e índice de discrepância
# ---------------------------------------------------------------------------

def icc1(df, itens, grupo='projeto'):
    """ICC(1) por ANOVA sobre a média de cada respondente nos itens."""
    X = preparar(df, itens)
    m = X.mean(axis=1, skipna=True)
    g = df[grupo]
    ok = m.notna()
    m, g = m[ok], g[ok]
    grupos = [m[g == k].to_numpy() for k in pd.unique(g)]
    grupos = [x for x in grupos if len(x) > 0]
    J, N = len(grupos), len(m)
    if J < 2 or N - J < 1:
        return {'ICC1': np.nan, 'k0': np.nan, 'efeito_desenho': np.nan, 'grupos': J, 'n': N}
    nj = np.array([len(x) for x in grupos])
    media = m.mean()
    msb = np.sum(nj * (np.array([x.mean() for x in grupos]) - media) ** 2) / (J - 1)
    msw = np.sum([np.sum((x - x.mean()) ** 2) for x in grupos]) / (N - J)
    k0 = (N - np.sum(nj ** 2) / N) / (J - 1)
    icc = (msb - msw) / (msb + (k0 - 1) * msw)
    return {'ICC1': float(icc), 'k0': float(k0), 'efeito_desenho': float(1 + (k0 - 1) * icc),
            'grupos': J, 'n': N, 'F': float(msb / msw), 'p': float(stats.f.sf(msb / msw, J - 1, N - J))}


def discrepancia(jovens, equipas, banco):
    linhas = []
    projetos = sorted(set(jovens['projeto']) | set(equipas['projeto']))
    for p in projetos:
        J = jovens[jovens['projeto'] == p]
        E = equipas[equipas['projeto'] == p]
        lin = {'projeto': p, 'n equipa': len(E), 'n jovens': len(J)}
        for d in banco['DISCREPANCIA']:
            a = preparar(E, d['equipa']).mean(axis=1).mean() if len(E) else np.nan
            b = preparar(J, d['jovens']).mean(axis=1).mean() if len(J) else np.nan
            lin[d['nome'].strip()] = a - b
        linhas.append(lin)
    return pd.DataFrame(linhas)


# ---------------------------------------------------------------------------
# Relatório (usado pela app e pelo notebook)
# ---------------------------------------------------------------------------

def tabela_fiabilidade(df, dims, matriz='policorica'):
    linhas = []
    for nome, itens in dims.items():
        X = preparar(df, itens)
        X = X.loc[:, X.notna().sum() > 0]
        if X.shape[1] < 2:
            linhas.append({'dimensão': nome, 'itens': X.shape[1], 'n': len(X.dropna()), 'alfa': np.nan,
                           'ómega (Pearson)': np.nan, 'ómega (policórica)': np.nan})
            continue
        a, n = alfa_cronbach(X)
        Rp = X.corr().to_numpy()
        lin = {'dimensão': nome, 'itens': X.shape[1], 'n': n, 'alfa': a,
               'ómega (Pearson)': omega_mcdonald(Rp) if X.shape[1] >= 3 else np.nan}
        if matriz == 'policorica':
            lin['ómega (policórica)'] = omega_mcdonald(matriz_policorica(X)) if X.shape[1] >= 3 else np.nan
        linhas.append(lin)
    return pd.DataFrame(linhas)


def analisar_erpj(jovens, banco, matriz='policorica', n_fatores=None, passos=None):
    """Corre as análises da secção E.11 sobre a ERP-J. Devolve um dict de resultados."""
    aviso = passos or (lambda *_: None)
    out = {}
    mod = modelos_erpj(banco)
    itens = [i for f in mod['3 fatores'].values() for i in f]
    X = preparar(jovens, itens)
    X = X.loc[:, X.notna().sum() > 0]
    itens = list(X.columns)
    n = int(X.notna().all(axis=1).sum())
    out['n'] = {'respondentes': len(jovens), 'casos completos': n, 'itens': len(itens),
                'projetos': int(jovens['projeto'].nunique())}
    aviso('Matriz de correlações')
    R = matriz_policorica(X) if matriz == 'policorica' else X.corr().to_numpy()
    out['R'] = pd.DataFrame(R, index=itens, columns=itens)
    aviso('Análise paralela')
    pa = analise_paralela(R, max(n, 10))
    out['paralela'] = pa
    k = int(n_fatores or max(pa['fatores_sugeridos'], 1))
    aviso(f'AFE com {k} fatores')
    out['afe'] = afe(R, itens, k)
    out['afe_k'] = k
    aviso('AFC: 3 fatores contra 5 fatores')
    if matriz == 'policorica':
        S = out['R']
    else:
        S = X.dropna().cov()
    out['afc'] = {m: afc(S, max(n, 10), mod[m]) for m in mod}
    aviso('ICC por dimensão')
    out['icc'] = pd.DataFrame([{'dimensão': f, **icc1(jovens, v)} for f, v in mod['5 fatores'].items()] +
                              [{'dimensão': f + ' (3 fatores)', **icc1(jovens, v)} for f, v in mod['3 fatores'].items() if f != 'Consideração'])
    return out


def comparar_afc(res):
    return pd.DataFrame({m: r['ajustamento'] for m, r in res['afc'].items()}).T


# ---------------------------------------------------------------------------
# Sintaxe SPSS para validar os mesmos resultados
# ---------------------------------------------------------------------------

def sintaxe_spss(banco, n_fatores=3):
    mod = modelos_erpj(banco)
    dims = dimensoes_fiabilidade(banco)['ERP-J']
    itens = [i for f in mod['3 fatores'].values() for i in f]
    todos = sorted({i for v in dims.values() for i in v}, key=lambda x: (x[0], int(''.join(c for c in x if c.isdigit()) or 0)))
    L = ['* Validação em SPSS das análises da app (Anexo E v5).',
         '* 1. Abrir o CSV (Ficheiro > Importar dados > CSV; separador ";" nos dados simulados).',
         '* 2. Correr esta sintaxe. "NS" (não sei) passa a valor em falta do sistema.',
         '',
         'ALTER TYPE ' + ' '.join(todos) + ' (F1.0).',
         'AUTORECODE VARIABLES=projeto /INTO projeto_n.',
         '']
    for nome, its in dims.items():
        if len(its) >= 2:
            L += [f"RELIABILITY /VARIABLES={' '.join(its)} /SCALE('{nome.strip()}') ALL",
                  '  /MODEL=ALPHA /STATISTICS=DESCRIPTIVE /SUMMARY=TOTAL.',
                  f"* Ómega: disponível no SPSS 29 ou posterior (confirmar na tua versão).",
                  f"RELIABILITY /VARIABLES={' '.join(its)} /SCALE('{nome.strip()}') ALL /MODEL=OMEGA.", '']
    L += ['FACTOR /VARIABLES ' + ' '.join(itens),
          '  /MISSING LISTWISE /PRINT INITIAL EXTRACTION ROTATION CORRELATION',
          f'  /CRITERIA FACTORS({n_fatores}) ITERATE(200)',
          '  /EXTRACTION PAF /ROTATION PROMAX(4).',
          '',
          '* ICC(1) = (MSB - MSW) / (MSB + (k0 - 1) * MSW), com MSB e MSW da tabela ANOVA',
          '* e k0 indicado na app ou no notebook.']
    for f, its in mod['5 fatores'].items():
        v = 'm_' + ''.join(ch for ch in f.lower() if ch.isalnum())[:12]
        L += [f'COMPUTE {v} = MEAN({", ".join(its)}).',
              f'ONEWAY {v} BY projeto_n /STATISTICS DESCRIPTIVES.']
    L += ['EXECUTE.', '',
          '* A AFC (3 contra 5 fatores) faz-se no AMOS, no JASP ou no R (lavaan, estimador WLSMV).']
    return '\n'.join(L)


# ---------------------------------------------------------------------------
# Ponte para a app (Pyodide): recebe e devolve JSON
# ---------------------------------------------------------------------------

def _jsonavel(o):
    if isinstance(o, pd.DataFrame):
        o = o.reset_index() if not isinstance(o.index, pd.RangeIndex) else o
        return {'colunas': [str(c) for c in o.columns],
                'linhas': [[_jsonavel(v) for v in r] for r in o.itertuples(index=False)]}
    if isinstance(o, dict):
        return {str(k): _jsonavel(v) for k, v in o.items()}
    if isinstance(o, (list, tuple, np.ndarray)):
        return [_jsonavel(v) for v in list(o)]
    if isinstance(o, (np.floating, float)):
        return None if not np.isfinite(o) else float(o)
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.bool_,)):
        return bool(o)
    return o


def correr_app(pedido_json):
    """Ponto de entrada da app. pedido: {banco, fonte, dados?, sim?, matriz, n_fatores}."""
    ped = json.loads(pedido_json)
    banco = ped['banco']
    if ped['fonte'] == 'simulacao':
        s = ped['sim']
        jovens = simular_jovens(banco, **s)
        equipas = simular_equipas(banco, jovens, semente=int(s.get('semente', 1)) + 1)
    else:
        regs = pd.DataFrame(ped['dados'])
        jovens = regs[regs['instrumento'] == 'erpj'].reset_index(drop=True)
        equipas = regs[regs['instrumento'] == 'ecpcre'].reset_index(drop=True)
    if len(jovens) < 10:
        return json.dumps({'erro': f'São precisas pelo menos 10 respostas à ERP-J (há {len(jovens)}).'})
    res = analisar_erpj(jovens, banco, ped.get('matriz', 'policorica'), ped.get('n_fatores') or None)
    fia = tabela_fiabilidade(jovens, dimensoes_fiabilidade(banco)['ERP-J'], ped.get('matriz', 'policorica'))
    if len(equipas) >= 3:
        fia_e = tabela_fiabilidade(equipas, dimensoes_fiabilidade(banco)['ECPCR-E'], 'pearson')
    else:
        fia_e = None
    saida = {
        'n': res['n'],
        'fiabilidade': fia,
        'fiabilidade_equipas': fia_e,
        'paralela': {k: v for k, v in res['paralela'].items()},
        'afe_k': res['afe_k'],
        'afe': res['afe']['cargas'],
        'afe_cor': res['afe']['cor_fatores'],
        'afc': comparar_afc(res),
        'afc_cargas': {m: r['cargas'] for m, r in res['afc'].items()},
        'afc_um_item': {m: r['fatores_um_item'] for m, r in res['afc'].items()},
        'icc': res['icc'],
        'discrepancia': discrepancia(jovens, equipas, banco) if len(equipas) else None,
        'spss': sintaxe_spss(banco, res['afe_k']),
    }
    if ped['fonte'] == 'simulacao':
        saida['csv_jovens'] = jovens.to_csv(index=False, sep=';')
        saida['csv_equipas'] = equipas.to_csv(index=False, sep=';')
    return json.dumps(_jsonavel(saida))
