// Tabuleiro: depois de cada minijogo todo mundo joga o dado. Quem venceu joga o grande (3 a 6), e so ele entra na ultima casa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CASAS, EFEITOS_CASA, configura, criaPartida, entrada, fechaTabuleiro, passo, pulaPara, registra, reinicia } from './logica.mjs';

const falso = { id: 'teste-tab', nome: 'T', dica: 'x', duracao: 60, festa: { min: 2, max: 5, modos: ['vs', 'times'] }, inicia(q) { q.arena = { tipo: 'circulo', raio: 9, parede: true }; q.dados = {}; }, atualiza(q) { return q.dados.fim; } };
registra(falso);
const deQuatro = { ...falso, id: 'teste-tab4', festa: { min: 2, max: 4, modos: ['vs'] } };
function semente(s = 3) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
function partida(n = 3, s = 3) { const p = criaPartida(semente(s), { n, modo: 'vs', regra: 'tabuleiro' }); p.modificadores = false; return p; }
const casas = p => p.jogadores.map(j => j.pontos);
const ate = (p, ok, max = 60) => { for (let t = 0; t < max && !ok(); t += 1 / 60) passo(p, 1 / 60); assert.ok(ok(), 'nao chegou la: ' + p.fase + ' ' + p.tab?.etapa); };
function joga(p, quem, { carta = {}, embalo = {}, em, jogo = falso } = {}) {       // uma rodada ate o tabuleiro abrir
  pulaPara(p, jogo); if (em) p.jogadores.forEach((j, i) => { j.pontos = em[i]; });
  p.jogadores.forEach((j, i) => { j.oferta = null; j.embalo = embalo[i] ?? 0; j.carta = carta[i] ?? null; });
  p.fase = 'jogando'; p.t = 6; p.dados.fim = quem; passo(p, 1 / 60);
  assert.equal(p.fase, 'resultado'); ate(p, () => p.fase === 'tabuleiro');
}
const fecha = p => ate(p, () => p.fase !== 'tabuleiro');
function dado(p, valores) {       // troca o sorteio: o motor usa p.rng em ordem de lugar
  const fila = [...valores]; const rng = p.rng; p.rng = () => fila.length ? fila.shift() : rng(); return () => { p.rng = rng; };
}

test('tabuleiro: quem venceu joga de 3 a 6, os outros de 1 a 3, e empate da dado pequeno a todos', () => {
  const vistos = { g: new Set(), p: new Set() };
  for (let s = 1; s < 80; s++) {
    const p = partida(3, s * 7919); joga(p, 1);
    p.tab.lances.forEach((l, i) => vistos[i === 1 ? 'g' : 'p'].add(l.dado)); assert.equal(p.tab.grande, 1);
    const q = partida(3, s * 104729); joga(q, -1); q.tab.lances.forEach(l => vistos.p.add(l.dado)); assert.equal(q.tab.grande, -1);
  }
  assert.deepEqual([[...vistos.g].sort(), [...vistos.p].sort()], [[3, 4, 5, 6], [1, 2, 3]]);
});

test('tabuleiro: o toque para o proprio dado, ninguem anda antes, e sem toque o dado para sozinho', () => {
  const p = partida(); joga(p, 0); assert.deepEqual([p.tab.etapa, casas(p)], ['dado', [0, 0, 0]]);
  p.jogadores.forEach((_, i) => entrada(p, i, { n: 0 })); assert.deepEqual(p.tab.parou, [false, false, false]);
  entrada(p, 1, { n: 1, d: true }); assert.deepEqual(p.tab.parou, [false, true, false]);
  entrada(p, 0, { n: 1, d: true }); entrada(p, 2, { n: 1, d: true }); passo(p, 1 / 60); assert.equal(p.tab.etapa, 'anda');
  const quer = p.tab.lances.map(l => l.para); fecha(p); assert.deepEqual(casas(p), quer); assert.equal(p.fase, 'intro');
  joga(p, 0); ate(p, () => p.tab.etapa === 'anda', 6); assert.ok(p.tab.parou.every(Boolean));
});

test('tabuleiro: casas especiais (mola, furo, embalo e ima)', () => {
  const casa = tipo => Number(Object.keys(EFEITOS_CASA).find(k => EFEITOS_CASA[k] === tipo));
  const cai = (tipo, outros = [0, 0]) => {       // o jogador 0 perde, tira 1 e cai na casa
    const p = partida(); p.jogadores.forEach((j, i) => { j.pontos = [casa(tipo) - 1, ...outros][i]; });
    pulaPara(p, falso); p.jogadores.forEach(j => { j.oferta = null; j.embalo = 0; }); p.fase = 'jogando'; p.t = 6; p.dados.fim = -1; const volta = dado(p, [0, 0, 0]); passo(p, 1 / 60);
    ate(p, () => p.fase === 'tabuleiro'); volta(); return p;
  };
  let p = cai('mola'); assert.deepEqual([p.tab.lances[0].efeito, p.tab.lances[0].para], ['mola', casa('mola') + 2]);
  p = cai('furo'); assert.deepEqual([p.tab.lances[0].efeito, p.tab.lances[0].para], ['furo', casa('furo') - 2]);
  p = cai('embalo', [7, 7]); fecha(p); assert.deepEqual(p.jogadores.map(j => j.embalo), [1, 0, 0]); joga(p, -1); fecha(p); assert.equal(p.jogadores[0].embalo, 0);       // vale uma rodada so
  p = cai('ima', [15, 2]); assert.deepEqual(p.tab.lances.map(l => l.para), [casa('ima'), 14, 3]); assert.equal(p.tab.lances[1].puxado, true);       // 15 + 1 - 2
  p = cai('ima', [2, 2]); assert.deepEqual(p.tab.lances.map(l => l.para), [casa('ima'), 3, 3]);       // ninguem na frente: nada acontece
});

test('tabuleiro: so quem venceu entra na ultima casa; o resto espera na porta', () => {
  const p = partida(); joga(p, 0, { em: [CASAS - 3, CASAS - 1, CASAS - 1] }); fecha(p);
  assert.deepEqual([p.fase, p.campeoes, casas(p)], ['fim', [0], [CASAS, CASAS - 1, CASAS - 1]]);
  const q = partida(); joga(q, -1, { em: [CASAS - 1, CASAS - 1, 0] }); fecha(q); assert.notEqual(q.fase, 'fim'); assert.deepEqual(casas(q).slice(0, 2), [CASAS - 1, CASAS - 1]);
});

test('tabuleiro: Vale dobro, embalo e rodada valendo mais somam casas a quem venceu; o escudo tira o dado grande', () => {
  let p = partida(); joga(p, 0, { carta: { 0: 'dobro' }, embalo: { 0: 2, 1: 2 } }); assert.deepEqual(p.tab.lances.map(l => l.bonus), [4, 0, 0]);
  p = partida(); joga(p, 0, { carta: { 1: 'escudo' } }); assert.equal(p.tab.grande, -1); assert.ok(p.tab.lances[0].dado <= 3);
});

test('tabuleiro: recomecar volta todos ao inicio, e sair do modo desliga a regra', () => {
  const p = partida(); joga(p, 0); reinicia(p); assert.deepEqual([p.tab, casas(p), p.regra, p.alvo], [null, [0, 0, 0], 'tabuleiro', CASAS]);
  configura(p, { n: 3, modo: 'vs' }); assert.equal(p.regra, ''); assert.notEqual(p.alvo, CASAS);
  assert.equal(criaPartida(semente(), { n: 4, modo: 'times', regra: 'tabuleiro' }).regra, '');
});

test('tabuleiro: quem saiu do sofa nao anda nem segura o dado dos outros', () => {
  const p = partida(4); p.ausentes = [false, false, false, true]; joga(p, 0); assert.deepEqual([p.tab.parou[3], p.tab.lances[3].para], [true, 0]);
});

test('tabuleiro: a partida dura de 6 a 10 rodadas na media, com 2 a 5 pessoas', () => {
  for (const n of [2, 3, 4, 5]) {
    let soma = 0; const vezes = 60;
    for (let s = 1; s <= vezes; s++) {
      const p = partida(n, s * 7919 + n), r = semente(s * 31 + n); r();
      let k = 0; while (p.fase !== 'fim' && k < 60) { joga(p, Math.floor(r() * (p.duelo?.length ?? n))); fecha(p); k++; }
      assert.equal(p.fase, 'fim'); assert.equal(p.campeoes.length, 1); soma += k;
    }
    console.log(n, 'pessoas:', (soma / vezes).toFixed(1), 'rodadas'); assert.ok(soma / vezes >= 6 && soma / vezes <= 10.5, `${n}: ${soma / vezes}`);
  }
});

test('tabuleiro: pular leva todos a casa final e segue a partida', () => {
  const p = partida(); joga(p, 0); const quer = p.tab.lances.map(l => l.para); fechaTabuleiro(p);
  assert.deepEqual([casas(p), p.fase], [quer, 'intro']);
});

test('tabuleiro: pular na jogada que decide deixa a historia contada ate o fim', () => {
  const p = partida(); joga(p, 0, { em: [CASAS - 1, 3, 3] }); fechaTabuleiro(p);
  assert.deepEqual([p.fase, p.campeoes, p.tab.etapa, p.tab.parou], ['fim', [0], 'efeito', [true, true, true]]);
});

test('tabuleiro: dois imas puxam quem lidera uma vez so, e nunca quem saiu do sofa', () => {
  const ima = 11, monta = (em, aus) => { const p = partida(); if (aus) p.ausentes = aus; pulaPara(p, falso); p.jogadores.forEach((j, i) => { j.oferta = null; j.pontos = em[i]; }); p.fase = 'jogando'; p.t = 6; p.dados.fim = -1; const volta = dado(p, [0, 0, 0]); ate(p, () => p.fase === 'tabuleiro'); volta(); return p.tab; };
  assert.equal(monta([ima - 1, ima - 1, 17]).lances[2].para, 16);
  const t = monta([ima - 1, 2, 18], [false, false, true]); assert.deepEqual([t.lances[2].para, t.lances[2].puxado], [18, false]);
});

test('tabuleiro: rodada de ouro soma 2 casas, vencedor ausente nao segura o dado, e quem descansa com 5 joga o pequeno', () => {
  let p = partida(); pulaPara(p, falso); p.mod = { id: 'ouro', pontos: 2 }; p.jogadores.forEach(j => { j.oferta = null; j.embalo = 0; }); p.fase = 'jogando'; p.t = 6; p.dados.fim = 0; ate(p, () => p.fase === 'tabuleiro'); assert.equal(p.tab.lances[0].bonus, 2);
  p = partida(2); p.ausentes = [true, false]; joga(p, 0); assert.equal(p.tab.parou[0], true);
  p = partida(5); joga(p, 0, { jogo: deQuatro }); assert.equal(p.duelo.length, 4); const fora = [0, 1, 2, 3, 4].find(i => !p.duelo.includes(i)), l = p.tab.lances[fora]; assert.ok(l.dado >= 1 && l.dado <= 3 && fora !== p.tab.grande);
});
