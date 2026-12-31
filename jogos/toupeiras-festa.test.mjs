import test from 'node:test';
import assert from 'node:assert/strict';
import { passo, entrada } from '../logica.mjs';
import { partidaCom, roda, fumaca, rodada, aleatorio, contexto, DT } from './_teste.mjs';
import jogo, { TEMPO, LX, LZ, BURACOS, ALCANCE, T_AVISO, T_GOLPE, altura, ritmo } from './toupeiras-festa.mjs';

const vs = n => ({ n, modo: 'vs' }), times = { n: 4, modo: 'times' };
const COMBOS = [vs(2), vs(3), vs(4), times];
const poe = (p, i, x, z) => Object.assign(p.jogadores[i], { x, z, vx: 0, vz: 0 });
const toca = (p, i) => { const n = p.jogadores[i].n ?? 0; entrada(p, i, { x: 0, y: 0, d: false, n }); entrada(p, i, { x: 0, y: 0, d: true, n: n + 1 }); };
// Partida sem sorteio de toupeiras, com todos longe dos buracos usados.
function quieta(o) { const p = partidaCom(jogo, undefined, o); p.dados.prox = 999; p.dados.toupeiras = []; p.jogadores.forEach((_, i) => poe(p, i, (i - 1.5) * 2, LZ - 1)); return p; }
const sobe = (p, b, tipo) => { const t = { b, tipo, t: T_AVISO + 0.3, fica: 3, bateu: 0 }; p.dados.toupeiras.push(t); return t; };
const aoLado = (p, i, b, dx = 1.6) => poe(p, i, BURACOS[b].x + dx, BURACOS[b].z);
const golpeia = (p, i) => { toca(p, i); roda(p, T_GOLPE + 0.05); };

test('toupeiras-festa: contrato da festa e textos limpos', () => {
  assert.equal(jogo.id, 'toupeiras-festa'); assert.equal(jogo.nome, 'Martelo nas toupeiras');
  assert.deepEqual(jogo.festa, { min: 2, max: 4, modos: ['vs', 'times'] });
  assert.ok(TEMPO >= 20 && TEMPO <= 50); assert.equal(jogo.duracao, TEMPO);
  const todos = [jogo.nome, jogo.dica, jogo.controle.a];
  for (const o of COMBOS) {
    const p = partidaCom(jogo, undefined, o);
    todos.push(p.dados.aviso, ...p.celular.map(c => c.texto));
    p.dados.placar[0] = 90; roda(p, TEMPO + 0.2);
    todos.push(p.dados.aviso, ...p.celular.map(c => c.texto));
  }
  for (const t of todos) assert.doesNotMatch(t, /[–—]|\p{Extended_Pictographic}|[A-ZÀ-Ý]{3,}|\bundefined\b|\bNaN\b/u, t);
});

test('toupeiras-festa: buracos dentro do canteiro e separados: um golpe entre dois nunca e obrigatorio', () => {
  for (const [k, b] of BURACOS.entries()) {
    assert.ok(Math.abs(b.x) < LX - 1 && Math.abs(b.z) < LZ - 1);
    for (const o of BURACOS.slice(k + 1)) assert.ok(Math.hypot(b.x - o.x, b.z - o.z) > ALCANCE * 1.4);
  }
});

test('toupeiras-festa: a toupeira avisa, sobe, fica e desce sozinha', () => {
  const t = { t: 0, fica: 1, bateu: 0 };
  assert.equal(altura(t), 0);
  assert.equal(altura({ ...t, t: T_AVISO * 0.9 }), 0, 'so a terra treme no aviso');
  assert.ok(altura({ ...t, t: T_AVISO + 0.5 }) > 0.9);
  assert.equal(altura({ ...t, t: 9 }), 0);
  const p = quieta(vs(2)); p.dados.toupeiras.push({ b: 0, tipo: 'comum', t: 0, fica: 1, bateu: 0 });
  roda(p, 3); assert.equal(p.dados.toupeiras.length, 0); assert.deepEqual(p.dados.placar, [0, 0]);
});

test('toupeiras-festa: comum vale 1, dourada 3 e a de capacete tira 2 sem ficar negativo', () => {
  const p = quieta(vs(2));
  for (const [tipo, placar] of [['comum', 1], ['dourada', 4], ['capacete', 2], ['capacete', 0], ['capacete', 0]]) {
    sobe(p, 0, tipo); aoLado(p, 0, 0); golpeia(p, 0);
    assert.deepEqual(p.dados.placar, [placar, 0], tipo);
    roda(p, 1.5);
  }
});

test('toupeiras-festa: fora do alcance, escondida ou ja martelada nao vale', () => {
  let p = quieta(vs(2)); sobe(p, 0, 'comum'); aoLado(p, 0, 0, ALCANCE + 0.3); golpeia(p, 0); assert.deepEqual(p.dados.placar, [0, 0]);
  p = quieta(vs(2)); p.dados.toupeiras.push({ b: 0, tipo: 'comum', t: 0, fica: 1, bateu: 0 }); aoLado(p, 0, 0); golpeia(p, 0); assert.deepEqual(p.dados.placar, [0, 0], 'escondida');
  p = quieta(vs(2)); sobe(p, 0, 'comum'); aoLado(p, 0, 0); aoLado(p, 1, 0, -1.6); golpeia(p, 0); golpeia(p, 1); assert.deepEqual(p.dados.placar, [1, 0]);
});

test('toupeiras-festa: no mesmo buraco vale quem martelou antes, sem favorecer o Jogador 1', () => {
  let p = quieta(vs(2)); sobe(p, 0, 'comum'); aoLado(p, 0, 0); aoLado(p, 1, 0, -1.6);
  toca(p, 1); passo(p, DT); toca(p, 0); roda(p, 0.4); assert.deepEqual(p.dados.placar, [0, 1]);
  p = quieta(vs(2)); sobe(p, 0, 'comum'); aoLado(p, 0, 0, 1.9); aoLado(p, 1, 0, -1.6);
  toca(p, 0); toca(p, 1); roda(p, 0.4); assert.deepEqual(p.dados.placar, [0, 1], 'no mesmo quadro leva o mais perto');
});

test('toupeiras-festa: errar o golpe demora mais para martelar de novo, e apertar sem parar nao rende', () => {
  const p = quieta(vs(2)); aoLado(p, 0, 0); golpeia(p, 0); const errou = p.dados.cd[0];
  roda(p, 1.5); sobe(p, 0, 'comum'); aoLado(p, 0, 0); golpeia(p, 0);
  assert.ok(errou > p.dados.cd[0] + 0.2, `${errou} > ${p.dados.cd[0]}`);
});

test('toupeiras-festa: o ritmo acelera ate o fim', () => {
  const a = ritmo(0, 4), b = ritmo(TEMPO, 4);
  assert.ok(b.espera < a.espera * 0.6); assert.ok(b.fica < a.fica);
  assert.ok(ritmo(0, 4).espera < ritmo(0, 2).espera, 'mais gente, mais toupeiras');
});

test('toupeiras-festa: as toupeiras nascem em buracos livres e os tres tipos aparecem', () => {
  const p = partidaCom(jogo, undefined, vs(4)), vistos = new Set();
  for (let k = 0; k < (TEMPO - 1) * 60; k++) {
    passo(p, DT); const bs = p.dados.toupeiras.map(t => t.b); assert.equal(new Set(bs).size, bs.length);
    p.dados.toupeiras.forEach(t => vistos.add(t.tipo));
    if (p.t < 3) assert.ok(p.dados.toupeiras.every(t => t.tipo === 'comum'), 'comeca so com as comuns');
  }
  assert.deepEqual([...vistos].sort(), ['capacete', 'comum', 'dourada']);
});

test('toupeiras-festa: em times o ponto vai para o time', () => {
  const p = quieta(times); sobe(p, 0, 'dourada'); aoLado(p, 3, 0); golpeia(p, 3); assert.deepEqual(p.dados.placar, [0, 3]);
  sobe(p, 1, 'comum'); aoLado(p, 2, 1); golpeia(p, 2); assert.deepEqual(p.dados.placar, [1, 3]);
});

test('toupeiras-festa: a cerca segura e a toupeira erguida nao fica debaixo do boneco', () => {
  const p = quieta(vs(2)); poe(p, 1, LX - 1, 0); p.jogadores[1].vx = 30; roda(p, 0.5); assert.ok(p.jogadores[1].x <= LX);
  sobe(p, 0, 'comum'); poe(p, 0, BURACOS[0].x, BURACOS[0].z); roda(p, 0.5);
  assert.ok(Math.hypot(p.jogadores[0].x - BURACOS[0].x, p.jogadores[0].z - BURACOS[0].z) > 1.2);
});

test('toupeiras-festa: no fim vence quem tem mais pontos, igual da empate', () => {
  for (const o of COMBOS) {
    const donos = o.modo === 'times' ? 2 : o.n;
    for (let w = -1; w < donos; w++) {
      const p = partidaCom(jogo, undefined, o); if (w >= 0) p.dados.placar[w] = 4;
      roda(p, TEMPO - 0.3); assert.equal(p.fase, 'jogando'); roda(p, 0.5);
      assert.equal(p.vencedor, w); assert.match(p.dados.aviso, w < 0 ? /Empate/ : /venceu!/);
      if (w >= 0) assert.equal(p.celular[w].texto, 'Você venceu!');
    }
  }
});

test('toupeiras-festa: dedos aleatorios mantem todos no canteiro e o placar inteiro', () => {
  for (const o of COMBOS) for (const s of [3, 4]) {
    const { p, segundos } = rodada(jogo, (q, k, r) => { aleatorio(q, k, r); for (const j of q.jogadores) assert.ok(Math.abs(j.x) <= LX && Math.abs(j.z) <= LZ); }, s, o);
    assert.ok(Math.abs(segundos - TEMPO) < 0.1); assert.ok(p.dados.placar.every(v => Number.isInteger(v) && v >= 0));
  }
});

test('toupeiras-festa: fumaca em todos os modos', () => { for (const o of COMBOS) assert.equal(fumaca(jogo, o).length, 15); });

test('toupeiras-festa: a tela refaz os objetos no meio da rodada sem repetir as estrelas antigas', () => {
  const p = quieta(vs(2)); sobe(p, 0, 'dourada'); aoLado(p, 0, 0); golpeia(p, 0); const c = contexto(p);
  jogo.monta(c); jogo.desenha(c, DT, 1); assert.equal(c.pecas.saltos.length, 0);
});

test('toupeiras-festa: empate exato de distancia no mesmo quadro nao favorece ninguem pelo numero', () => {
  const ganhou = [0, 0];
  for (let s = 0; s < 60; s++) {
    const p = quieta(vs(2)); p.rng = () => (s * 0.618034) % 1; sobe(p, 0, 'comum'); aoLado(p, 0, 0, 1.6); aoLado(p, 1, 0, -1.6); toca(p, 0); toca(p, 1); roda(p, 0.4);
    ganhou[0] += p.dados.placar[0]; ganhou[1] += p.dados.placar[1];
  }
  assert.equal(ganhou[0] + ganhou[1], 60); assert.ok(Math.min(...ganhou) > 15, String(ganhou));
});

test('toupeiras-festa: todos largam separados e fora dos buracos com 2, 3 e 4', () => {
  for (const n of [2, 3, 4]) {
    const js = partidaCom(jogo, undefined, vs(n)).jogadores;
    if (n === 3) assert.equal(js[2].x, 0, 'o terceiro fica no meio, nao no lado do Jogador 1');
    for (const j of js) for (const b of BURACOS) assert.ok(Math.hypot(j.x - b.x, j.z - b.z) > 1.5);
  }
});

test('toupeiras-festa: em qualquer buraco sobra espaco entre a toupeira e a cerca', () => {
  for (const [b, q] of BURACOS.entries()) for (const [dx, dz] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) {
    const p = quieta(vs(2)); sobe(p, b, 'comum'); poe(p, 1, b ? BURACOS[0].x : 0, BURACOS[0].z); poe(p, 0, q.x + dx, q.z + dz); passo(p, DT);
    assert.ok(Math.hypot(p.jogadores[0].x - q.x, p.jogadores[0].z - q.z) > 1.45, `buraco ${b}`);
  }
});

test('toupeiras-festa: bater na de capacete custa a recarga longa, mesmo com placar zero', () => {
  const p = quieta(vs(2)); sobe(p, 0, 'capacete'); aoLado(p, 0, 0); golpeia(p, 0); assert.ok(p.dados.cd[0] > 0.5);
});

test('toupeiras-festa: a mesma toupeira so vale uma vez, com qualquer tamanho de quadro', () => {
  const p = quieta(vs(2)); p.t = 1; const dt = 1 / 64; sobe(p, 0, 'comum'); aoLado(p, 0, 0);
  for (let k = 0; k < 200; k++) { if (k % 5 === 0) toca(p, 0); passo(p, dt); }
  assert.deepEqual(p.dados.placar, [1, 0]);
});
