// Rei do sofa: quem vence toma o trono (1 ponto); quem vence sentado nele defende (2 pontos). Vai ate 8.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALVO_REI, configura, criaPartida, elegiveis, passo, pulaPara, registra, reinicia } from './logica.mjs';

const falso = { id: 'teste-rei', nome: 'T', dica: 'x', duracao: 60, festa: { min: 2, max: 5, modos: ['vs', 'times'] }, inicia(q) { q.arena = { tipo: 'circulo', raio: 9, parede: true }; q.dados = {}; }, atualiza(q) { return q.dados.fim; } };
registra(falso);
function semente(s = 3) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
function partida(n = 3) { const p = criaPartida(semente(), { n, modo: 'vs', regra: 'rei' }); p.modificadores = false; return p; }
function rodada(p, quem, carta = {}) {
  pulaPara(p, falso); p.jogadores.forEach((j, i) => { j.oferta = null; j.embalo = 0; j.carta = carta[i] ?? null; });
  p.fase = 'jogando'; p.t = 6; p.dados.fim = quem; passo(p, 1 / 60);
}
const pontos = p => p.jogadores.map(j => j.pontos);

test('rei: tomar o trono vale 1, defender vale 2, e quem perde a disputa perde o trono', () => {
  const p = partida(); assert.equal(p.alvo, ALVO_REI); assert.equal(p.rei, -1);
  rodada(p, 1); assert.deepEqual([pontos(p), p.rei], [[0, 1, 0], 1]); assert.deepEqual(p.anuncios.find(a => a.tipo === 'trono'), { tipo: 'trono', quem: 1, de: -1 });
  rodada(p, 1); assert.deepEqual([pontos(p), p.rei], [[0, 3, 0], 1]); assert.deepEqual(p.anuncios.find(a => a.tipo === 'defesa'), { tipo: 'defesa', quem: 1 });
  rodada(p, 2); assert.deepEqual([pontos(p), p.rei], [[0, 3, 1], 2]); assert.deepEqual(p.anuncios.find(a => a.tipo === 'trono'), { tipo: 'trono', quem: 2, de: 1 });
});

test('rei: empate nao mexe no trono, e o escudo segura ponto e trono', () => {
  const p = partida(); rodada(p, 0); rodada(p, -1); assert.deepEqual([pontos(p), p.rei], [[1, 0, 0], 0]);
  rodada(p, 1, { 0: 'escudo' }); assert.deepEqual([pontos(p), p.rei], [[1, 0, 0], 0]);
});

test('rei: chega ao alvo e acaba; partida nova comeca sem rei, e sair do modo desliga a regra', () => {
  const p = partida(); for (let k = 0; k < 20 && p.fase !== 'fim'; k++) rodada(p, 0);
  assert.equal(p.fase, 'fim'); assert.deepEqual(p.campeoes, [0]); assert.equal(pontos(p)[0], ALVO_REI);
  reinicia(p); assert.equal(p.rei, -1); assert.equal(p.regra, 'rei');
  configura(p, { n: 3, modo: 'vs' }); assert.equal(p.regra, ''); rodada(p, 0); rodada(p, 0); assert.equal(pontos(p)[0], 2); assert.notEqual(p.rei, 0);
});

test('rei: usa os minijogos de Cada um por si, e a regra nao vale em outro modo', () => {
  assert.equal(elegiveis('vs', 4).length > 0, true);
  assert.equal(criaPartida(semente(), { n: 4, modo: 'times', regra: 'rei' }).regra, '');
  const p = partida(5); p.duelo = null; assert.equal(p.n, 5);
});

test('rei: Vale dobro soma com a defesa', () => {
  const p = partida(); rodada(p, 0); rodada(p, 0, { 0: 'dobro' }); assert.deepEqual(pontos(p), [4, 0, 0]);
});
