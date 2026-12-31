// Embalo: quem fica muito atras entra na rodada mais forte. Nivel 1 com 30% do alvo de diferenca para o lider, nivel 2 com metade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { embaloDe, criaPartida, passo, pulaPara, registra, usaCarta, usaItem, itemLiberado } from './logica.mjs';

const DT = 1 / 60;
function semente(s = 7) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const falso = (extra = {}) => ({ id: 'teste-embalo', nome: 'Teste', dica: 'x', duracao: 60, festa: { min: 2, max: 5, modos: ['vs', 'times', 'coop'] },
  inicia(q) { q.arena = { tipo: 'circulo', raio: 14, parede: true }; q.dados = { resposta: undefined }; }, atualiza(q) { return q.dados.resposta; }, ...extra });
registra(falso());
function partida(pontos, { modo = 'vs', n = pontos.length, extra } = {}) {
  const p = criaPartida(semente(), { n, modo }); p.modificadores = false; p.alvo = 10;
  p.jogadores.forEach((j, i) => { j.pontos = pontos[i]; });
  pulaPara(p, falso(extra));
  p.jogadores.forEach(j => { j.cartaSorteada = j.oferta; j.oferta = null; });
  p.fase = 'jogando'; p.t = 4; p.jogadores.forEach((j, i) => Object.assign(j, { x: i * 3, z: 0, vx: 0, vz: 0 }));
  return p;
}
const fecha = (p, i) => { p.jogo = { ...p.jogo, atualiza: () => i }; if (p.duelo) p.vistaDuelo = p; passo(p, DT); };       // quem fecha a rodada e o lado i (indice na vista)
const vence = (p, i) => { p.dados.resposta = i; passo(p, DT); };

test('embalo: o nivel segue a distancia para o lider e nao existe no cooperativo', () => {
  assert.deepEqual([[5, 3], [5, 2], [6, 1]].map(v => partida(v).jogadores.map(j => j.embalo)), [[0, 0], [0, 1], [0, 2]]);
  assert.deepEqual(partida([7, 4, 1]).jogadores.map(j => j.embalo), [0, 1, 2]);
  assert.deepEqual(partida([7, 1, 7, 1], { modo: 'times' }).jogadores.map(j => j.embalo), [0, 2, 0, 2]);
  assert.deepEqual(partida([6, 0], { modo: 'coop' }).jogadores.map(j => j.embalo), [0, 0]);
  const p = partida([5, 2]); p.jogadores[1].pontos = 5;
  assert.equal(p.jogadores[1].embalo, 1, 'vale a rodada inteira'); assert.equal(embaloDe(p, 1), 0);
});

test('embalo: vencer vale +1, e no nivel 2 ainda rouba 1 ponto de quem lidera', () => {
  let p = partida([5, 2]); vence(p, 1); assert.deepEqual(p.jogadores.map(j => j.pontos), [5, 4]);
  p = partida([8, 1]); vence(p, 1); assert.deepEqual(p.jogadores.map(j => j.pontos), [7, 3]);
  assert.deepEqual(p.anuncios.filter(a => a.tipo === 'roubo'), [{ tipo: 'roubo', quem: 1, de: [0] }]);
  p = partida([8, 1]); vence(p, 0); assert.deepEqual(p.jogadores.map(j => j.pontos), [9, 1], 'quem lidera continua ganhando 1');
  p = partida([7, 4, 1]); vence(p, 2); assert.deepEqual(p.jogadores.map(j => j.pontos), [6, 4, 3], 'so o lider perde');
  p = partida([8, 1, 8, 1], { modo: 'times' }); vence(p, 1); assert.deepEqual(p.jogadores.map(j => j.pontos), [7, 3, 7, 3]);
});

test('embalo: escudo de quem lidera segura o ponto e o roubo', () => {
  const p = partida([8, 1]); p.jogadores[0].carta = 'escudo'; vence(p, 1);
  assert.deepEqual(p.jogadores.map(j => j.pontos), [8, 1]);
});

test('embalo: sempre recebe cartas, usa a de acao mais vezes (com respiro) e pode jogar mais itens', () => {
  const p = partida([8, 1, 5]), [lider, eu] = p.jogadores;
  assert.ok(eu.cartaSorteada?.length === 3 && !lider.cartaSorteada);
  eu.carta = lider.carta = 'sopro';
  assert.equal(usaCarta(p, 0), true); p.t += 2; assert.equal(usaCarta(p, 0), false);
  assert.equal(usaCarta(p, 1), true); assert.equal(usaCarta(p, 1), false, 'respiro entre usos');
  p.t += 2; assert.equal(usaCarta(p, 1), true); p.t += 2; assert.equal(usaCarta(p, 1), true); p.t += 2;
  assert.equal(usaCarta(p, 1), false); assert.equal(eu.cartaUsada, true);
  usaItem(p, 1, 'guarda'); assert.equal(itemLiberado(p, 1, 'turbo'), true); usaItem(p, 0, 'guarda'); assert.equal(itemLiberado(p, 0, 'turbo'), false);
});

test('embalo: corre mais e pesa mais no choque', () => {
  const p = partida([8, 1]), [a, b] = p.jogadores;
  Object.assign(a, { x: -6, z: -4 }); Object.assign(b, { x: -6, z: 4 });
  a.ent = { x: 1, y: 0, d: false, b: false }; b.ent = { x: 1, y: 0, d: false, b: false };
  for (let k = 0; k < 40; k++) passo(p, DT);
  assert.ok(b.x > a.x + 0.3, `${b.x} ${a.x}`);
  Object.assign(a, { x: 0, z: 0, vx: 8, vz: 0 }); Object.assign(b, { x: 1.65, z: 0, vx: -8, vz: 0 }); a.ent = b.ent = { x: 0, y: 0, d: false, b: false };
  for (let k = 0; k < 4; k++) passo(p, DT);
  assert.ok(b.vx <= 0.5 && a.vx < 0, `${a.vx} ${b.vx}`);
});

test('embalo: com 5 no sofa, quem descansa nao perde ponto e so quem esta embalado ganha o bonus', () => {
  const p = partida([1, 1, 1, 1, 5], { n: 5 }); p.alvo = 8; p.duelo = [0, 1, 2, 3]; p.jogadores.forEach((j, i) => { j.embalo = embaloDe(p, i); });
  fecha(p, 0); assert.deepEqual(p.jogadores.map(j => j.pontos), [3, 1, 1, 1, 5]); assert.ok(!p.anuncios.some(a => a.tipo === 'roubo'));
  const q = partida([4, 0, 3, 3, 3], { modo: 'times', n: 5 }); q.alvo = 6; q.duelo = [0, 2, 1, 3]; q.jogadores.forEach((j, i) => { j.embalo = embaloDe(q, i); });
  fecha(q, 0); assert.deepEqual(q.jogadores.map(j => j.pontos), [5, 2, 3, 3, 3], 'o lider que ganhou junto leva so o ponto da rodada');
  assert.deepEqual(q.anuncios.filter(a => a.tipo === 'embalo' || a.tipo === 'roubo'), [{ tipo: 'embalo', quem: 1 }]);
});

test('embalo: Duplas de 4 em revezamento, o time que lidera perde o ponto junto', () => {
  const p = partida([8, 1, 8, 1], { modo: 'times' }); p.duelo = [0, 1]; fecha(p, 1);
  assert.deepEqual(p.jogadores.map(j => j.pontos), [7, 3, 7, 3]);
});

// Partidas inteiras no motor, com quem vence cada rodada sorteado: o embalo nao decide sozinho, e quem joga melhor continua ganhando a maioria.
test('embalo: aperta a partida sem tirar a vantagem de quem joga melhor', () => {
  const roda = (chance, liga) => {
    const rng = semente(99), N = 120; let zero = 0, folga = 0;
    for (let g = 0; g < N; g++) {
      const p = partida([0, 0]); p.fase = 'jogando';
      for (let r = 0; r < 60 && p.fase !== 'fim'; r++) {
        p.jogadores.forEach((j, i) => { j.embalo = liga ? embaloDe(p, i) : 0; j.carta = j.oferta = null; });
        p.fase = 'jogando'; p.t = 6; fecha(p, rng() < chance ? 0 : 1);
      }
      assert.equal(p.fase, 'fim', 'a partida acaba'); zero += p.campeoes.includes(0); folga += Math.abs(p.jogadores[0].pontos - p.jogadores[1].pontos);
    }
    return [zero / N, folga / N];
  };
  const [igual] = roda(0.5, true), [melhor, folga] = roda(0.65, true), [, folgaSem] = roda(0.65, false);
  assert.ok(Math.abs(igual - 0.5) < 0.15, 'sorte igual: ' + igual); assert.ok(melhor > 0.65, 'o melhor ganha: ' + melhor); assert.ok(folga < folgaSem, `${folga} ${folgaSem}`);
});
