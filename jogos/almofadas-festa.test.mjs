import test from 'node:test';
import assert from 'node:assert/strict';
import { passo, entrada, RAIO } from '../logica.mjs';
import { partidaCom, roda, fumaca, rodada, aleatorio, DT } from './_teste.mjs';
import jogo, { TEMPO, PENAS, CAMAS } from './almofadas-festa.mjs';

const vs = n => ({ n, modo: 'vs' }), times = { n: 4, modo: 'times' };
const COMBOS = [vs(2), vs(3), vs(4), times];
const nova = o => partidaCom(jogo, undefined, o);
const poe = (p, i, x, z) => Object.assign(p.jogadores[i], { x, z, vx: 0, vz: 0 });
const manda = (p, i, d, x = 0, y = 0) => { const j = p.jogadores[i]; entrada(p, i, { x, y, d: false, n: j.n ?? 0 }); if (d) entrada(p, i, { x, y, d: true, n: (j.n ?? 0) + 1 }); };
// J1 no meio e o alvo k logo a direita; os outros longe
function frente(p, k = 1, dist = 2) {
  p.jogadores.forEach((_, i) => poe(p, i, -4 + i * 2.5, 6));
  poe(p, 0, 0, 0); poe(p, k, dist, 0);
}
// segura o A por "seg" segundos, solta e espera o golpe passar
function golpe(p, i, seg = 0) { manda(p, i, true); roda(p, seg); manda(p, i, false); roda(p, 0.4); }

test('almofadas-festa: contrato, textos em caixa normal e sem travessao', () => {
  assert.deepEqual(jogo.festa, { min: 2, max: 4, modos: ['vs', 'times'] });
  assert.equal(jogo.nome, 'Guerra de almofadas');
  assert.equal(jogo.duracao, TEMPO);
  const todos = [jogo.nome, jogo.dica, jogo.controle.a];
  for (const o of COMBOS) {
    const p = nova(o); todos.push(p.dados.aviso, ...p.celular.map(c => c.texto));
    p.dados.placar[0]++; roda(p, TEMPO + 0.1); todos.push(p.dados.aviso, ...p.celular.map(c => c.texto));
  }
  for (const t of todos) assert.doesNotMatch(t, /[–—]|[A-ZÀ-Ý]{3,}|undefined|NaN/u, t);
});

test('almofadas-festa: todos largam dentro do quarto, fora das camas e longe uns dos outros', () => {
  for (const o of COMBOS) {
    const p = nova(o);
    p.jogadores.forEach((a, i) => {
      for (const c of CAMAS) assert.ok(Math.abs(a.x - c.x) > c.lx + RAIO || Math.abs(a.z - c.z) > c.lz + RAIO, 'fora da cama');
      p.jogadores.forEach((b, k) => { if (k > i) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 4); });
    });
  }
});

test('almofadas-festa: acerto passa 1 pena do acertado para quem bateu, empurra e vibra', () => {
  const p = nova(vs(3)), d = p.dados;
  frente(p);
  golpe(p, 0);
  assert.deepEqual(d.placar, [PENAS + 1, PENAS - 1, PENAS]);
  assert.ok(p.jogadores[1].x > 2.8, 'foi empurrado para longe: ' + p.jogadores[1].x);
  assert.equal(p.celular[1].vibra, 1);
  assert.equal(d.fx.filter(f => f.tipo === 'acerto').length, 1, 'um golpe acerta uma vez so');
});

test('almofadas-festa: o arco so pega na frente e no alcance', () => {
  const p = nova(vs(2));
  frente(p, 1, 2); manda(p, 0, false, -1, 0); passo(p, DT); poe(p, 0, 0, 0);      // de costas para o rival
  p.jogadores[0].ent.x = -1; p.jogadores[0].apertouA = 1; roda(p, 0.3);
  assert.deepEqual(p.dados.placar, [PENAS, PENAS], 'nas costas nao pega');
  const q = nova(vs(2)); frente(q, 1, 5); golpe(q, 0);
  assert.deepEqual(q.dados.placar, [PENAS, PENAS], 'longe nao pega');
});

test('almofadas-festa: segurar carrega, bate mais forte e alcanca mais longe', () => {
  const corre = seg => { const p = nova(vs(2)); frente(p); golpe(p, 0, seg); return p.jogadores[1].x; };
  assert.ok(corre(1) > corre(0) + 1.5);
  const p = nova(vs(2)); frente(p, 1, 3.1); golpe(p, 0); assert.equal(p.dados.placar[0], PENAS, 'toque curto nao chega');
  const q = nova(vs(2)); frente(q, 1, 3.1); golpe(q, 0, 1); assert.equal(q.dados.placar[0], PENAS + 1, 'carregado chega');
});

test('almofadas-festa: tem recarga entre golpes e o acertado fica um instante protegido', () => {
  const p = nova(vs(2)), golpes = () => p.dados.fx.filter(f => f.tipo === 'golpe').length;
  frente(p, 1, 6);
  for (let k = 0; k < 60; k++) { p.jogadores[0].apertouA = 1; passo(p, DT); }
  assert.ok(golpes() >= 1 && golpes() <= 2, 'em 1 s cabem no maximo 2 golpes: ' + golpes());
  const q = nova(vs(3)); frente(q); poe(q, 2, 4, 0);
  q.jogadores[0].apertouA = 1; q.jogadores[2].apertouA = 1; roda(q, 0.3);        // os dois batem no J2 juntos
  assert.equal(q.dados.placar[1], PENAS - 1, 'perde uma so');
});

test('almofadas-festa: quem ja nao tem penas nao fica negativo', () => {
  const p = nova(vs(2)); p.dados.placar[1] = 0; frente(p); golpe(p, 0);
  assert.deepEqual(p.dados.placar, [PENAS + 1, 0]);
});

test('almofadas-festa: em times nao ha fogo amigo e a pena vai para o time', () => {
  const p = nova(times); frente(p, 2); golpe(p, 0);
  assert.deepEqual(p.dados.placar, [PENAS * 2, PENAS * 2]);
  const q = nova(times); frente(q, 3); golpe(q, 0);
  assert.deepEqual(q.dados.placar, [PENAS * 2 + 1, PENAS * 2 - 1]);
});

test('almofadas-festa: a cama segura o boneco', () => {
  const p = nova(vs(2)), c = CAMAS[0];
  poe(p, 0, c.x, c.z + c.lz + 2);
  manda(p, 0, false, 0, -1); roda(p, 1.5);
  assert.ok(p.jogadores[0].z >= c.z + c.lz + RAIO - 0.05, 'nao entrou na cama: ' + p.jogadores[0].z);
});

test('almofadas-festa: no tempo vence quem tem mais penas; igual, quem acertou mais; senao empate', () => {
  for (const o of COMBOS) for (let w = 0; w < (o.modo === 'times' ? 2 : o.n); w++) {
    const p = nova(o); p.dados.placar[w] += 2;
    roda(p, TEMPO - 0.5); assert.equal(p.fase, 'jogando');
    roda(p, 0.7); assert.equal(p.vencedor, w);
    assert.match(p.celular[w].texto, /Você venceu|Seu time venceu/);
  }
  let p = nova(vs(3)); p.dados.acertos[2] = 3; roda(p, TEMPO + 0.1); assert.equal(p.vencedor, 2);
  p = nova(vs(3)); roda(p, TEMPO + 0.1); assert.equal(p.vencedor, -1); assert.equal(p.dados.aviso, 'Empate!');
});

test('almofadas-festa: dedos aleatorios acertam alguem e ninguem sai do quarto', () => {
  let acertos = 0;
  for (const o of COMBOS) for (const s of [3, 4]) {
    const { p, segundos } = rodada(jogo, aleatorio, s, o);
    assert.ok(Math.abs(segundos - TEMPO) < 0.1);
    acertos += p.dados.acertos.reduce((a, b) => a + b, 0);
    for (const j of p.jogadores) assert.ok(j.vivo && Math.abs(j.x) <= 11 - RAIO + 0.01 && Math.abs(j.z) <= 7 - RAIO + 0.01, `${j.x} ${j.z}`);
  }
  assert.ok(acertos > 10, 'acertos ' + acertos);
});

test('almofadas-festa: fumaca com 2, 3, 4 e times', () => { for (const o of COMBOS) assert.equal(fumaca(jogo, o).length, 15); });

test('almofadas-festa: congelado ou tonto por item perde a carga e nao golpeia', () => {
  for (const item of ['gelo', 'tonto']) {
    const p = nova(vs(2)); frente(p); manda(p, 0, true); roda(p, 0.8);
    assert.ok(p.dados.carga[0] > 0.9);
    p.jogadores[0][item] = 1; p.jogadores[0].ent = { x: 0, y: 0, d: false, b: false }; roda(p, 0.5);      // o motor zera o joystick de quem esta preso
    assert.equal(p.dados.carga[0], 0);
    assert.deepEqual(p.dados.placar, [PENAS, PENAS], item);
  }
});

test('almofadas-festa: golpes no mesmo quadro nao favorecem o primeiro da lista', () => {
  const p = nova(vs(3)); p.dados.placar = [0, 0, 5]; frente(p);
  p.jogadores[0].apertouA = 1; p.jogadores[1].apertouA = 1; roda(p, 0.2);
  assert.deepEqual(p.dados.placar, [1, 1, 5], 'troca de golpes simultanea e simetrica');
  const q = nova(vs(3)); frente(q); poe(q, 2, 3.7, 0);        // J3 esta mais perto do J2 do que o J1
  q.jogadores[0].apertouA = 1; q.jogadores[2].apertouA = 1; roda(q, 0.2);
  assert.deepEqual(q.dados.placar, [PENAS, PENAS - 1, PENAS + 1], 'a pena vai para quem esta mais perto');
});

test('almofadas-festa: toque no fim da recarga nao se perde', () => {
  const p = nova(vs(2)), golpes = () => p.dados.fx.filter(f => f.tipo === 'golpe').length;
  frente(p, 1, 6); p.jogadores[0].apertouA = 1; roda(p, 0.65);
  p.jogadores[0].apertouA = 1; roda(p, 0.4);
  assert.equal(golpes(), 2);
});
