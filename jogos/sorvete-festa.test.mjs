import test from 'node:test';
import assert from 'node:assert/strict';
import { passo, entrada } from '../logica.mjs';
import { partidaCom, roda, fumaca, rodada, aleatorio, sorteio, DT } from './_teste.mjs';
import jogo, { TEMPO, MAXIMO, LX, LZ, INCLINA, topoDe } from './sorvete-festa.mjs';

const vs = n => ({ n, modo: 'vs' }), times = { n: 4, modo: 'times' }, COMBOS = [vs(2), vs(3), vs(4), times];
const poe = (p, i, x, z) => Object.assign(p.jogadores[i], { x, z, vx: 0, vz: 0 });
const torre = h => Array(h).fill(0);
// Partida sem bolas novas, com as torres dadas.
function cena(alturas, o = vs(alturas.length)) {
  const p = partidaCom(jogo, sorteio(1), o);
  p.dados.proxima = 999; p.dados.bolas = []; p.dados.torres = alturas.map(torre);
  p.jogadores.forEach((_, i) => poe(p, i, -7.5 + 5 * i, 0));
  passo(p, DT);
  return p;
}
const altura = (p, i) => p.dados.torres[i].length;
// J1 anda com o joystick em x por "seg" segundos; o J2 fica parado no canto.
const anda = (p, x, seg) => { entrada(p, 0, { x, y: 0, d: false }); roda(p, seg); };

test('sorvete-festa: contrato da festa, tempo de 20 a 50 s', () => {
  assert.equal(jogo.id, 'sorvete-festa'); assert.equal(jogo.nome, 'Torre de sorvete');
  assert.deepEqual(jogo.festa, { min: 2, max: 4, modos: ['vs', 'times'] });
  assert.equal(jogo.duracao, TEMPO); assert.ok(TEMPO >= 20 && TEMPO <= 50);
});

test('sorvete-festa: bola boa que cai em cima vai para o topo; bola longe se perde no chao', () => {
  const p = cena([2, 0]);
  p.dados.bolas = [{ x: -7.5, z: 0, y: topoDe(2) + 0.2, tipo: 3 }, { x: 4, z: 3, y: 0.5, tipo: 1 }];
  roda(p, 0.5);
  assert.deepEqual(p.dados.torres[0], [0, 0, 3]); assert.equal(altura(p, 1), 0);
  assert.equal(p.dados.bolas.length, 0); assert.deepEqual(p.dados.placar, [3, 0]);
});

test('sorvete-festa: bola disputada vai para quem esta mais perto', () => {
  const p = cena([0, 0]); poe(p, 0, 0, 0); poe(p, 1, 1.7, 0);
  p.dados.bolas = [{ x: 1.1, z: 0, y: topoDe(0), tipo: 1 }]; passo(p, DT);
  assert.deepEqual(p.dados.placar, [0, 1]);
});

test('sorvete-festa: bola estragada derruba 2, sem ficar negativo', () => {
  const p = cena([5, 1]);
  p.dados.bolas = [{ x: -7.5, z: 0, y: topoDe(5), tipo: -1 }, { x: -2.5, z: 0, y: topoDe(1), tipo: -1 }];
  roda(p, 0.1);
  assert.deepEqual(p.dados.placar, [3, 0]); assert.equal(p.celular[0].vibra, 1);
});

test('sorvete-festa: a torre tem teto', () => {
  const p = cena([MAXIMO, 0]); p.dados.bolas = [{ x: -7.5, z: 0, y: topoDe(MAXIMO), tipo: 1 }]; roda(p, 0.3);
  assert.equal(altura(p, 0), MAXIMO);
});

test('sorvete-festa: acelerar inclina a pilha para tras e parado ela volta ao prumo', () => {
  const p = cena([5, 0]); anda(p, 0.5, 0.25);
  assert.ok(p.dados.inclina[0].x < -0.03, 'inclina contra o movimento');
  anda(p, 0, 6);
  assert.ok(Math.abs(p.dados.inclina[0].x) < 0.03, 'voltou: ' + p.dados.inclina[0].x); assert.equal(altura(p, 0), 5);
});

test('sorvete-festa: vai e vem brusco derruba as bolas de cima da torre alta; a torre baixa aguenta', () => {
  const vaivem = (h, seg = 0.7) => { const p = cena([h, 0]); poe(p, 0, 0, -3); for (let k = 0; k < 4; k++) anda(p, k % 2 ? -1 : 1, seg); return altura(p, 0); };
  for (const seg of [0.5, 0.6, 0.9]) assert.ok(vaivem(9, seg) < 9, 'qualquer ritmo brusco derruba: ' + seg);
  assert.ok(vaivem(9) < 9, 'torre de 9 perde bolas'); assert.ok(vaivem(9) > 0, 'nunca perde tudo de uma vez');
  assert.equal(vaivem(2), 2);
});

test('sorvete-festa: andar com calma leva a torre alta inteira', () => {
  const p = cena([9, 0]);
  for (let x = 0.1; x <= 0.6; x += 0.1) anda(p, x, 0.25);
  anda(p, 0.6, 1); for (let x = 0.5; x >= 0; x -= 0.1) anda(p, x, 0.25);
  assert.equal(altura(p, 0), 9); assert.ok(p.jogadores[0].x > -3, 'atravessou a praca');
});

test('sorvete-festa: empurrar um rival derruba a torre alta dele, e quem tem torre baixa nao perde nada', () => {
  const p = cena([2, 9]); poe(p, 0, -2, 0); poe(p, 1, 0, 0);
  entrada(p, 0, { x: 1, y: 0, d: false, n: 0 }); entrada(p, 0, { x: 1, y: 0, d: true, n: 1 }); roda(p, 0.2);
  entrada(p, 0, { x: 0, y: 0, d: false, n: 1 }); roda(p, 1);
  assert.ok(altura(p, 1) < 9, 'o rival perdeu: ' + altura(p, 1)); assert.equal(altura(p, 0), 2);
});

test('sorvete-festa: ninguem sai da praca', () => {
  const p = cena([0, 0]); entrada(p, 0, { x: -1, y: -1, d: false }); entrada(p, 1, { x: 1, y: 1, d: false }); roda(p, 4);
  for (const j of p.jogadores) assert.ok(Math.abs(j.x) <= LX && Math.abs(j.z) <= LZ);
});

test('sorvete-festa: caem bolas boas em maioria e estragadas de vez em quando, dentro da praca', () => {
  const p = partidaCom(jogo, sorteio(4), vs(4)), vistas = new Set();
  for (let q = 0; q < 38 * 60; q++) { passo(p, DT); p.dados.bolas.forEach(b => vistas.add(b)); }
  const ruins = [...vistas].filter(b => b.tipo < 0).length;
  assert.ok(vistas.size > 45, 'bolas: ' + vistas.size); assert.ok(ruins > 5 && ruins < vistas.size / 3, 'ruins: ' + ruins);
  for (const b of vistas) assert.ok(Math.abs(b.x) <= LX && Math.abs(b.z) <= LZ);
});

test('sorvete-festa: so acaba no tempo, vence a torre mais alta e empate da -1', () => {
  for (const n of [2, 3, 4]) for (let w = 0; w < n; w++) {
    const p = cena(Array.from({ length: n }, (_, i) => (i === w ? 5 : 3)));
    roda(p, TEMPO - 0.5); assert.equal(p.fase, 'jogando'); roda(p, 0.6);
    assert.equal(p.vencedor, w); assert.match(p.dados.aviso, /venceu/);
  }
  const p = cena([4, 2, 4]); roda(p, TEMPO + 0.1); assert.equal(p.vencedor, -1);
});

// Robos iguais: cada um vai a bola boa mais perto, a 3/4 do joystick, e desvia das estragadas.
function robos(p) {
  p.jogadores.forEach((j, i) => {
    const perto = (o, a) => Math.hypot(o.x - a.x, o.z - a.z), livres = p.dados.bolas.filter(o => o.tipo >= 0), b = livres.sort((a, c) => perto(a, j) - perto(c, j))[0];
    const ruim = p.dados.bolas.find(o => o.tipo < 0 && perto(o, j) < 2);
    let dx = b ? b.x - j.x : 0, dz = b ? b.z - j.z : 0;
    if (ruim) { dx = j.x - ruim.x || 1; dz = j.z - ruim.z; }
    const m = Math.max(ruim ? 0.1 : 1.5, Math.hypot(dx, dz)) / 0.75; entrada(p, i, { x: dx / m, y: dz / m, d: false });
  });
}
test('sorvete-festa: entre robos iguais o empate e raro e o teto quase nunca decide', t => {
  for (const n of [2, 4]) {
    let empates = 0, tetos = 0;
    for (let s = 1; s <= 60; s++) {
      const p = partidaCom(jogo, sorteio(s), vs(n));
      while (p.fase === 'jogando') { robos(p); passo(p, DT); }
      if (p.vencedor === -1) empates++;
      if (p.dados.torres.some(x => x.length >= MAXIMO)) tetos++;
    }
    t.diagnostic(`n ${n}: ${empates} empates e ${tetos} no teto em 60`);
    assert.ok(empates <= 9, `n ${n}: ${empates} empates`); assert.ok(tetos <= 3, `n ${n}: ${tetos} no teto`);
  }
});

test('sorvete-festa: mesmo a torre mais alta tem pelo menos 1 s para fugir de uma bola que nasce em cima', () => {
  for (const h of [0, 6, MAXIMO]) {
    const p = cena([h, 0]); p.dados.proxima = 0; passo(p, DT);
    const b = p.dados.bolas[0]; Object.assign(b, { x: -7.5, z: 0, tipo: -1 }); roda(p, 1);
    assert.equal(p.dados.bolas[0], b, 'altura ' + h);
  }
});

test('sorvete-festa: no fim da rodada ninguem escorrega para fora da praca', () => {
  const p = cena([0, 0]); poe(p, 0, -LX + 0.6, 0); p.t = TEMPO - DT / 2; p.jogadores[0].vx = -16;
  passo(p, DT); roda(p, 1); assert.ok(p.jogadores[0].x > -LX - 0.3, 'x ' + p.jogadores[0].x);
});

test('sorvete-festa: em times soma as torres da dupla e devolve o time', () => {
  for (const [alturas, v, pontos] of [[[5, 1, 1, 3], 0, [1, 0, 1, 0]], [[5, 4, 0, 4], 1, [0, 1, 0, 1]], [[3, 2, 1, 2], -1, [0, 0, 0, 0]]]) {
    const p = cena(alturas, times); assert.deepEqual(p.dados.placar, [alturas[0] + alturas[2], alturas[1] + alturas[3]]);
    roda(p, TEMPO + 0.1); assert.equal(p.vencedor, v); assert.deepEqual(p.jogadores.map(j => j.pontos), pontos);
  }
});

test('sorvete-festa: quem joga vence quem fica parado (pouca sorte)', () => {
  let v = 0;
  for (let s = 1; s <= 20; s++) {
    const p = partidaCom(jogo, sorteio(s), vs(2));
    for (let q = 0; q < TEMPO * 60 + 5 && p.fase === 'jogando'; q++) {
      const j = p.jogadores[0], b = p.dados.bolas.filter(o => o.tipo >= 0).sort((a, c) => Math.hypot(a.x - j.x, a.z - j.z) - Math.hypot(c.x - j.x, c.z - j.z))[0];
      const dx = b ? b.x - j.x : 0, dz = b ? b.z - j.z : 0, m = Math.max(1.5, Math.hypot(dx, dz)) / 0.55;
      entrada(p, 0, { x: dx / m, y: dz / m, d: false }); passo(p, DT);
    }
    if (p.vencedor === 0) v++;
  }
  assert.ok(v >= 18, 'venceu ' + v + ' de 20');
});

test('sorvete-festa: textos sem travessao, sem caixa alta crua e sem lixo', () => {
  const todos = [jogo.nome, jogo.dica, jogo.controle.a];
  for (const o of COMBOS) rodada(jogo, (p, q, r) => { aleatorio(p, q, r); todos.push(p.dados.aviso, ...p.celular.map(c => c.texto ?? '')); }, 3, o);
  for (const t of new Set(todos)) assert.doesNotMatch(t, /[–—]|[A-ZÀ-Ý]{3,}|_|undefined|NaN/u, t);
});

test('sorvete-festa: fumaca em todos os modos, sempre ate o tempo e com inclinacao finita', () => {
  for (const o of COMBOS) {
    assert.equal(fumaca(jogo, o).length, 15);
    const { p, segundos } = rodada(jogo, aleatorio, 5, o);
    assert.ok(Math.abs(segundos - TEMPO) < 0.1);
    for (const l of p.dados.inclina) assert.ok(Math.hypot(l.x, l.z) <= INCLINA);
  }
});
