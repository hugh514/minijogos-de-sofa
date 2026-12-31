import test from 'node:test';
import assert from 'node:assert/strict';
import { passo, entrada } from '../logica.mjs';
import { partidaCom, roda, fumaca, rodada, aleatorio, sorteio, DT } from './_teste.mjs';
import jogo, { TEMPO, LX, Z_FRENTE, Z_FUNDO, R_GOLPE, T_TONTO, T_VOO, vidaDoMonstro, tempoAviso, quantosGolpes } from './monstro-coop.mjs';

const coop = n => ({ n, modo: 'coop' });
const poe = (p, i, x, z) => Object.assign(p.jogadores[i], { x, z, vx: 0, vz: 0 });
const aperta = (p, i) => { const n = p.jogadores[i].n ?? 0; entrada(p, i, { x: 0, y: 0, d: false, n }); entrada(p, i, { x: 0, y: 0, d: true, n: n + 1 }); };
const estado = (p, nome, te = 99) => Object.assign(p.dados, { estado: nome, te });
// Monstro quieto, almofadas longe (menos a primeira, aos pes do J1) e jogadores separados.
function cena(n = 2, nome = 'rosna') {
  const p = partidaCom(jogo, sorteio(1), coop(n));
  estado(p, nome);
  p.jogadores.forEach((_, i) => poe(p, i, -6 + 4 * i, 3));
  p.dados.almofadas.forEach((a, k) => Object.assign(a, { x: k ? LX : -6, z: k ? Z_FUNDO : 3 }));
  passo(p, DT);
  return p;
}

test('monstro-coop: contrato da festa so cooperativo, de 2 a 4, rodada de 20 a 50 s', () => {
  assert.equal(jogo.id, 'monstro-coop'); assert.equal(jogo.nome, 'Monstro do sofá');
  assert.deepEqual(jogo.festa, { min: 2, max: 4, modos: ['coop'] });
  assert.equal(jogo.duracao, TEMPO); assert.ok(TEMPO >= 20 && TEMPO <= 50);
});

test('monstro-coop: a dificuldade cresce com o numero de jogadores e com a noite', () => {
  for (const noite of [0, 4]) assert.ok(vidaDoMonstro(2, noite) < vidaDoMonstro(3, noite) && vidaDoMonstro(3, noite) < vidaDoMonstro(4, noite));
  for (const n of [2, 3, 4]) assert.ok(vidaDoMonstro(n, 0) < vidaDoMonstro(n, 4));
  assert.ok(tempoAviso(0) > tempoAviso(4) && tempoAviso(4) >= 1.2, 'o aviso encurta, mas sempre da tempo de fugir');
  assert.ok(quantosGolpes(2, 0) < quantosGolpes(4, 0));
});

test('monstro-coop: passar por cima da almofada pega uma so, e ela vai junto', () => {
  const p = cena();
  assert.equal(p.dados.com[0], 0);
  Object.assign(p.dados.almofadas[1], { x: -6, z: 3 });
  roda(p, 0.1);
  assert.equal(p.dados.com[0], 0); assert.equal(p.dados.almofadas[1].estado, 'chao');
  assert.equal(p.dados.com[1], -1);
});

test('monstro-coop: almofada na boca aberta tira 1 de vida e volta para o chao', () => {
  const p = cena(2, 'boca'), vida = p.dados.vida;
  aperta(p, 0); passo(p, DT);
  assert.equal(p.dados.com[0], -1); assert.equal(p.dados.almofadas[0].estado, 'voo');
  roda(p, T_VOO + 0.1);
  assert.equal(p.dados.vida, vida - 1); assert.equal(p.dados.acertos[0], 1);
  assert.deepEqual(p.dados.placar, [vida - 1]);
  roda(p, 1.2);
  assert.equal(p.dados.almofadas[0].estado, 'chao');
});

test('monstro-coop: com a boca fechada a almofada bate e volta sem tirar vida', () => {
  const p = cena(2, 'rosna'), vida = p.dados.vida;
  aperta(p, 0); roda(p, T_VOO + 0.1);
  assert.equal(p.dados.vida, vida); assert.notEqual(p.dados.almofadas[0].estado, 'voo');
});

test('monstro-coop: quem arremessa com a boca aberta acerta mesmo se ela fechar no caminho', () => {
  const p = cena(2, 'boca'), vida = p.dados.vida;
  aperta(p, 0); passo(p, DT); estado(p, 'rosna'); roda(p, T_VOO + 0.1);
  assert.equal(p.dados.vida, vida - 1);
});

test('monstro-coop: avisa com sombra antes do golpe; quem fica fica tonto, solta a almofada e segue vivo', () => {
  const p = cena(2, 'aviso'), d = p.dados;
  d.golpes = [{ x: -6, z: 3 }]; d.te = 1;
  roda(p, 0.8);
  assert.equal(p.jogadores[0].tonto, 0, 'durante o aviso ninguem apanha');
  roda(p, 0.3);
  assert.equal(d.estado, 'golpe');
  assert.ok(p.jogadores[0].tonto > 0 && p.jogadores[0].vivo); assert.equal(d.com[0], -1);
  assert.equal(p.celular[0].vibra, 1);
  assert.equal(p.jogadores[1].tonto, 0, 'longe da sombra nao apanha');
  entrada(p, 0, { x: 1, y: 0, d: false }); const x = p.jogadores[0].x; roda(p, 0.4);
  assert.ok(Math.abs(p.jogadores[0].x - x) < 0.2, 'tonto nao anda');
  estado(p, 'rosna'); roda(p, T_TONTO);
  assert.equal(p.jogadores[0].tonto, 0); assert.ok(p.jogadores[0].x > x, 'volta a andar sozinho');
});

test('monstro-coop: a almofada solta cai de onde o jogador apanhou, e nao de onde ele a pegou', () => {
  const p = cena(2, 'aviso'); poe(p, 0, 5, 1); p.dados.golpes = [{ x: 5, z: 1 }]; p.dados.te = DT / 2; passo(p, DT);
  assert.deepEqual([p.dados.almofadas[0].x0, p.dados.almofadas[0].z0], [5, 1]);
});

test('monstro-coop: na 5a noite, andando e reagindo so depois de 0,7 s, ainda da para sair do meio da sombra', () => {
  const p = cena(2, 'aviso'); p.dados.golpes = [{ x: -6, z: 3 }]; p.dados.te = tempoAviso(4);
  roda(p, 0.7); entrada(p, 0, { x: 1, y: 0, d: false }); roda(p, tempoAviso(4) - 0.7 + 0.1);
  assert.equal(p.dados.estado, 'golpe'); assert.equal(p.jogadores[0].tonto, 0);
});

test('monstro-coop: no fim da rodada ninguem escorrega para dentro do sofa', () => {
  const p = cena(2); poe(p, 0, 0, Z_FUNDO + 0.6); entrada(p, 0, { x: 0, y: -1, d: false }); p.t = TEMPO - DT / 2; p.jogadores[0].vz = -8;
  passo(p, DT); roda(p, 1); assert.ok(p.jogadores[0].z > Z_FUNDO - 0.3, 'z ' + p.jogadores[0].z);
});

test('monstro-coop: o ciclo passa por aviso, golpe e boca aberta, e nada bate antes de 2,5 s', () => {
  const p = partidaCom(jogo, sorteio(2), coop(4)), vistos = new Set();
  let primeiro = Infinity;
  for (let q = 0; q < 12 * 60; q++) { passo(p, DT); vistos.add(p.dados.estado); if (p.dados.estado === 'golpe') primeiro = Math.min(primeiro, p.t); }
  assert.deepEqual([...vistos].sort(), ['aviso', 'boca', 'golpe', 'rosna']);
  assert.ok(primeiro > 2.5, 'primeiro golpe em ' + primeiro);
});

test('monstro-coop: ninguem sai da sala nem entra no monstro', () => {
  const p = partidaCom(jogo, sorteio(1), coop(2));
  entrada(p, 0, { x: -1, y: -1, d: false }); entrada(p, 1, { x: 1, y: 1, d: false }); roda(p, 4);
  for (const j of p.jogadores) assert.ok(Math.abs(j.x) <= LX && j.z >= Z_FUNDO && j.z <= Z_FRENTE);
});

test('monstro-coop: zerar a vida vence para todos; o tempo acabar perde para todos', () => {
  const p = cena(3, 'boca'); p.dados.vida = 1;
  aperta(p, 0); roda(p, T_VOO + 0.1);
  assert.equal(p.vencedor, 2); assert.deepEqual(p.jogadores.map(j => j.pontos), [1, 1, 1]);
  assert.match(p.dados.aviso, /dormiu/);
  const q = cena(2); q.t = TEMPO - 0.05; roda(q, 0.2);
  assert.equal(q.vencedor, -1); assert.deepEqual(q.jogadores.map(j => j.pontos), [0, 0]);
});

test('monstro-coop: parados perdem sempre, no tempo', () => {
  for (const n of [2, 3, 4]) for (let s = 1; s <= 5; s++) {
    const { p, segundos } = rodada(jogo, () => {}, s, coop(n));
    assert.equal(p.vencedor, -1); assert.ok(Math.abs(segundos - TEMPO) < 0.1);
  }
});

test('monstro-coop: textos em portugues, sem travessao, sem caixa alta crua e sem lixo', () => {
  const todos = [jogo.nome, jogo.dica, jogo.controle.a];
  for (const s of [1, 2, 3]) rodada(jogo, (p, q, r) => { aleatorio(p, q, r); todos.push(p.dados.aviso, ...p.celular.map(c => c.texto ?? '')); }, s, coop(3));
  for (const t of new Set(todos)) assert.doesNotMatch(t, /[–—]|[A-ZÀ-Ý]{3,}|_|undefined|NaN/u, t);
});

test('monstro-coop: fumaca com 2, 3 e 4 jogadores, sem fechar antes de 5 s', () => {
  for (const n of [2, 3, 4]) { fumaca(jogo, coop(n)); for (let s = 1; s <= 10; s++) assert.ok(rodada(jogo, aleatorio, s, coop(n)).segundos >= 5); }
});

// Robo lento (spec 007): decide a cada 0,5 s e em 40% das vezes se distrai (para ou anda a toa).
// Atento: foge da sombra, busca a almofada mais perto e arremessa quando a boca esta aberta.
function roboLento(p, rng) {
  const est = p.jogadores.map(() => ({ ate: 0, x: 0, y: 0, n: 0 }));
  return t => p.jogadores.forEach((j, i) => {
    const e = est[i], d = p.dados;
    if (t >= e.ate) {
      e.ate = t + 0.5; e.x = e.y = 0;
      const vai = (dx, dz) => { const m = Math.hypot(dx, dz) || 1; e.x = dx / m; e.y = dz / m; };
      if (rng() < 0.4) { if (rng() < 0.5) vai(rng() - 0.5, rng() - 0.5); }
      else {
        const g = d.estado === 'aviso' && d.golpes.find(s => Math.hypot(s.x - j.x, s.z - j.z) < R_GOLPE + 0.4);
        if (g) vai(j.x - g.x || -j.x, j.z - g.z || -j.z);
        else if (d.com[i] >= 0) { if (d.estado === 'boca') e.n++; }
        else {
          const a = d.almofadas.filter(o => o.estado === 'chao').sort((a, b) => Math.hypot(a.x - j.x, a.z - j.z) - Math.hypot(b.x - j.x, b.z - j.z))[0];
          if (a) vai(a.x - j.x, a.z - j.z);
        }
      }
    }
    entrada(p, i, { x: e.x, y: e.y, d: false, n: e.n });
  });
}
function taxa(n, noite, partidas = 100) {
  let v = 0;
  for (let s = 1; s <= partidas; s++) {
    const p = partidaCom(jogo, sorteio(s), coop(n)); p.noites.jogadas = noite; jogo.inicia(p);
    const joga = roboLento(p, sorteio(s * 7 + 3));
    for (let q = 0; q < 60 * 60 && p.fase === 'jogando'; q++) { joga(q * DT); passo(p, DT); }
    if (p.vencedor === 2) v++;
  }
  return v / partidas;
}
test('monstro-coop: robo lento (distraido 40% do tempo) com 2 jogadores vence 85% ou mais na 1a noite e 60% ou mais na 5a, que e mais dificil', t => {
  const a = taxa(2, 0), b = taxa(2, 4); t.diagnostic(`1a noite ${a}, 5a noite ${b}`);
  assert.ok(a >= 0.85, '1a noite: ' + a); assert.ok(b >= 0.6, '5a noite: ' + b); assert.ok(b < a, `5a (${b}) mais dificil que a 1a (${a})`);
});
test('monstro-coop: com 3 e 4 jogadores o robo lento tambem vence a maioria nas duas noites', t => {
  for (const n of [3, 4]) for (const noite of [0, 4]) { const v = taxa(n, noite, 50); t.diagnostic(`n ${n} noite ${noite + 1}: ${v}`); assert.ok(v > 0.5, `n ${n} noite ${noite + 1}: ${v}`); }
});
