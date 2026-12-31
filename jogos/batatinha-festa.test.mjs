import test from 'node:test';
import assert from 'node:assert/strict';
import { passo, entrada } from '../logica.mjs';
import { partidaCom, roda, fumaca, rodada, aleatorio, DT, sorteio } from './_teste.mjs';
import jogo, { TEMPO, LARGADA, CHEGADA, AVISO, FOLGA, VOLTA } from './batatinha-festa.mjs';

const vs = n => ({ n, modo: 'vs' }), times = { n: 4, modo: 'times' };
const COMBOS = [vs(2), vs(3), vs(4), times];
const nova = (o, s = 1) => partidaCom(jogo, sorteio(s), o);
const joga = (p, i, x, y) => entrada(p, i, { x, y, d: false, n: 0 });
const ate = (p, fase) => { for (let k = 0; k < 600 && p.dados.fase !== fase; k++) passo(p, DT); assert.equal(p.dados.fase, fase); };
const poeZ = (p, i, z) => Object.assign(p.jogadores[i], { z, vx: 0, vz: 0 });

test('batatinha-festa: contrato, textos em caixa normal e sem travessao', () => {
  assert.deepEqual(jogo.festa, { min: 2, max: 4, modos: ['vs', 'times'] });
  assert.equal(jogo.nome, 'Batatinha frita 1, 2, 3');
  assert.equal(jogo.duracao, TEMPO);
  const todos = [jogo.nome, jogo.dica];
  for (const o of COMBOS) {
    const p = nova(o); todos.push(p.dados.aviso, ...p.celular.map(c => c.texto));
    for (const f of ['aviso', 'olha', 'corre']) { ate(p, f); passo(p, DT); todos.push(p.dados.aviso, ...p.celular.map(c => c.texto)); }
    poeZ(p, 0, CHEGADA - 0.1); passo(p, DT); todos.push(p.dados.aviso, ...p.celular.map(c => c.texto));
  }
  for (const t of todos) assert.doesNotMatch(t, /[–—]|[A-ZÀ-Ý]{3,}|undefined|NaN/u, t);
});

test('batatinha-festa: todos largam na mesma linha, separados', () => {
  for (const o of COMBOS) {
    const p = nova(o);
    p.jogadores.forEach((a, i) => { assert.equal(a.z, LARGADA); p.jogadores.forEach((b, k) => { if (k > i) assert.ok(Math.abs(a.x - b.x) > 2); }); });
    assert.equal(p.dados.fase, 'corre', 'comeca de costas');
  }
});

test('batatinha-festa: o tempo de costas varia, e toda virada vem depois de um aviso inteiro', () => {
  const p = nova(vs(2)), tempos = [];
  let fase = 'corre', desde = 0;
  for (let t = 0; t < 40; t += DT) {
    passo(p, DT);
    if (p.dados.fase === fase) continue;
    if (fase === 'aviso') { assert.equal(p.dados.fase, 'olha'); assert.ok(t - desde >= AVISO - 0.05, 'aviso curto: ' + (t - desde)); }
    if (fase === 'corre') { assert.equal(p.dados.fase, 'aviso'); if (tempos.push(t - desde) > 1) assert.ok(t - desde >= 0.7); }
    fase = p.dados.fase; desde = t;
  }
  assert.ok(AVISO >= 0.6 && FOLGA >= 0.3, 'da tempo de reagir');
  assert.ok(Math.max(...tempos) - Math.min(...tempos) > 0.5, 'varia: ' + tempos);
});

test('batatinha-festa: quem corre quando ela olha volta um trecho, uma vez por olhada, e segue na corrida', () => {
  const p = nova(vs(2)); poeZ(p, 0, 0); poeZ(p, 1, 0);
  ate(p, 'olha'); poeZ(p, 0, 0);
  joga(p, 0, 0, -1);
  roda(p, FOLGA + 0.1);
  assert.equal(p.dados.pegos[0], 1);
  assert.equal(p.celular[0].vibra, 1);
  ate(p, 'corre');
  assert.equal(p.dados.pegos[0], 1, 'uma vez por olhada');
  assert.ok(p.jogadores[0].z > VOLTA - 1 && p.jogadores[0].z <= VOLTA + 0.5, 'voltou o trecho: ' + p.jogadores[0].z);
  assert.equal(p.jogadores[1].z, 0, 'quem ficou parado nao volta');
  assert.ok(p.jogadores[0].vivo);
  const z = p.jogadores[0].z; roda(p, 0.5);
  assert.ok(p.jogadores[0].z < z - 0.3, 'volta a correr');
});

test('batatinha-festa: nunca volta para tras da largada', () => {
  const p = nova(vs(2)); ate(p, 'olha'); joga(p, 0, 0, -1); ate(p, 'corre');
  assert.equal(p.dados.pegos[0], 1);
  assert.ok(p.jogadores[0].z <= LARGADA + 0.01);
});

test('batatinha-festa: quem solta dentro da folga nao e pego e o boneco para logo', () => {
  const p = nova(vs(2)); joga(p, 0, 0, -1);
  ate(p, 'olha'); roda(p, FOLGA - 0.1);
  joga(p, 0, 0, 0); roda(p, 0.3);
  assert.equal(p.dados.pegos[0], 0);
  assert.ok(Math.hypot(p.jogadores[0].vx, p.jogadores[0].vz) < 0.3, 'parou');
});

test('batatinha-festa: parado e empurrado por outro nao paga', () => {
  const p = nova(vs(2)); ate(p, 'olha'); roda(p, FOLGA + 0.1);
  p.jogadores[1].vx = 4; passo(p, DT); roda(p, 0.2);
  assert.equal(p.dados.pegos[1], 0);
});

test('batatinha-festa: primeiro a cruzar vence, em vs e em times', () => {
  for (const o of COMBOS) for (let w = 0; w < o.n; w++) {
    const p = nova(o); poeZ(p, w, CHEGADA + 0.02); joga(p, w, 0, -1); roda(p, 0.3);
    assert.equal(p.fase, 'resultado');
    assert.equal(p.vencedor, o.modo === 'times' ? w % 2 : w);
    assert.match(p.celular[w].texto, /Você venceu|Seu time venceu/);
  }
});

test('batatinha-festa: no limite vence o mais adiantado; todos juntos da empate', () => {
  let p = nova(vs(3)); poeZ(p, 2, 1); roda(p, TEMPO - 0.3); assert.equal(p.fase, 'jogando');
  roda(p, 0.5); assert.equal(p.vencedor, 2);
  p = nova(times); poeZ(p, 3, 1); roda(p, TEMPO + 0.1); assert.equal(p.vencedor, 1);
  p = nova(vs(4)); roda(p, TEMPO + 0.1); assert.equal(p.vencedor, -1); assert.equal(p.dados.aviso, 'Empate!');
});

test('batatinha-festa: quem respeita a vigia cruza entre 12 e 35 s, e ganha de quem nunca para', () => {
  for (let s = 1; s <= 8; s++) {
    const p = nova(vs(2), s); let t = 0;
    for (; p.fase === 'jogando' && t < 60; t += DT) { joga(p, 0, 0, p.dados.fase === 'corre' ? -1 : 0); joga(p, 1, 0, -1); passo(p, DT); }
    assert.equal(p.vencedor, 0, 'semente ' + s);
    assert.ok(t > 12 && t < 35, 'durou ' + t);
  }
});

test('batatinha-festa: placar em porcentagem do caminho', () => {
  const p = nova(vs(2)); poeZ(p, 0, (LARGADA + CHEGADA) / 2); passo(p, DT);
  assert.deepEqual(p.dados.placar, [50, 0]);
  const q = nova(times); poeZ(q, 3, (LARGADA + CHEGADA) / 2); passo(q, DT);
  assert.deepEqual(q.dados.placar, [0, 50]);
});

test('batatinha-festa: dedos aleatorios e fumaca com 2, 3, 4 e times', () => {
  for (const o of COMBOS) { rodada(jogo, aleatorio, 3, o); assert.equal(fumaca(jogo, o).length, 15); }
});

test('batatinha-festa: ninguem pisa nos canteiros dos lados', () => {
  const p = nova(vs(2)); for (const [i, x] of [[0, -1], [1, 1]]) joga(p, i, x, 0);
  roda(p, 1.9); p.jogadores[0].x = -8; passo(p, DT);
  for (const j of p.jogadores) assert.ok(Math.abs(j.x) <= 6.7, 'x ' + j.x);
});

test('batatinha-festa: no gelo (modificador ou item) ninguem corre mais do que no chao comum', () => {
  const anda = prepara => { const p = nova(vs(2)); prepara(p); joga(p, 0, 0, -1); roda(p, 2); return LARGADA - p.jogadores[0].z; };
  const comum = anda(() => {});
  assert.ok(comum > 2, 'anda ' + comum);
  assert.ok(anda(p => { p.mod = { id: 'gelo', atrito: 0.55 }; }) <= comum, 'modificador');
  assert.ok(anda(p => { p.jogadores[0].liso = 5; }) <= comum, 'item');
});
