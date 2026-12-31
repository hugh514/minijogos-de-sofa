// Cartas de acao: ficam na mao durante a rodada e o jogador dispara uma vez, quando quiser (celular: it = IT_CARTA, contador ni).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { CARTAS, IT_CARTA, JOGOS, RAIO, cartaLiberada, configura, criaPartida, elegiveis, entrada, passo, pulaPara, registra, usaCarta, usaItem } from './logica.mjs';

for (const f of readdirSync(new URL('./jogos/', import.meta.url)).filter(f => f.endsWith('.mjs') && !f.endsWith('.test.mjs') && !f.startsWith('_'))) {
  const j = (await import('./jogos/' + f)).default; if (j?.id) registra(j);
}
const ACAO = ['sopro', 'ima', 'gigante', 'troca'];
function semente(s = 7) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
function arena({ n = 3, modo = 'vs', carta = 'sopro', t = 3, extra = {} } = {}) {
  const p = criaPartida(semente(), { n, modo });
  p.modificadores = false;
  pulaPara(p, { id: 'teste-cartas', nome: 'Teste', dica: 'x', duracao: 60, festa: { min: 2, max: 5, modos: ['vs', 'times', 'coop'] },
    inicia(q) { q.arena = { tipo: 'circulo', raio: 12, parede: true }; q.dados = {}; }, atualiza() {}, ...extra });
  p.fase = 'jogando'; p.t = t;
  p.jogadores.forEach((j, i) => Object.assign(j, { x: i * 3, z: 0, vx: 0, vz: 0, carta: null, oferta: null }));
  p.jogadores[0].carta = carta;
  return p;
}

test('cartas de acao: estao no catalogo, com nome e dica curtos', () => {
  for (const id of ACAO) {
    const c = CARTAS.find(k => k.id === id);
    assert.ok(c?.acao, id); assert.ok(c.anda, id + ' so em minijogo de joystick');
    assert.ok(c.nome.length <= 16 && c.dica.length <= 40, id);
  }
  assert.equal(IT_CARTA, 15);
});

test('sopro: empurra os rivais perto para longe, mais forte em quem esta mais perto, e nao mexe em quem usou', () => {
  const p = arena({ n: 4 }); p.jogadores[3].x = 40;
  assert.equal(usaCarta(p, 0), true);
  const [eu, a, b, longe] = p.jogadores;
  assert.ok(a.vx > b.vx && b.vx > 0, `${a.vx} ${b.vx}`); assert.equal(eu.vx, 0); assert.equal(longe.vx, 0);
  assert.deepEqual(p.itens.at(-1), { id: 'sopro', de: 0, para: 0, t: 3, bloqueado: false });
  assert.ok(p.eventos.includes('carta-sopro'));
});

test('ima: puxa o rival mais perto', () => {
  const p = arena({ carta: 'ima' });
  assert.equal(usaCarta(p, 0), true);
  assert.ok(p.jogadores[1].vx < 0); assert.equal(p.jogadores[2].vx, 0);
  assert.equal(p.itens.at(-1).para, 1);
});

test('troca: os dois trocam de lugar parados, inclusive no meio do pulo', () => {
  const p = arena({ carta: 'troca' }), [a, b] = p.jogadores;
  Object.assign(a, { x: -4, z: 2, y: 1.5, vy: 3, vx: 5 }); Object.assign(b, { x: -1, z: -1, vz: 4 });
  assert.equal(usaCarta(p, 0), true);
  assert.deepEqual([a.x, a.z, a.y, a.vx], [-1, -1, 0, 0]); assert.deepEqual([b.x, b.z, b.y, b.vy, b.vz], [-4, 2, 1.5, 3, 0]);
});

test('gigante: por 5 s empurra e quase nao e empurrado; depois volta ao normal', () => {
  const p = arena({ carta: 'gigante', n: 2 }), [a, b] = p.jogadores;
  assert.equal(usaCarta(p, 0), true);
  Object.assign(a, { x: 0 }); Object.assign(b, { x: RAIO * 2 + 0.1, vx: -10 });
  for (let k = 0; k < 6; k++) passo(p, 1 / 60);
  assert.ok(b.vx > -1, 'o outro para no gigante: ' + b.vx); assert.ok(Math.abs(a.vx) < 3, 'o gigante mal se mexe: ' + a.vx);
  for (let k = 0; k < 60 * 5; k++) passo(p, 1 / 60);
  assert.equal(a.gigante, 0);
});

test('cartas de acao: uma vez por rodada; carta passiva, sem carta, cedo demais, preso ou caido nao dispara', () => {
  const p = arena(); assert.equal(usaCarta(p, 0), true); assert.equal(usaCarta(p, 0), false); assert.equal(cartaLiberada(p, 0), false);
  assert.equal(usaCarta(arena({ carta: 'turbo' }), 0), false);
  assert.equal(usaCarta(arena({ carta: null }), 0), false);
  assert.equal(usaCarta(arena({ t: 0.5 }), 0), false);
  assert.equal(usaCarta(arena({ modo: 'coop' }), 0), false);
  let q = arena(); q.jogadores[0].tonto = 1; assert.equal(usaCarta(q, 0), false);
  q = arena(); q.jogadores[0].vivo = false; assert.equal(usaCarta(q, 0), false);
  q = arena(); q.fase = 'resultado'; assert.equal(usaCarta(q, 0), false);
  q = arena({ carta: 'ima' }); q.jogadores[1].vivo = q.jogadores[2].vivo = false;
  assert.equal(usaCarta(q, 0), false, 'sem rival: nao gasta'); assert.equal(q.jogadores[0].cartaUsada, false);
});

test('cartas de acao: nunca atingem o parceiro nas Duplas, e o guarda-chuva segura uma', () => {
  const p = arena({ n: 4, modo: 'times', carta: 'ima' });
  p.jogadores.forEach((j, i) => { j.x = [0, 6, 2, 9][i]; });
  usaCarta(p, 0); assert.equal(p.itens.at(-1).para, 1, 'o parceiro (lugar 3) estava mais perto');
  const q = arena({ carta: 'ima' }); usaItem(q, 1, 'guarda');
  assert.equal(usaCarta(q, 0), true); assert.equal(q.jogadores[1].vx, 0); assert.equal(q.jogadores[1].guarda, false); assert.equal(q.itens.at(-1).bloqueado, true);
  const s = arena(); usaItem(s, 1, 'guarda'); usaCarta(s, 0);
  assert.equal(s.jogadores[1].vx, 0); assert.ok(s.jogadores[2].vx > 0);
});

test('cartas de acao: pelo celular, cada toque conta uma vez, e o item continua valendo por si', () => {
  const p = arena(), m = { x: 0, y: 0, n: 0, nb: 0, s: 1 };
  entrada(p, 0, { ...m, ni: 0, it: -1, q: 1 }); entrada(p, 0, { ...m, ni: 1, it: IT_CARTA, q: 2 });
  assert.equal(p.jogadores[0].cartaUsada, true); assert.equal(p.jogadores[0].itensRodada ?? 0, 0);
  entrada(p, 0, { ...m, ni: 2, it: IT_CARTA, q: 3 }); assert.equal(p.jogadores[0].itensNegados, 1);
  entrada(p, 0, { ...m, ni: 3, it: 3, q: 4 }); assert.equal(p.jogadores[0].guarda, true);
});

test('cartas: a oferta tem pelo menos uma carta de acao em minijogo de joystick, e nenhuma nos outros', () => {
  for (const [extra, tem] of [[{}, true], [{ semMovimento: true }, false]]) for (let s = 1; s < 25; s++) {
    const p = criaPartida(semente(s), { n: 3, modo: 'vs' }); p.jogadores[0].direito = true;
    pulaPara(p, { id: 'x', nome: 'X', dica: 'x', duracao: 60, festa: { min: 2, max: 5, modos: ['vs'] }, inicia(q) { q.arena = { tipo: 'circulo', raio: 9, parede: true }; q.dados = {}; }, atualiza() {}, ...extra });
    const o = p.jogadores[0].oferta; assert.ok(o?.length, 'tem oferta');
    assert.equal(o.some(id => ACAO.includes(id)), tem);
  }
});

test('cartas de acao em todo minijogo de joystick: nada quebra, ninguem some e a rodada segue', async () => {
  let testados = 0;
  for (const [modo, n] of [['classico', 2], ['vs', 4]]) for (const jogo of elegiveis(modo, n).slice()) {
    if (jogo.coop || jogo.semMovimento || (jogo.controle?.modo ?? 'padrao') !== 'padrao' || jogo.controle?.joystick === false) continue;
    for (const id of ACAO.filter(c => !jogo.semCarta?.includes(c))) {
      const p = criaPartida(semente(11), { n: 2 }); p.modificadores = false; configura(p, { n, modo }); pulaPara(p, jogo);
      p.jogadores.forEach(j => { j.oferta = null; j.carta = id; });
      for (let k = 0; k < 60 * 12 && p.fase === 'intro'; k++) passo(p, 1 / 60);
      for (let k = 0; k < 60 * 8 && p.fase === 'jogando'; k++) {
        if (k === 150) usaCarta(p, 0); if (k === 230) usaCarta(p, 1);
        passo(p, 1 / 60);
        for (const j of p.jogadores) assert.ok([j.x, j.y, j.z, j.vx, j.vz].every(Number.isFinite), `${jogo.id} ${id}`);
      }
      assert.deepEqual(p.erros, [], `${jogo.id} ${id}`); assert.equal(p.jogo, jogo, `${jogo.id} ${id} foi trocado no meio`);
      testados++;
    }
  }
  assert.ok(testados > 60, String(testados));
});

test('cartas de acao em Duplas com 5: as duplas mudam a cada rodada, e a carta acerta o rival da vez, nunca o parceiro', () => {
  const p = arena({ n: 5, modo: 'times', carta: 'ima' });
  p.duelo = [0, 2, 1, 3];       // nesta rodada: 1 e 2 contra 3 e 4 (o lugar 5 descansa)
  p.jogadores.forEach((j, i) => { j.x = [0, 1.7, 5, 7, 9][i]; j.z = 0; });
  usaCarta(p, 0); assert.equal(p.itens.at(-1).para, 2);
  p.jogadores[0].carta = 'sopro'; p.jogadores[0].cartaUsada = false; p.t += 2; p.jogadores.forEach(j => { j.vx = 0; });
  usaCarta(p, 0); assert.deepEqual(p.jogadores.map(j => j.vx > 0), [false, false, true, true, false]);
  p.t += 5; p.jogadores.forEach(j => { j.vx = 0; }); usaItem(p, 0, 'bomba'); assert.equal(p.itens.at(-1).para, 2, 'item segue a mesma regra');
});

test('Troca-troca: onde ela e oferecida, os dois trocam mesmo de lugar', () => {
  const ruins = [];
  for (const [modo, n] of [['classico', 2], ['vs', 4], ['times', 4]]) for (const jogo of elegiveis(modo, n).slice()) {
    if (jogo.coop || jogo.semMovimento || (jogo.controle?.modo ?? 'padrao') !== 'padrao' || jogo.controle?.joystick === false || jogo.semCarta?.includes('troca')) continue;
    const p = criaPartida(semente(5), { n: 2 }); p.modificadores = false; configura(p, { n, modo }); pulaPara(p, jogo);
    p.jogadores.forEach(j => { j.oferta = null; j.carta = 'troca'; });
    for (let k = 0; k < 60 * 12 && p.fase === 'intro'; k++) passo(p, 1 / 60);
    while (p.fase === 'jogando' && p.t < 2) passo(p, 1 / 60);
    const eu = (p.duelo ?? [0])[0], antes = p.jogadores.map(j => [j.x, j.z]);
    if (!usaCarta(p, eu)) continue;
    const ele = p.itens.at(-1).para; for (let k = 0; k < 3; k++) passo(p, 1 / 60);
    if (Math.hypot(antes[eu][0] - antes[ele][0], antes[eu][1] - antes[ele][1]) < 1.5) continue;
    const erro = Math.hypot(p.jogadores[eu].x - antes[ele][0], p.jogadores[eu].z - antes[ele][1]);
    if (erro > 1.5 && p.jogadores[eu].vivo) ruins.push(`${jogo.id} (${modo}): ${erro.toFixed(1)}`);
  }
  assert.deepEqual(ruins, []);
});
