import test from 'node:test';
import assert from 'node:assert/strict';
import { passo, entrada } from '../logica.mjs';
import { partidaCom, roda, fumaca, rodada, aleatorio, contexto, DT } from './_teste.mjs';
import jogo, { TEMPO, LX, LZ, R_CARRO, T_PAR, RECARGA } from './bate-bate-festa.mjs';

const vs = n => ({ n, modo: 'vs' }), times = { n: 4, modo: 'times' };
const COMBOS = [vs(2), vs(3), vs(4), times];
const LESTE = Math.PI / 2, OESTE = -Math.PI / 2, NORTE = Math.PI;       // ang = atan2(x, z): 0 olha para a camera
const poe = (p, i, x, z, ang, vx = 0, vz = 0) => { Object.assign(p.jogadores[i], { x, z, vx, vz }); p.dados.ang[i] = ang; p.dados.giro[i] = 0; };
const anda = (p, i, x, y) => entrada(p, i, { x, y, d: false, n: p.jogadores[i].n ?? 0 });
const toca = (p, i) => { const j = p.jogadores[i], n = j.n ?? 0; entrada(p, i, { x: 0, y: 0, d: false, n }); entrada(p, i, { x: 0, y: 0, d: true, n: n + 1 }); };
const longe = p => p.jogadores.forEach((_, i) => { if (i > 1) poe(p, i, i === 2 ? -9 : 9, 5, 0); });
// J1 corre para a direita e acerta J2, parado e virado para "ang".
function bate(p, vel, ang = NORTE, a = 0, b = 1) {
  poe(p, a, -R_CARRO * 2 - 0.05, 0, LESTE, vel); poe(p, b, 0, 0, ang);
  for (let k = 0; k < 12; k++) passo(p, DT);
}

test('bate-bate-festa: contrato da festa e textos limpos', () => {
  assert.equal(jogo.id, 'bate-bate-festa'); assert.equal(jogo.nome, 'Carrinho bate-bate');
  assert.deepEqual(jogo.festa, { min: 2, max: 4, modos: ['vs', 'times'] });
  assert.ok(TEMPO >= 20 && TEMPO <= 50); assert.equal(jogo.duracao, TEMPO);
  const todos = [jogo.nome, jogo.dica, jogo.controle.a];
  for (const o of COMBOS) {
    const p = partidaCom(jogo, undefined, o);
    todos.push(p.dados.aviso, ...p.celular.map(c => c.texto));
    p.dados.placar[0] = 3; roda(p, TEMPO + 0.2);
    todos.push(p.dados.aviso, ...p.celular.map(c => c.texto));
  }
  for (const t of todos) assert.doesNotMatch(t, /[–—]|\p{Extended_Pictographic}|[A-ZÀ-Ý]{3,}|\bundefined\b|\bNaN\b/u, t);
});

test('bate-bate-festa: carrinhos largam separados e parados ninguem pontua', () => {
  for (const o of COMBOS) {
    const p = partidaCom(jogo, undefined, o), js = p.jogadores;
    assert.equal(p.dados.placar.length, o.modo === 'times' ? 2 : o.n);
    for (let a = 0; a < js.length; a++) for (let b = a + 1; b < js.length; b++) assert.ok(Math.hypot(js[a].x - js[b].x, js[a].z - js[b].z) > 5);
    roda(p, 2);
    assert.ok(p.dados.placar.every(v => v === 0));
  }
});

test('bate-bate-festa: tem inercia (vira aos poucos e continua andando ao soltar)', () => {
  const p = partidaCom(jogo, undefined, vs(2)), j = p.jogadores[0];
  poe(p, 0, -6, 0, NORTE); poe(p, 1, 9, 5, 0);
  anda(p, 0, 1, 0); passo(p, DT);
  assert.ok(Math.abs(p.dados.ang[0] - LESTE) > 1, 'nao vira de uma vez');
  roda(p, 1);
  assert.ok(Math.abs(p.dados.ang[0] - LESTE) < 0.1, 'virou para o joystick'); assert.ok(j.vx > 4);
  anda(p, 0, 0, 0); roda(p, 0.3);
  assert.ok(j.vx > 2, 'desliza depois de soltar');
});

test('bate-bate-festa: o arranque sai para onde o carrinho aponta, depois de uma antecipacao, e tem recarga', () => {
  const p = partidaCom(jogo, undefined, vs(2)), j = p.jogadores[0];
  poe(p, 0, -8, 0, LESTE); poe(p, 1, 9, 5, 0);
  toca(p, 0); passo(p, DT);
  assert.ok(j.vx < 1, 'primeiro arma'); roda(p, 0.2);
  assert.ok(j.vx > 8, 'arrancou: ' + j.vx);
  roda(p, 0.5); let v = j.vx; toca(p, 0); roda(p, 0.2);
  assert.ok(j.vx < v, 'recarregando');
  poe(p, 0, -8, 0, LESTE); roda(p, RECARGA); toca(p, 0); roda(p, 0.2);
  assert.ok(j.vx > 8, 'recarregou');
});

test('bate-bate-festa: de frente na lateral ou na traseira vale 1, 2 ou 3 pela forca', () => {
  for (const [vel, pontos] of [[5, 1], [9, 2], [14, 3]]) for (const ang of [NORTE, 0, LESTE]) {
    const p = partidaCom(jogo, undefined, vs(2)); bate(p, vel, ang);
    assert.deepEqual(p.dados.placar, [pontos, 0], `vel ${vel} ang ${ang}`);
    assert.ok(p.jogadores[1].vx > 1, 'o atingido e jogado longe');
    assert.equal(p.celular[1].vibra, 1);
    assert.ok(p.eventos.includes('moeda'));
  }
});

test('bate-bate-festa: devagar, frente com frente ou de costas nao vale', () => {
  let p = partidaCom(jogo, undefined, vs(2)); bate(p, 2.5); assert.deepEqual(p.dados.placar, [0, 0], 'devagar');
  p = partidaCom(jogo, undefined, vs(2)); bate(p, 12, OESTE); assert.deepEqual(p.dados.placar, [0, 0], 'frente com frente');
  p = partidaCom(jogo, undefined, vs(2));
  poe(p, 0, -R_CARRO * 2 - 0.05, 0, OESTE, 12); poe(p, 1, 0, 0, NORTE); roda(p, 0.2);
  assert.deepEqual(p.dados.placar, [0, 0], 'de re');
});

test('bate-bate-festa: o mesmo par so conta de novo depois do intervalo, outro par conta na hora', () => {
  const p = partidaCom(jogo, undefined, vs(3)); longe(p);
  bate(p, 5); bate(p, 5); assert.deepEqual(p.dados.placar, [1, 0, 0]);
  poe(p, 1, 9, -5, 0); bate(p, 5, NORTE, 0, 2); assert.deepEqual(p.dados.placar, [2, 0, 0]);
  poe(p, 2, -9, 5, 0); poe(p, 0, 9, 5, 0); roda(p, T_PAR); bate(p, 5); assert.deepEqual(p.dados.placar, [3, 0, 0]);
});

test('bate-bate-festa: em times o parceiro nao vale ponto e o ponto vai para o time', () => {
  const p = partidaCom(jogo, undefined, times), fora = () => p.jogadores.forEach((_, i) => poe(p, i, i < 2 ? -9 : 9, i % 2 ? 5 : -5, 0));
  fora(); bate(p, 9, NORTE, 0, 2); assert.deepEqual(p.dados.placar, [0, 0]);
  fora(); bate(p, 9, NORTE, 3, 0); assert.deepEqual(p.dados.placar, [0, 2]);
});

test('bate-bate-festa: a borda de borracha devolve o carrinho e ninguem sai da pista', () => {
  const p = partidaCom(jogo, undefined, vs(2)), j = p.jogadores[0];
  poe(p, 1, -8, 0, 0); poe(p, 0, LX - R_CARRO - 0.1, 0, LESTE, 14); roda(p, 0.1);
  assert.ok(j.vx < -5, 'quica'); assert.ok(p.dados.fx.some(f => f.tipo === 'borda'));
  poe(p, 0, LX - 2.5, LZ - 2.5, 0, 20, 20); roda(p, 0.3);
  assert.ok(Math.abs(j.x) <= LX - R_CARRO + 1e-6 && Math.abs(j.z) <= LZ - R_CARRO + 1e-6);
});

test('bate-bate-festa: no fim vence quem tem mais pontos, igual da empate', () => {
  for (const o of COMBOS) {
    const donos = o.modo === 'times' ? 2 : o.n;
    for (let w = -1; w < donos; w++) {
      const p = partidaCom(jogo, undefined, o); if (w >= 0) p.dados.placar[w] = 4;
      roda(p, TEMPO - 0.3); assert.equal(p.fase, 'jogando'); roda(p, 0.5);
      assert.equal(p.vencedor, w); assert.equal(p.fase, 'resultado');
      assert.match(p.dados.aviso, w < 0 ? /Empate/ : /venceu!/);
      if (w >= 0) assert.equal(p.celular[w].texto, 'Você venceu!');
    }
  }
});

test('bate-bate-festa: dedos aleatorios nao tiram ninguem da pista', () => {
  for (const o of COMBOS) for (const s of [3, 4]) {
    const { p, segundos } = rodada(jogo, (q, k, r) => { aleatorio(q, k, r); for (const j of q.jogadores) assert.ok(Math.abs(j.x) <= LX && Math.abs(j.z) <= LZ); }, s, o);
    assert.ok(Math.abs(segundos - TEMPO) < 0.1); assert.ok(p.dados.placar.every(Number.isInteger));
  }
});

test('bate-bate-festa: fumaca em todos os modos', () => { for (const o of COMBOS) assert.equal(fumaca(jogo, o).length, 15); });

test('bate-bate-festa: a explicacao mostra o joystick (sem semMovimento) e o motor nao empurra o carrinho por conta propria', () => {
  assert.ok(!jogo.semMovimento); assert.ok(jogo.semCarta.includes('turbo'), 'turbo multiplica a aceleracao do motor, que aqui e zero');
  const p = partidaCom(jogo, undefined, vs(2)); poe(p, 0, 0, 0, NORTE); anda(p, 0, 1, 0); passo(p, DT);
  assert.ok(Math.abs(p.jogadores[0].vx) < 0.1);
});

test('bate-bate-festa: rodadas especiais e o item turbo valem, sem disparar a velocidade', () => {
  const corre = (mod, turboItem = 0) => { const p = partidaCom(jogo, undefined, vs(2)); p.mod = mod; p.jogadores[0].turboItem = turboItem; poe(p, 0, 0, 0, LESTE); poe(p, 1, -9, -5, 0); anda(p, 0, 1, 0); roda(p, 0.6); return p.jogadores[0].vx; };
  const normal = corre(null);
  assert.ok(corre({ inverte: true }) < 0, 'espelho'); assert.ok(corre({ acel: 1.7 }) > normal * 1.4, 'foguete'); assert.ok(corre(null, 4) > normal * 1.2, 'turbo');
  const p = partidaCom(jogo, undefined, vs(2)); p.mod = { atrito: 0.55 }; poe(p, 0, 0, 0, LESTE, 5); poe(p, 1, -9, -5, 0); roda(p, 0.5);
  assert.ok(p.jogadores[0].vx < 5, 'no gelo desliza mais, mas nunca ganha velocidade sozinho');
});

test('bate-bate-festa: a tela refaz os objetos no meio da rodada sem repetir as estrelas antigas', () => {
  const p = partidaCom(jogo, undefined, vs(2)); bate(p, 14); const c = contexto(p);
  jogo.monta(c); jogo.desenha(c, DT, 1); assert.equal(c.pecas.saltos.length, 0);
});

test('bate-bate-festa: a mesma batida gira a vitima para o mesmo lado, seja quem for o numero do atacante', () => {
  const giro = (a, b) => { const p = partidaCom(jogo, undefined, vs(2)); bate(p, 6, NORTE, a, b); assert.equal(p.dados.placar[a], 1); return p.dados.giro[b]; };
  assert.equal(Math.sign(giro(0, 1)), Math.sign(giro(1, 0)));
});

test('bate-bate-festa: frente com frente nao gasta o intervalo da batida boa que vem logo depois', () => {
  const p = partidaCom(jogo, undefined, vs(2)); bate(p, 9, OESTE); bate(p, 5); assert.deepEqual(p.dados.placar, [1, 0]);
});

test('bate-bate-festa: no gelo a velocidade de cruzeiro nao dobra', () => {
  const p = partidaCom(jogo, undefined, vs(2)); p.mod = { atrito: 0.55 }; poe(p, 1, -9, -5, 0); anda(p, 0, 1, 0);
  for (let k = 0; k < 360; k++) { p.jogadores[0].x = p.jogadores[0].z = 0; passo(p, DT); }
  assert.ok(p.jogadores[0].vx < 11, 'vx ' + p.jogadores[0].vx);
});
