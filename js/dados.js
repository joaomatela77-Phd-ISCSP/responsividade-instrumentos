/* Banco de itens e guiões — transcrito do Anexo E v5 (18/12/2026).
   Para alterar itens depois do painel de peritos, edita só este ficheiro.
   Campos: id, dim (dimensão), txt (texto mostrado), fmt (escala), ori (origem),
   tipo (pre = pré-projeto, resp = RESPONSIVE, novo), base, nota, orig (formulação original). */
(function () {
  const I = (id, dim, txt, fmt, ori, tipo, base, nota = '', orig = '') =>
    ({ id, dim, txt, fmt, ori, tipo, base, nota, orig });

  const ESCALAS = {
    freq: { ns: true, op: [[1, 'Nunca'], [2, 'Raramente'], [3, 'Algumas vezes'], [4, 'Frequentemente'], [5, 'Sempre']] },
    conc: { ns: true, op: [[1, 'Discordo totalmente'], [2, ''], [3, ''], [4, ''], [5, 'Concordo totalmente']] },
    concA: { ns: false, op: [[1, 'Discordo totalmente'], [2, ''], [3, ''], [4, ''], [5, 'Concordo totalmente']] },
    freqE: { ns: true, op: [[1, 'Nunca'], [2, ''], [3, ''], [4, ''], [5, 'Sempre']] },
    simnao: { ns: false, op: [[1, 'Sim'], [0, 'Não']] },
    a4: { ns: false, op: [[0, 'Não, nunca'], [1, 'Sim, algumas vezes'], [2, 'Sim, frequentemente']] },
    a5: { ns: false, op: [[0, 'Não'], [1, 'Sim, com dúvidas'], [2, 'Sim']] },
    a10: { ns: false, op: [[0, 'Não'], [1, 'Sim, com dificuldade'], [2, 'Sim, sem dificuldade']] },
    cec: { ns: false, op: [[0, 'Inexistente'], [1, 'Existe informalmente'], [2, 'Existe formalmente, mas é pouco aplicado'], [3, 'Existe, é aplicado e monitorizado'], [4, 'Existe, é aplicado, monitorizado e revisto periodicamente']] }
  };

  const H = 'Hofstra e Edelenbos (2026)', L = 'Lundy (2007)', C = 'Comité dos Direitos da Criança (2009)',
    R = 'Rasell et al. (2024)', HM = 'Hooghe e Marks (2003)', W = 'Wandersman et al. (2000)';

  /* ---------- ERP-J ---------- */
  const DIM_ERPJ = {
    CP: { nome: 'Condição prévia. Espaço e voz', cor: '#c8553d' },
    D1: { nome: 'D1. Consideração', cor: '#2e7fa8' },
    D2F: { nome: 'D2. Resposta fundamentada · fundamentação', cor: '#2f9a6e' },
    D2D: { nome: 'D2. Resposta fundamentada · devolução', cor: '#2f9a6e' },
    D3M: { nome: 'D3. Incorporação · mudança', cor: '#d9952b' },
    D3S: { nome: 'D3. Incorporação · seguimento', cor: '#d9952b' },
    AL: { nome: 'Extensão multinível. Alcance para lá do projeto', cor: '#6b5ba7' },
    SE: { nome: 'CPC-J · Segurança emocional', cor: '#c8553d' },
    CT: { nome: 'CPC-J · Confiança nos técnicos', cor: '#6b5ba7' },
    AJ: { nome: 'Condições · Ajustamento conjunto', cor: '#c8553d' },
    SF: { nome: 'Condições · Segurança para falar', cor: '#6b5ba7' },
    AQ: { nome: 'Condições · Acesso a quem decide', cor: '#2e7fa8' },
    EP: { nome: 'Condições · Estruturas de participação', cor: '#8a6d3b' },
    EQ: { nome: 'Condições · Equidade', cor: '#2e8fa8' }
  };

  const ERPJ_NUCLEO = [
    I('J1', 'CP', 'No projeto tenho oportunidades para dar a minha opinião sobre as atividades.', 'conc', 'ECPC-J, item 17, adaptado', 'pre', L + ', espaço e voz; Rappaport (1987)', 'Par com J2'),
    I('J2', 'CP', 'É-te pedida opinião sobre as atividades e o plano do projeto?', 'freq', 'RESPONSIVE R1.1, adaptado', 'resp', L + ', espaço', 'Par com J1. Formato de frequência'),
    I('J3', 'CP', 'Sei a quem posso dirigir uma ideia ou uma proposta no projeto.', 'conc', 'ECPC-J, item 16, adaptado', 'pre', L + ', audiência; Lipsky (2010)', 'Par com J4'),
    I('J4', 'CP', 'Sabes como apresentar uma sugestão, uma preocupação ou uma queixa sobre o projeto?', 'simnao', 'RESPONSIVE R5.3 e R7.1, fundidos', 'resp', L + ', audiência', 'Par com J3. Sim / Não'),
    I('J5', 'CP', 'Na assembleia de jovens, ou noutro espaço do projeto, posso falar sem receio.', 'conc', 'Novo', 'novo', L + ', espaço seguro; McMillan e Chavis (1986)', 'Par com A4 (formulação inversa)'),
    I('J6', 'CP', 'O projeto tem espaços ou momentos em que os jovens podem dizer livremente o que pensam?', 'freq', 'RESPONSIVE R5.1, adaptado', 'resp', L + ', espaço'),
    I('J7', 'CP', 'Nas reuniões ou conversas com a equipa, tens tempo suficiente para dizer o que pensas?', 'freq', 'RESPONSIVE R2.3, adaptado', 'resp', L + ', voz'),

    I('J8', 'D1', 'Sinto que a minha opinião é levada a sério.', 'conc', 'ECPC-J, item 18', 'pre', L + ', influência; ' + H, 'Par com J10'),
    I('J9', 'D1', 'As propostas dos jovens são tidas em conta quando o projeto decide alguma coisa.', 'conc', 'ECPC-J, item 19, adaptado', 'pre', 'Shier (2001); Hart (1992)', 'Par com J10'),
    I('J10', 'D1', 'Quando o projeto toma decisões que te afetam, as tuas opiniões e preferências são tidas em conta?', 'freq', 'RESPONSIVE R1.3, adaptado', 'resp', L + '; ' + H + ', consideração', 'Par com J8 e J9.', 'Quando são tomadas decisões que o/a afetam, as suas escolhas e preferências são tidas em conta pelo serviço?'),
    I('J11', 'D1', 'Quando damos uma ideia, a equipa discute-a connosco.', 'conc', 'Novo', 'novo', H + ', consideração; Zeldin et al. (2014)', 'Espelho B1'),
    I('J12', 'D1', 'As tuas ideias e comentários são tidos em conta tal como os disseste, sem serem alterados pela equipa?', 'freq', 'RESPONSIVE R2.4, adaptado', 'resp', H + '; ' + L + ', voz', 'Espelho E2.', 'Os seus comentários e feedback são tidos em conta pelos técnicos sem serem reinterpretados ou alterados, durante ou após a entrevista/reuniões?'),

    I('J13', 'D2F', 'A resposta às nossas propostas chega num tempo razoável.', 'conc', 'Novo', 'novo', R, 'Par com J14'),
    I('J14', 'D2F', 'Quando fazes um pedido ou uma proposta, recebes uma resposta a tempo?', 'freq', 'RESPONSIVE R2.5, adaptado e simplificado', 'resp', R + '; ' + H, 'Par com J13. Espelho E3.', 'Quando faz um pedido, recebe uma resposta clara, fácil de compreender e atempada?'),
    I('J15', 'D2F', 'Quando uma proposta não é aceite, explicam-nos porquê.', 'conc', 'Novo', 'novo', H + ', resposta fundamentada; ' + C, 'Par com J16. Espelho B3'),
    I('J16', 'D2F', 'As decisões que te afetam são explicadas com as razões que as justificam?', 'freq', 'RESPONSIVE R6.2, adaptado e simplificado', 'resp', H + ', resposta fundamentada', 'Par com J15. Espelho E4.', 'As potenciais consequências das decisões que o/a afetam são explicadas de forma clara, juntamente com os motivos subjacentes?'),
    I('J17', 'D2F', 'Quando uma proposta dos jovens não pode ser aceite, a equipa procura uma alternativa?', 'freq', 'RESPONSIVE R4.4, adaptado', 'resp', R + '; Shier (2001)', 'Espelho E5.', 'Se recusar os cuidados, ou se o serviço não puder prestar apoio, é-lhe oferecida uma alternativa (como outro serviço ou apoio adaptado)?'),
    I('J18', 'D2F', 'Quando tu ou outros jovens fizeram uma queixa ou crítica ao projeto, receberam uma resposta fundamentada?', 'freq', 'RESPONSIVE R7.4, adaptado; filtro R7.3', 'resp', H + '; ' + C, 'Espelho E6.', 'Quando apresentou (ou outros que conheça apresentaram) uma reclamação ou queixa, recebeu uma resposta fundamentada?'),

    I('J19', 'D2D', 'Quando faço uma proposta, acabo por saber o que aconteceu com ela.', 'conc', 'Novo', 'novo', C + ', retorno; ' + L, 'Par com J20. Espelho B2'),
    I('J20', 'D2D', 'Ficas a saber se a tua participação teve impacto real nas decisões do projeto?', 'freq', 'RESPONSIVE R5.5, mantido com ajuste', 'resp', C + '; ' + L, 'Par com J19. Espelho E7.', 'Recebe feedback sobre se a sua participação tem um impacto real nas decisões tomadas no âmbito do serviço?'),
    I('J21', 'D2D', 'Quando uma decisão não depende só da equipa, dizem-vos quem decidiu e porquê?', 'conc', 'Novo', 'novo', HM + '; ' + H, 'Espelho E8. Lacuna a confirmar'),
    I('J22', 'D2D', 'És informado quando uma decisão sobre uma proposta dos jovens demora ou muda?', 'conc', 'Novo', 'novo', C + '; ' + R + ' [confirmar na fonte]', 'Espelho E10. Lacuna a confirmar'),

    I('J23', 'D3M', 'Já vi mudanças no projeto que nasceram de propostas dos jovens.', 'conc', 'Novo', 'novo', H + ', incorporação; ' + R, 'Par com J24. Espelho B4'),
    I('J24', 'D3M', 'Depois de partilhares ideias ou sugestões, vês melhorias no projeto?', 'freq', 'RESPONSIVE R8.3, mantido com ajuste', 'resp', H + ', incorporação', 'Par com J23. Espelho E12.', 'Após partilhar as suas reflexões ou sugestões, observa melhorias no apoio ou na forma como o serviço funciona?'),
    I('J25', 'D3M', 'Quando pedes para mudar alguma coisa no projeto, como horários, atividades ou regras, a equipa mostra-se disponível para o fazer?', 'freq', 'RESPONSIVE R5.2, adaptado', 'resp', R + '; ' + H, 'Espelho E11.', 'Se solicitar a alteração de algo no seu apoio ou intervenção (como o horário, frequência ou métodos), considera que o serviço estaria aberto a efetuar essa alteração?'),
    I('J26', 'D3M', 'O que mudou por causa das nossas propostas resolveu o que pedíamos.', 'conc', 'Novo', 'novo', H + '; RESPONSIVE (s.d.-a) [confirmar na fonte]'),
    I('J27', 'D3M', 'As nossas propostas mudam coisas importantes, e não só pormenores.', 'conc', 'Novo', 'novo', 'Shier (2001); Taft e Gordon (2013); Flodgren et al. (2025)'),
    I('J28', 'D3S', 'Quando se decide avançar com uma proposta dos jovens, a equipa cumpre o que foi combinado?', 'conc', 'Novo', 'novo', H + '; ' + W, 'Espelho E9. Lacuna a confirmar'),

    I('J29', 'AL', 'O que os jovens dizem no projeto chega a quem decide no Programa Escolhas.', 'conc', 'Novo', 'novo', HM + '; Weiss (1979)'),
    I('J30', 'AL', 'Já soubemos de uma decisão do Programa Escolhas que teve em conta o que os jovens disseram.', 'conc', 'Novo', 'novo', C + '; Weiss (1979)'),
    I('J31', 'AL', 'Quando um pedido não pode ser resolvido no projeto, a equipa leva-o a outros níveis do Programa.', 'conc', 'Novo', 'novo', HM + '; Lipsky (2010), mediação', 'Espelho B5')
  ];

  const ERPJ_CPCJ = [
    I('M1', 'SE', 'Sinto-me seguro/a neste projeto.', 'conc', 'ECPC-J, item 1', 'pre', 'McMillan e Chavis (1986); Winnicott (1965)'),
    I('M2', 'SE', 'Neste projeto posso ser quem sou.', 'conc', 'ECPC-J, item 2', 'pre', 'McMillan e Chavis (1986); Winnicott (1965)'),
    I('M3', 'SE', 'Neste projeto sinto que sou tratado/a com respeito.', 'conc', 'ECPC-J, item 3', 'pre', 'McMillan e Chavis (1986)'),
    I('M4', 'SE', 'Quando estou neste projeto, sinto-me tranquilo/a.', 'conc', 'ECPC-J, item 4', 'pre', 'McMillan e Chavis (1986); Winnicott (1965)'),
    I('M5', 'CT', 'Há pelo menos um adulto/técnico neste projeto em quem confio.', 'conc', 'ECPC-J, item 9', 'pre', 'Pianta (1999); Zeldin et al. (2014)'),
    I('M6', 'CT', 'Quando tenho um problema, sei que posso falar com alguém da equipa.', 'conc', 'ECPC-J, item 10', 'pre', 'Pianta (1999)', 'Espelho da ECPCR-E, item 7'),
    I('M7', 'CT', 'Os técnicos escutam-me com atenção.', 'conc', 'ECPC-J, item 11', 'pre', 'Pianta (1999); ' + L + ', audiência'),
    I('M8', 'CT', 'Os técnicos procuram compreender o que se passa comigo.', 'conc', 'ECPC-J, item 12', 'pre', 'Pianta (1999)')
  ];

  const ERPJ_COND = [
    I('A2', 'AJ', 'As atividades em que participas podem ser ajustadas em conjunto com a equipa?', 'freq', 'RESPONSIVE R1.2', 'resp', 'Shier (2001)'),
    I('A4', 'SF', 'Já hesitaste em fazer um comentário ou uma crítica por receio de consequências negativas para ti?', 'a4', 'RESPONSIVE R3.3, recodificado', 'resp', L + ', espaço seguro; Winnicott (1965)', 'Par com J5'),
    I('A5', 'SF', 'Sentes-te protegido de consequências negativas depois de fazeres uma crítica ou queixa?', 'a5', 'RESPONSIVE R7.5', 'resp', L + '; ' + C),
    I('A10', 'AQ', 'É fácil falar com a coordenação do projeto ou com quem decide?', 'a10', 'RESPONSIVE R8.2', 'resp', L + ', audiência; Lipsky (2010)'),
    I('A8', 'EP', 'Já participaste numa assembleia de jovens ou noutro espaço de decisão do projeto?', 'simnao', 'RESPONSIVE R5.4', 'resp', 'Hart (1992); Shier (2001)'),
    I('A9', 'EP', 'Tens oportunidade de participar na definição das regras do projeto?', 'freq', 'RESPONSIVE R6.3', 'resp', 'Shier (2001); Rappaport (1987)'),
    I('A12', 'EP', 'Tens oportunidade de ler, corrigir ou aprovar as atas das assembleias de jovens em que participas?', 'freq', 'RESPONSIVE R6.5', 'resp', H),
    I('A11', 'EQ', 'No projeto, és tratado de forma justa e sem preconceitos, seja qual for o teu género, a tua origem, cultura ou língua?', 'freq', 'RESPONSIVE R4.3', 'resp', C + '; Heckmann (2005)')
  ];

  /* ---------- ECPCR-E ---------- */
  const DIM_E = {
    A1: { nome: 'A1. Estabilidade e contenção da equipa', cor: '#c8553d' },
    A2: { nome: 'A2. Capacidade para promover a participação', cor: '#6b5ba7' },
    A3: { nome: 'A3. Vínculo e confiança', cor: '#2e7fa8' },
    A4: { nome: 'A4. Reflexividade e uso da informação', cor: '#8a6d3b' },
    BD1: { nome: 'B. Práticas de resposta · D1 consideração', cor: '#2e7fa8' },
    BD2F: { nome: 'B. Práticas de resposta · D2 resposta fundamentada', cor: '#2f9a6e' },
    BD2D: { nome: 'B. Práticas de resposta · D2 devolução', cor: '#2f9a6e' },
    BD3: { nome: 'B. Práticas de resposta · D3 incorporação e seguimento', cor: '#d9952b' },
    BRA: { nome: 'B. Práticas de resposta · registo e alcance', cor: '#2e7fa8' },
    C: { nome: 'C. Circuito acima do projeto', cor: '#2f9a6e' }
  };
  const ECPCRE = [
    I('EA1', 'A1', 'Os elementos da equipa sentem que podem pedir apoio uns aos outros quando enfrentam situações complexas.', 'concA', 'ECPC-T, item 11', 'pre', 'Bion (1962); Obholzer e Roberts (1994)'),
    I('EA2', 'A1', 'A coordenação do projeto contribui para a estabilidade e clareza da intervenção.', 'concA', 'ECPC-T, item 12', 'pre', 'Obholzer e Roberts (1994)'),
    I('EA3', 'A1', 'A equipa tem tido estabilidade suficiente para manter a relação com os jovens.', 'concA', 'Novo', 'novo', R + ', contexto organizacional; Pianta (1999)'),
    I('EA4', 'A2', 'O projeto cria oportunidades para que os jovens expressem opiniões, necessidades e propostas.', 'concA', 'ECPC-T, item 18', 'pre', 'Rappaport (1987); ' + L),
    I('EA5', 'A2', 'A participação dos jovens no projeto vai além da mera presença em atividades.', 'concA', 'ECPC-T, item 20', 'pre', 'Rappaport (1987); Hart (1992)'),
    I('EA6', 'A2', 'A equipa dispõe de formação e de ferramentas para dinamizar processos participativos com jovens.', 'concA', 'Novo', 'novo', 'Shier (2001), oportunidades e recursos; ' + R),
    I('EA7', 'A3', 'Os jovens sabem que podem procurar a equipa quando enfrentam dificuldades.', 'concA', 'ECPC-T, item 2', 'pre', 'Winnicott (1965); Pianta (1999)'),
    I('EA8', 'A3', 'A equipa procura criar um ambiente onde os jovens se sintam respeitados e valorizados.', 'concA', 'ECPC-T, item 4', 'pre', 'Winnicott (1965); Zeldin et al. (2014)'),
    I('EA9', 'A4', 'A equipa utiliza informação recolhida no projeto para melhorar a intervenção.', 'concA', 'ECPC-T, item 29', 'pre', 'Argyris e Schön (1978)'),
    I('EA10', 'A4', 'A equipa está disponível para aprender com os jovens, famílias e parceiros.', 'concA', 'ECPC-T, item 31', 'pre', 'Argyris e Schön (1978); Zeldin et al. (2014)'),

    I('B1', 'BD1', 'Discutimos com os jovens as ideias que apresentam.', 'freqE', 'Novo (v2); espelho de J11', 'novo', H + ', consideração', 'Par com E1'),
    I('E1', 'BD1', 'Quando o projeto toma decisões que afetam os jovens, as opiniões e preferências dos jovens são tidas em conta?', 'freqE', 'RESPONSIVE S1.3, adaptado; espelho de J10', 'resp', L + '; ' + H, 'Par com B1. No original, escala de 0 a 10'),
    I('E2', 'BD1', 'A equipa assegura que as ideias e os comentários dos jovens são considerados tal como foram expressos?', 'freqE', 'RESPONSIVE S2.4, adaptado; espelho de J12', 'resp', H),
    I('E3', 'BD2F', 'A equipa responde a tempo aos pedidos e às propostas dos jovens?', 'freqE', 'RESPONSIVE S2.5, adaptado; espelho de J14', 'resp', R),
    I('B3', 'BD2F', 'Quando uma proposta não é aceite, explicamos aos jovens porquê.', 'freqE', 'Novo (v2); espelho de J15', 'novo', H + ', resposta fundamentada', 'Par com E4'),
    I('E4', 'BD2F', 'As decisões que afetam os jovens são-lhes explicadas com as razões que as justificam?', 'freqE', 'RESPONSIVE S6.2, adaptado; espelho de J16', 'resp', H + ', resposta fundamentada', 'Par com B3'),
    I('E5', 'BD2F', 'Quando uma proposta dos jovens não pode ser aceite, a equipa procura uma alternativa?', 'freqE', 'RESPONSIVE S4.4, adaptado; espelho de J17', 'resp', R + '; Shier (2001)'),
    I('E6', 'BD2F', 'A equipa dá resposta fundamentada às queixas e críticas dos jovens?', 'freqE', 'RESPONSIVE S7.4, adaptado; espelho de J18', 'resp', H),
    I('B2', 'BD2D', 'Os jovens ficam a saber o que aconteceu às propostas que fizeram.', 'freqE', 'Novo (v2); espelho de J19', 'novo', C + '; ' + L, 'Par com E7'),
    I('E7', 'BD2D', 'Os jovens são informados quando os seus contributos levam a alterações no projeto?', 'freqE', 'RESPONSIVE S5.5, adaptado; espelho parcial de J20', 'resp', C, 'Par com B2'),
    I('E8', 'BD2D', 'Quando uma decisão não depende só da equipa, os jovens são informados de quem decidiu e porquê?', 'freqE', 'Novo; espelho de J21', 'novo', HM),
    I('E10', 'BD2D', 'Os jovens são informados quando uma decisão sobre as suas propostas demora ou muda?', 'freqE', 'Novo; espelho de J22', 'novo', C),
    I('B4', 'BD3', 'Houve mudanças no projeto que nasceram de propostas dos jovens.', 'freqE', 'Novo (v2); espelho de J23', 'novo', H + ', incorporação; ' + R, 'Par com E12'),
    I('E12', 'BD3', 'O projeto faz alterações com base em sugestões ou contributos dos jovens?', 'freqE', 'RESPONSIVE S5.3, adaptado; espelho de J24', 'resp', H + ', incorporação', 'Par com B4'),
    I('E11', 'BD3', 'Quando os jovens pedem para mudar alguma coisa no projeto, a equipa consegue responder favoravelmente?', 'freqE', 'RESPONSIVE S5.2, adaptado; espelho de J25', 'resp', R),
    I('E9', 'BD3', 'Quando se decide avançar com uma proposta dos jovens, a equipa cumpre o que foi combinado?', 'freqE', 'Novo; espelho de J28', 'novo', W),
    I('B6', 'BRA', 'Registamos as propostas dos jovens e o seguimento que tiveram.', 'freqE', 'Novo (v2), rasto do contributo', 'novo', W + '; ' + H, 'Par com E13'),
    I('E13', 'BRA', 'A equipa mantém um registo das propostas dos jovens e acompanha o que acontece a cada uma?', 'freqE', 'RESPONSIVE S5.4, adaptado; sem espelho', 'resp', W + '; ' + H, 'Par com B6'),
    I('B5', 'BRA', 'Quando um pedido ultrapassa o que o projeto pode decidir, encaminhamo-lo para a equipa técnica do Programa.', 'freqE', 'Novo (v2); espelho de J31', 'novo', 'Lipsky (2010), mediação; ' + HM, 'Na v3, E14'),
    I('C1', 'C', 'Quando encaminhamos propostas dos jovens para o Programa, recebemos resposta.', 'freqE', 'Novo', 'novo', HM + '; ' + H),
    I('C2', 'C', 'Os relatórios de autoavaliação, com a avaliação feita pelos jovens nas assembleias, têm seguimento por parte da equipa técnica do Programa.', 'freqE', 'Novo', 'novo', 'Weiss (1979); ' + W),
    I('C3', 'C', 'Conhecemos decisões do Programa que tiveram em conta contributos dos jovens.', 'freqE', 'Novo', 'novo', 'Weiss (1979); ' + C)
  ];

  /* ---------- ECPCR-C ---------- */
  const DIM_C = {
    PJ: { nome: 'Participação jovem', cor: '#c8553d' },
    DI: { nome: 'Distribuição da influência no consórcio', cor: '#6b5ba7' },
    RM: { nome: 'Registo, monitorização e aprendizagem', cor: '#2e7fa8' }
  };
  const ECPCRC = [
    I('C01', 'PJ', 'O projeto tem assembleia de jovens ou estrutura equivalente de participação.', 'cec', 'CEC-P, item 9', 'pre', 'Hart (1992); Rappaport (1987)'),
    I('C02', 'PJ', 'Os jovens são consultados na definição de atividades.', 'cec', 'CEC-P, item 10', 'pre', 'Hart (1992); Shier (2001)'),
    I('C03', 'PJ', 'Existem mecanismos para recolher sugestões, críticas ou propostas dos jovens.', 'cec', 'CEC-P, item 11', 'pre', 'Rappaport (1987); ' + L),
    I('C04', 'PJ', 'A participação jovem influencia decisões concretas do projeto.', 'cec', 'CEC-P, item 12', 'pre', 'Rappaport (1987); Shier (2001)'),
    I('C05', 'DI', 'As decisões sobre o projeto são discutidas com todas as entidades do consórcio.', 'cec', 'Novo', 'novo', 'Goodman et al. (1998); Chaskin (2001)'),
    I('C06', 'DI', 'Os parceiros, além da entidade promotora, participam nas decisões relevantes.', 'cec', 'Novo', 'novo', 'Laverack (2001); Goodman et al. (1998)'),
    I('C07', 'DI', 'Os contributos dos jovens são apresentados e discutidos nas reuniões de consórcio.', 'cec', 'Novo', 'novo', 'Collins et al. (2016); ' + H),
    I('C08', 'DI', 'O consórcio dá resposta formal às propostas dos jovens que lhe chegam.', 'cec', 'Novo', 'novo', H + '; ' + C),
    I('C09', 'RM', 'Existe registo das propostas dos jovens, das decisões tomadas e da resposta dada.', 'cec', 'Novo (rasto do contributo)', 'novo', W + '; ' + H),
    I('C10', 'RM', 'Os dados recolhidos são utilizados para melhorar a intervenção.', 'cec', 'CEC-P, item 38', 'pre', 'Rossi et al. (2019)'),
    I('C11', 'RM', 'O projeto revê objetivos e práticas à luz dos resultados obtidos.', 'cec', 'CEC-P, item 39', 'pre', 'Rossi et al. (2019); Argyris e Schön (1978)'),
    I('C12', 'RM', 'O consórcio discute as recomendações de avaliação e define planos de melhoria.', 'cec', 'CEC-P, item 40, adaptado', 'pre', 'Rossi et al. (2019); Weiss (1979)')
  ];

  /* ---------- Índice de discrepância (secção E.8) ---------- */
  const DISCREPANCIA = [
    { id: 'D1', nome: 'D1. Consideração', equipa: ['B1', 'E1', 'E2'], jovens: ['J11', 'J10', 'J12'] },
    { id: 'D2', nome: 'D2. Resposta fundamentada (com devolução)', equipa: ['E3', 'E4', 'E5', 'E6', 'B3', 'B2', 'E7', 'E8', 'E10'], jovens: ['J14', 'J15', 'J16', 'J17', 'J18', 'J19', 'J20', 'J21', 'J22'] },
    { id: 'D2F', nome: '  · fundamentação', sub: true, equipa: ['E3', 'B3', 'E4', 'E5', 'E6'], jovens: ['J14', 'J15', 'J16', 'J17', 'J18'] },
    { id: 'D2D', nome: '  · devolução', sub: true, equipa: ['B2', 'E7', 'E8', 'E10'], jovens: ['J19', 'J20', 'J21', 'J22'] },
    { id: 'D3', nome: 'D3. Incorporação (com seguimento)', equipa: ['B4', 'E11', 'E12', 'E9'], jovens: ['J23', 'J25', 'J24', 'J28'] },
    { id: 'D3M', nome: '  · mudança', sub: true, equipa: ['B4', 'E11', 'E12'], jovens: ['J23', 'J25', 'J24'] },
    { id: 'D3S', nome: '  · seguimento', sub: true, equipa: ['E9'], jovens: ['J28'] },
    { id: 'AL', nome: 'Alcance', equipa: ['B5'], jovens: ['J31'] }
  ];

  /* ---------- Ficha de acompanhamento (secção E.9) ---------- */
  const FICHA = [
    { s: 'A', nome: 'Identificação', sub: 'Rasto', base: W, campos: [
      { id: 'n_registo', l: 'N.º do registo', t: 'text' }, { id: 'projeto', l: 'Projeto', t: 'projeto' },
      { id: 'data_contributo', l: 'Data do contributo', t: 'date' }, { id: 'registado_por', l: 'Registado por (função)', t: 'text' }] },
    { s: 'B', nome: 'Contributo', sub: 'Espaço e voz', base: L, campos: [
      { id: 'proposta', l: 'O que foi proposto, em palavras próximas das dos jovens', t: 'area' },
      { id: 'origem', l: 'Origem', t: 'sel', op: ['assembleia', 'atividade', 'conversa informal', 'caixa de sugestões ou inquérito', 'outra'] },
      { id: 'proposto_por', l: 'Proposto por', t: 'sel', op: ['grupo', 'individual'] },
      { id: 'n_jovens', l: 'N.º aproximado de jovens', t: 'num' }] },
    { s: 'C', nome: 'Momento e modalidade', sub: 'Nível de participação', base: 'Shier (2001); Hart (1992)', campos: [
      { id: 'momento', l: 'Momento em que entrou', t: 'sel', op: ['opções abertas', 'em discussão', 'decisão já tomada'] },
      { id: 'modalidade', l: 'Modalidade', t: 'sel', op: ['informação', 'consulta', 'definição do problema', 'construção de alternativas', 'decisão partilhada'] }] },
    { s: 'D', nome: 'Percurso e autoridade', sub: 'Alcance', base: HM + '; Lipsky (2010)', campos: [
      { id: 'autoridade', l: 'Quem tem autoridade para decidir', t: 'sel', op: ['equipa', 'consórcio', 'nível central do Programa', 'entidade externa'] },
      { id: 'encaminhado_para', l: 'Encaminhado para', t: 'text' }, { id: 'data_encaminhamento', l: 'Data do encaminhamento', t: 'date' },
      { id: 'data_resposta_recebida', l: 'Resposta recebida em', t: 'date' }] },
    { s: 'E', nome: 'Consideração e decisão', sub: 'Consideração e resposta fundamentada', base: H, campos: [
      { id: 'opcoes_discutidas', l: 'Opções discutidas', t: 'area' },
      { id: 'decisao', l: 'Decisão', t: 'sel', op: ['acolhido', 'modificado', 'recusado', 'interrompido', 'ainda sem decisão'] },
      { id: 'fundamentacao', l: 'Fundamentação', t: 'area' }, { id: 'data_decisao', l: 'Data da decisão', t: 'date' }] },
    { s: 'F', nome: 'Tipo de mudança', sub: 'Incorporação', base: H + '; Shier (2001)', campos: [
      { id: 'tipo_mudanca', l: 'Tipo de mudança', t: 'sel', op: ['nenhuma', 'ajuste de atividades ou meios', 'revisão de objetivos ou critérios'] }] },
    { s: 'G', nome: 'Devolução e seguimento', sub: 'Devolução e seguimento', base: C + '; RESPONSIVE (s.d.-a), S5.5', campos: [
      { id: 'jovens_informados', l: 'Jovens informados', t: 'sel', op: ['sim', 'não'] }, { id: 'data_devolucao', l: 'Data da devolução', t: 'date' },
      { id: 'como_quem', l: 'Como e por quem', t: 'text' }, { id: 'compromissos', l: 'Compromissos assumidos', t: 'area' },
      { id: 'verificacao', l: 'Verificação da execução na revisão seguinte', t: 'area' }] },
    { s: 'H', nome: 'Observações', sub: 'Reflexividade', base: 'Argyris e Schön (1978)', campos: [
      { id: 'notas', l: 'Notas da equipa', t: 'area' }] }
  ];

  /* ---------- Guiões (secção E.10) ---------- */
  const G = (id, nome, info, blocos, fecho = '') => ({ id, nome, info, blocos, fecho });
  const B = (nome, oe, q) => ({ nome, oe, q });
  const GUIOES = [
    G('G1', 'Entrevista a decisores superiores (tutela e Conselho Diretivo do IPDJ)', 'Duração: 45 a 60 minutos. Alternativa: resposta escrita ao guião, se não houver disponibilidade para entrevista. O guião é enviado com antecedência.', [
      B('Papel na decisão', 'OE1, OE2', ['Que decisões sobre o Programa Escolhas passam por si, e com que periodicidade?', 'Que informação costuma receber antes de decidir? De quem chega e em que formato?']),
      B('Um episódio de decisão', 'OE2', ['Pense numa decisão recente sobre o Programa, por exemplo a prorrogação da 9.ª Geração ou a preparação da 10.ª. Que informação pesou mais?', 'Nessa decisão, houve alguma informação vinda dos jovens ou dos projetos? Em que forma lhe chegou?']),
      B('A voz dos jovens no circuito', 'OE3, OE4; consideração', ['Em que momentos o que os jovens dizem nos projetos chega ao seu nível?', 'Os resultados das avaliações externas que ouviram jovens foram tidos em conta? Como?']),
      B('Resposta e retorno', 'OE4; resposta fundamentada e incorporação', ['Quando uma decisão tem em conta contributos dos jovens, como é comunicada aos projetos? E aos jovens?', 'Que obstáculos vê a que essa resposta chegue aos jovens?']),
      B('Modelo de apoio à decisão', 'OE5', ['Que informação sobre os jovens gostaria de ter, e em que momento do ciclo de decisão, para a poder usar?', 'Que formato lhe seria útil (síntese, indicadores, recomendações)?'])
    ], 'Fecho: algo que queira acrescentar; possibilidade de rever a transcrição.'),
    G('G2', 'Entrevista a chefias do Programa e à equipa técnica central', 'Participantes: Departamento de Programas de Juventude, chefias de divisão e elementos da equipa técnica central e das equipas regionais. Duração: 45 a 60 minutos.', [
      B('Funções e circuitos', 'OE1', ['Que informação recebe dos projetos (AGIL, relatórios de autoavaliação, visitas, reuniões)? O que faz com ela?', 'Que informação sobe do seu nível para o nível seguinte? Em que formato?']),
      B('Contributos dos jovens', 'OE2, OE3; consideração', ['Recorde um pedido ou uma proposta de jovens que lhe tenha chegado. Por onde chegou e o que lhe aconteceu?', 'As avaliações feitas pelos jovens nas assembleias, registadas nos relatórios de autoavaliação, são lidas ou consolidadas? Por quem?']),
      B('Decisão e resposta', 'OE4; resposta fundamentada e incorporação', ['Que contributos dos jovens podem ser decididos no seu nível e quais têm de subir?', 'Quando um contributo sobe, recebe resposta? Essa resposta volta aos projetos?', 'Há casos em que o percurso salta níveis? Pode dar um exemplo?']),
      B('Condições', 'OE3', ['Que condições das equipas e dos consórcios facilitam ou dificultam a resposta aos jovens (estabilidade, formação, tempo, relação com o consórcio)?']),
      B('Modelo', 'OE5', ['Que informação consolidada sobre a voz dos jovens seria útil para o seu trabalho, e em que momento?'])
    ]),
    G('G3', 'Grupo de discussão com jovens', 'Participantes: 6 a 8 jovens dos 15 aos 24 anos, por projeto, que tenham ou não feito propostas. Duração: 60 a 75 minutos. Linguagem informal, por tu. Atividade de aquecimento com cartões.', [
      B('Espaço e voz', 'OE3', ['Onde é que, no projeto, podem dizer o que pensam? A quem dizem?', 'Há coisas que preferem não dizer? Porquê?']),
      B('Uma ideia e o seu percurso', 'OE3, OE4; consideração e resposta fundamentada', ['Lembram-se de uma ideia ou de um pedido que fizeram? O que aconteceu a seguir?', 'Alguém vos explicou porque foi aceite ou não? Como ficaram a saber?', 'Quanto tempo passou até terem resposta?']),
      B('Mudanças', 'OE4; incorporação', ['Houve alguma mudança no projeto que tenha nascido de uma ideia dos jovens? Foi importante ou foi um pormenor?']),
      B('Para lá do projeto', 'OE4; alcance', ['Acham que o que dizem aqui chega ao Programa Escolhas ou a quem decide? Como poderia chegar?', 'Se pudessem dizer uma coisa a quem decide o futuro do Programa, o que diriam?']),
      B('Resposta desejada', 'OE5', ['Como gostariam de receber resposta às vossas propostas?'])
    ], 'Fase 1: na parte final, entrevista cognitiva de uma seleção de itens da ERP-J (o que entendes por esta frase? como responderias?).'),
    G('G4', 'Grupo de discussão com dinamizadores comunitários', 'Participantes: dinamizadores comunitários de vários projetos, em grupo separado dos jovens participantes. Duração: 60 minutos. Usa os blocos do G3, com três perguntas adicionais.', [
      B('Perguntas adicionais', '', ['Que pedidos dos jovens vos chegam a vocês e não à equipa?', 'O que fazem com eles? Levam-nos à equipa ou à assembleia?', 'Sentem que têm influência nas decisões do projeto?'])
    ]),
    G('G5', 'Grupo de discussão com técnicos', 'Participantes: coordenadores, técnicos e monitores de vários projetos. Duração: 75 a 90 minutos.', [
      B('Canais e registo', 'OE3', ['Por onde chegam os contributos dos jovens? Que canais funcionam melhor?', 'Registam as propostas e o seguimento que tiveram? Como?']),
      B('Decidir e responder', 'OE2, OE4', ['O que fazem com uma proposta dos jovens? Quem decide?', 'Como explicam aos jovens uma proposta não aceite?', 'Que pedidos ultrapassam o que o projeto pode decidir? O que fazem com eles?']),
      B('Circuito acima do projeto', 'OE4; alcance', ['Quando levam um pedido ao Programa, recebem resposta? Em quanto tempo?', 'Os relatórios de autoavaliação têm retorno da equipa técnica central?']),
      B('Condições de resposta', 'OE3; capacidade psicossocial comunitária de resposta', ['O que vos ajuda a responder aos jovens? O que vos dificulta (estabilidade da equipa, formação, tempo, apoio da coordenação, consórcio)?']),
      B('Itens', 'fase 1', ['Entrevista cognitiva de itens da ECPCR-E (Parte B e Parte C).'])
    ]),
    G('G6', 'Entrevista ou grupo de discussão com o consórcio', 'Participantes: entidade promotora, entidade gestora e parceiros. Duração: 60 minutos.', [
      B('Como decide o consórcio', 'OE1, OE2', ['Como são tomadas as decisões sobre o projeto? Quem tem mais peso?', 'Os parceiros, além da entidade promotora, participam nas decisões relevantes?']),
      B('Lugar dos jovens', 'OE3, OE4', ['Os contributos dos jovens chegam às reuniões de consórcio? Como?', 'O consórcio já decidiu algo a partir de um pedido dos jovens? Que resposta lhes foi dada?']),
      B('Registo e aprendizagem', 'OE3', ['O consórcio discute os relatórios de autoavaliação e as recomendações de avaliação? Que seguimento lhes dá?'])
    ]),
    G('G7', 'Fase 3: apreciação dos resultados consolidados', 'Participantes: decisores do G1 e do G2, com uma sessão de devolução a jovens e a técnicos. Duração: 45 a 60 minutos.', [
      B('Apreciação', '', ['Apresentação dos resultados consolidados (perfil de responsividade e de capacidade por projeto e agregado).', 'Que leitura faz destes resultados? O que o surpreende?', 'Que decisão tomaria a partir deles? Em que momento do ciclo?', 'Que resposta daria aos jovens e aos projetos?', 'O modelo de apoio à decisão é útil, claro e exequível? O que mudaria?'])
    ])
  ];

  /* ---------- Textos dos questionários ---------- */
  const TEXTOS = {
    erpj: {
      instrucao: 'Pensa nos últimos seis meses no projeto. As frases seguintes são sobre o que acontece às tuas opiniões, ideias e propostas. Não há respostas certas ou erradas. As tuas respostas são confidenciais e não têm consequências na tua participação.',
      filtro: 'Nos últimos seis meses, deste alguma opinião, ideia ou proposta no projeto?',
      filtroMeio: 'Por que meio?',
      meios: ['conversa com um técnico ou dinamizador', 'assembleia de jovens', 'proposta em grupo', 'avaliação de uma atividade', 'outro'],
      // PROVISÓRIO: texto de consentimento a definir com a orientação e a comissão de ética.
      consentimento: 'Este questionário faz parte de um estudo de doutoramento sobre o que acontece às opiniões e propostas dos jovens nos projetos. Responder é voluntário e anónimo: não pedimos o teu nome. Podes parar a qualquer momento.'
    },
    ecpcre: {
      consentimento: 'Este questionário faz parte de um estudo de doutoramento sobre a resposta dos projetos aos contributos dos jovens. A participação é voluntária e anónima.',
      funcoes: ['coordenador/a', 'técnico/a', 'dinamizador/a comunitário/a', 'monitor/a'],
      partes: { A: 'Parte A. Pensa na equipa e no projeto. Indica o teu grau de concordância.', B: 'Parte B. Práticas de resposta. Com que frequência acontece?', C: 'Parte C. Circuito acima do projeto. Com que frequência acontece?' }
    },
    ecpcrc: {
      consentimento: 'Este questionário faz parte de um estudo de doutoramento sobre a resposta dos projetos aos contributos dos jovens. A participação é voluntária e anónima.',
      entidades: ['entidade promotora', 'entidade gestora', 'parceiro do consórcio'],
      instrucao: 'Para cada afirmação, indique a situação que melhor descreve o projeto.'
    }
  };

  /* Guiões em modo participante (resposta à distância, por voz ou por escrito).
     PROVISÓRIO: textos de consentimento a validar com a orientação e a comissão de ética.
     O G3 neste modo é uma prova de conceito: não usar com jovens antes da aprovação ética. */
  TEXTOS.guiao = {
    participante: ['G1', 'G2', 'G3', 'G6'],
    formal: {
      consentimento: 'Esta entrevista faz parte de um estudo de doutoramento em Política Social (ISCSP) sobre o que acontece às opiniões e propostas dos jovens no Programa Escolhas. A participação é voluntária e confidencial. Pode responder por voz ou por escrito, saltar perguntas e parar quando quiser.',
      voz: 'Autorizo a gravação da minha voz. As gravações ficam numa pasta privada, servem só para transcrição e análise e não são divulgadas.',
      info: 'Responda a cada pergunta por voz, no botão Gravar, ou por escrito. Pode ouvir a gravação e gravar de novo antes de avançar.',
      escrever: 'Ou escreva aqui a sua resposta',
      dica: 'Dica: também pode ditar a resposta com o microfone do teclado do telemóvel.',
      fim: 'As suas respostas ficaram registadas. Agradecemos a sua colaboração.'
    },
    jovens: {
      consentimento: 'Esta conversa faz parte de um estudo de doutoramento sobre o que acontece às opiniões e propostas dos jovens nos projetos. Participar é voluntário e confidencial: não pedimos o teu nome. Podes responder por voz ou por escrito, saltar perguntas e parar quando quiseres.',
      voz: 'Aceito que a minha voz seja gravada. As gravações ficam guardadas num sítio privado, servem só para passar a escrito e analisar, e ninguém as divulga.',
      info: 'Responde a cada pergunta por voz, no botão Gravar, ou por escrito. Podes ouvir o que gravaste e gravar de novo antes de avançar.',
      escrever: 'Ou escreve aqui a tua resposta',
      dica: 'Dica: também podes ditar a resposta com o microfone do teclado do telemóvel.',
      fim: 'As tuas respostas ficaram registadas.'
    },
    gravacao: 'Consentimento para gravação de voz obtido (texto provisório, a validar com a orientação e a comissão de ética).'
  };

  window.BANCO = {
    versao: 'Anexo E v5 (18/12/2026)',
    ESCALAS, DIM_ERPJ, DIM_E, DIM_C, ERPJ_NUCLEO, ERPJ_CPCJ, ERPJ_COND, ECPCRE, ECPCRC,
    DISCREPANCIA, FICHA, GUIOES, TEXTOS
  };
})();
