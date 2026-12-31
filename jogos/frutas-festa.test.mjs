import test from 'node:test';
import assert from 'node:assert/strict';
import { passo, entrada } from '../logica.mjs';
import { partidaCom, roda, fumaca, rodada, aleatorio, contexto, DT } from './_teste.mjs';
import jogo, { TEMPO, VIDAS, LX, LZ } from './frutas-festa.mjs';

const vs = n => ({ n, modo: 'vs' }), times = { n: 4, modo: 'times' };
const COMBOS = [vs(2), vs(3), vs(4), times];
const poe = (p, i, x, z, y = 0) => { p.dados.lutas[i].chao = false; Object.assign(p.jogadores[i], { x, z, y, vx: 0, vz: 0, vy: 0 }); };      // como quem acabou de pousar ali
// Partida com J1 no meio, o alvo k a direita e os outros longe; sem item no caminho.
function nova(o, k = 1, dist = 2) {
  const p = partidaCom(jogo, undefined, o); p.dados.proximo = 999;
  p.jogadores.forEach((_, i) => poe(p, i, -7 + i * 2.5, 4.5));
  poe(p, 0, 0, 0); poe(p, k, dist, 0);
  return p;
}
const toca = (p, i, b = 'A') => { p.jogadores[i]['apertou' + b] = 1; };
const soco = (p, i) => { toca(p, i); roda(p, 0.2); };

test('frutas-festa: contrato, textos em caixa normal, sem travessao nem emoji', () => {
  assert.deepEqual(jogo.festa, { min: 2, max: 4, modos: ['vs', 'times'] });
  assert.equal(jogo.nome, 'Luta de frutas'); assert.equal(jogo.duracao, TEMPO); assert.ok(TEMPO >= 20 && TEMPO <= 50);
  const todos = [jogo.nome, jogo.dica, jogo.controle.a, jogo.controle.b];
  for (const o of COMBOS) {
    const p = nova(o), olha = () => todos.push(p.dados.aviso, ...p.celular.map(c => c.texto), ...p.dados.inventario.flat());
    olha(); p.dados.lutas[0].item = 'garfo'; p.dados.lutas[1].vidas = 0; for (let k = 0; k < 60 * TEMPO + 60 && p.fase === 'jogando'; k++) passo(p, DT); olha();
  }
  for (const t of todos) assert.doesNotMatch(t, /[–—]|[A-ZÀ-Ý]{3,}|undefined|NaN|\p{Extended_Pictographic}/u, t);
});

test('frutas-festa: todos largam em cima da tabua e longe uns dos outros', () => {
  for (const o of COMBOS) {
    const p = partidaCom(jogo, undefined, o);
    p.jogadores.forEach((a, i) => {
      assert.ok(Math.abs(a.x) < LX - 1 && Math.abs(a.z) < LZ - 1);
      p.jogadores.forEach((b, k) => { if (k > i) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 4); });
    });
  }
});

test('frutas-festa: um toque da um soco so, que fere, empurra, vibra e aparece no celular', () => {
  const p = nova(vs(2)); soco(p, 0); roda(p, 0.5);
  const l = p.dados.lutas[1];
  assert.ok(l.dano > 0 && l.dano < 12); assert.ok(p.jogadores[1].x > 2.3);
  assert.equal(p.celular[1].vibra, 1);
  assert.match(p.celular[1].texto, new RegExp('Dano ' + l.dano + '%')); assert.match(p.celular[1].texto, /3 vidas/);
  assert.equal(p.dados.fx.filter(f => f.tipo === 'acerto').length, 1);
});

test('frutas-festa: o golpe sai rapido e nao pega longe nem quem esta atras do joystick', () => {
  const p = nova(vs(2)); toca(p, 0); roda(p, 0.12); assert.ok(p.dados.lutas[1].dano > 0, 'acertou em ate 0,12 s');
  const q = nova(vs(2), 1, 6); soco(q, 0); assert.equal(q.dados.lutas[1].dano, 0);
  const r = nova(vs(2)); r.jogadores[0].ent.x = -1; soco(r, 0); assert.equal(r.dados.lutas[1].dano, 0, 'nas costas');
});

test('frutas-festa: tres toques seguidos fazem o combo e o terceiro joga longe e para o alto', () => {
  const p = nova(vs(2)); let alto = 0;
  soco(p, 0); const vx1 = p.jogadores[1].vx;
  roda(p, 0.1); soco(p, 0); roda(p, 0.1); toca(p, 0);
  for (let k = 0; k < 40; k++) { passo(p, DT); alto = Math.max(alto, p.jogadores[1].y); }
  assert.deepEqual(p.dados.fx.filter(f => f.tipo === 'acerto').map(f => f.forte), [false, false, true]);
  assert.ok(alto > 0.3, 'saiu do chao'); assert.ok(vx1 > 0);
  assert.ok(p.jogadores[1].x > 6, 'longe: ' + p.jogadores[1].x);
});

test('frutas-festa: quanto mais dano, mais longe voa', () => {
  const vai = dano => { const p = nova(vs(2)); poe(p, 0, -8, 0); poe(p, 1, -6, 0); Object.assign(p.dados.lutas[1], { dano }); Object.assign(p.dados.lutas[0], { passo: 1, janela: 1 }); soco(p, 0); roda(p, 0.6); return p.jogadores[1].x; };
  assert.ok(vai(80) > vai(0) + 3, vai(80) + ' contra ' + vai(0));
});

test('frutas-festa: quem apanha fica um instante sem golpe, sem pulo e sem andar', () => {
  const p = nova(vs(2)); toca(p, 0); roda(p, 0.12);
  toca(p, 1); toca(p, 1, 'B'); passo(p, DT);
  assert.equal(p.dados.lutas[1].golpe, null); assert.equal(p.jogadores[1].y, 0); assert.equal(p.jogadores[1].turbo, 0);
});

test('frutas-festa: soco no ar vira mergulho com impacto em area', () => {
  const p = nova(vs(3)); poe(p, 2, -2, 0);
  toca(p, 0, 'B'); roda(p, 0.2); assert.ok(p.jogadores[0].y > 0.5, 'pulou');
  toca(p, 0); roda(p, 0.4);
  assert.equal(p.jogadores[0].y, 0);
  assert.ok(p.dados.lutas[1].dano > 0 && p.dados.lutas[2].dano > 0, 'os dois lados levaram');
  assert.equal(p.dados.fx.filter(f => f.tipo === 'mergulho').length, 1);
});

test('frutas-festa: quem foi arremessado nao mergulha', () => {
  const p = nova(vs(2)); poe(p, 1, 3, 0, 2); p.dados.lutas[1].solto = 0.5; toca(p, 1); roda(p, 0.1);
  assert.equal(p.dados.lutas[1].mergulho, false); assert.ok(p.jogadores[1].y > 0.5);
});

test('frutas-festa: cair custa 1 vida, zera o dano e volta protegido em cima da tabua', () => {
  const p = nova(vs(2)); p.dados.lutas[1].dano = 90; poe(p, 1, LX + 2, 0); passo(p, DT);
  assert.equal(p.dados.lutas[1].vidas, VIDAS - 1); assert.equal(p.jogadores[1].vivo, false);
  roda(p, 1.8);
  const j = p.jogadores[1], l = p.dados.lutas[1];
  assert.ok(j.vivo && Math.abs(j.x) < LX && Math.abs(j.z) < LZ && l.dano === 0 && l.imune > 0);
  poe(p, 1, 2, 0); poe(p, 0, 0, 0); soco(p, 0); assert.equal(l.dano, 0, 'protegido');
  assert.equal(p.dados.lutas[1].vidas, VIDAS - 1, 'perdeu uma so');
});

test('frutas-festa: andar contra a borda nao derruba; levar golpe forte na borda derruba', () => {
  const p = nova(vs(2)); poe(p, 1, LX - 1.2, 0); poe(p, 0, LX - 3.2, 0);
  Object.assign(p.dados.lutas[0], { passo: 1, janela: 1 }); soco(p, 0); roda(p, 1);
  assert.equal(p.dados.lutas[1].vidas, VIDAS - 1);
  const q = nova(vs(2)); q.jogadores[0].ent.x = 1; poe(q, 1, -6, 4); roda(q, 2.2);
  assert.equal(q.dados.lutas[0].vidas, VIDAS, 'correu 2,2 s para a borda e ainda esta de pe');
});

test('frutas-festa: itens: arma bate forte uma vez so e suco cura', () => {
  for (const tipo of ['garfo', 'rolo']) {
    const p = nova(vs(2)); p.dados.itens.push({ tipo, x: 0, z: 0, t: 1 }); passo(p, DT);
    assert.equal(p.dados.lutas[0].item, tipo); assert.equal(p.dados.itens.length, 0);
    poe(p, 1, 2, 0); toca(p, 0); roda(p, 0.4);
    assert.ok(p.dados.lutas[1].dano >= 16); assert.equal(p.dados.lutas[0].item, null);
  }
  const p = nova(vs(2)); p.dados.lutas[0].dano = 10; p.dados.itens.push({ tipo: 'suco', x: 0, z: 0, t: 1 }); passo(p, DT);
  assert.equal(p.dados.lutas[0].dano, 0);
});

test('frutas-festa: aparecem itens de tempos em tempos, no maximo 2, em cima da tabua', () => {
  const p = partidaCom(jogo, undefined, vs(2)); poe(p, 0, -LX + 1, LZ - 1); poe(p, 1, LX - 1, LZ - 1); roda(p, 25);
  assert.ok(p.dados.itens.length >= 1 && p.dados.itens.length <= 2);
  if (p.dados.itens[1]) assert.ok(p.dados.itens[0].x * p.dados.itens[1].x <= 0, 'um de cada lado');
  for (const q of p.dados.itens) assert.ok(Math.abs(q.x) < LX - 1 && Math.abs(q.z) < LZ - 1);
});

test('frutas-festa: em times o golpe nao fere o parceiro', () => {
  const p = nova(times, 2); soco(p, 0); assert.equal(p.dados.lutas[2].dano, 0);
  const q = nova(times, 3); soco(q, 0); assert.ok(q.dados.lutas[3].dano > 0);
});

test('frutas-festa: sem vidas vira fantasma, anda pela borda e joga caroco no rival', () => {
  const p = nova(vs(3)); p.dados.lutas[0].vidas = 1; poe(p, 0, -LX - 2, 0); roda(p, 1.5);
  const j = p.jogadores[0]; assert.equal(p.fase, 'jogando'); assert.equal(j.vivo, false); assert.equal(j.y, 1);
  assert.ok(Math.abs(j.x) > LX || Math.abs(j.z) > LZ, 'fora da tabua');
  assert.match(p.celular[0].texto, /fantasma/); assert.equal(p.celular[0].a, 'Caroço');
  const z0 = j.z; j.ent.y = 1; roda(p, 0.3); assert.ok(j.z > z0 + 1, 'andou'); j.ent.y = 0;
  poe(p, 1, -LX + 3, j.z); poe(p, 2, LX - 2, 0); toca(p, 0); roda(p, 0.8);
  assert.ok(p.dados.lutas[1].dano > 0, 'o caroco acertou'); assert.equal(p.dados.carocos.length, 0);
  toca(p, 0); toca(p, 0); roda(p, 0.05); assert.ok(p.dados.carocos.length <= 1, 'tem recarga');
});

test('frutas-festa: ultimo de pe vence; todos fora ao mesmo tempo empata', () => {
  for (const o of COMBOS) {
    const p = nova(o), w = o.modo === 'times' ? 1 : o.n - 1;
    p.jogadores.forEach((_, i) => { if (o.modo === 'times' ? i % 2 !== w : i !== w) { p.dados.lutas[i].vidas = 1; poe(p, i, LX + 3, 0); } });
    passo(p, DT); assert.equal(p.vencedor, w); assert.notEqual(p.fase, 'jogando');
    assert.match(p.celular[w].texto, /Você venceu|Seu time venceu/);
  }
  const p = nova(vs(2)); for (const i of [0, 1]) { p.dados.lutas[i].vidas = 1; poe(p, i, i ? LX + 3 : -LX - 3, 0); }
  passo(p, DT); assert.equal(p.vencedor, -1); assert.equal(p.dados.aviso, 'Empate!');
});

test('frutas-festa: no tempo vence quem tem mais vidas e depois menos dano', () => {
  const fim = muda => { const p = nova(vs(3)); muda(p.dados.lutas); p.t = TEMPO - 0.01; passo(p, DT); return p.vencedor; };
  assert.equal(fim(l => { l[0].vidas = 2; l[1].vidas = 2; l[2].dano = 90; }), 2);
  assert.equal(fim(l => { l[0].dano = 30; l[1].dano = 5; l[2].dano = 12; }), 1);
  assert.equal(fim(() => {}), -1);
  const p = nova(times); p.dados.lutas[2].vidas = 1; p.t = TEMPO - 0.01; passo(p, DT); assert.equal(p.vencedor, 1);
});

test('frutas-festa: a camera mostra todo mundo, tambem quem esta na borda e o fantasma', () => {
  const p = nova(vs(4)); poe(p, 0, -LX, -LZ); poe(p, 1, LX, LZ); poe(p, 2, LX, -LZ); poe(p, 3, -LX, LZ);
  const c = jogo.camera(p), f = [c.ox - c.x, c.oy - c.y, c.oz - c.z], m = Math.hypot(...f), [, fy, fz] = f.map(v => v / m), tan = Math.tan(25 * Math.PI / 180);
  for (const j of p.jogadores) for (const y of [0, 2.4]) {
    const dy = y - c.y, dz = j.z - c.z, fundo = dy * fy + dz * fz, alto = (dy * -fz + dz * fy) / fundo / tan, lado = (j.x - c.x) / fundo / tan / (16 / 9);
    assert.ok(Math.abs(lado) < 0.95 && Math.abs(alto) < 0.9, `fora do quadro: ${lado} ${alto}`);
  }
});

test('frutas-festa: dedos aleatorios lutam, derrubam e a rodada termina no tempo', () => {
  let quedas = 0;
  for (const o of COMBOS) for (const s of [3, 4]) {
    const { p, segundos } = rodada(jogo, aleatorio, s, o);
    assert.ok(segundos <= TEMPO + 0.1); quedas += p.dados.fx.filter(f => f.tipo === 'caiu').length;
  }
  assert.ok(quedas > 5, 'quedas ' + quedas);
});

test('frutas-festa: golpes no mesmo quadro valem para os dois, sem favorecer o J1', () => {
  const p = nova(vs(2)); toca(p, 0); toca(p, 1); roda(p, 0.2);
  assert.deepEqual(p.dados.lutas.map(l => l.dano), [6, 6]);
  const q = nova(vs(2)); for (const i of [0, 1]) { q.jogadores[i].y = 1; q.dados.lutas[i].mergulho = true; q.jogadores[i].vy = -20; } roda(q, 0.1);
  assert.ok(q.dados.lutas[0].dano > 0 && q.dados.lutas[0].dano === q.dados.lutas[1].dano);
});

test('frutas-festa: andar sozinho nao derruba nem com quadro lento nem com gelo ou turbo', () => {
  for (const dt of [1 / 60, 1 / 30, 1 / 20]) for (const mod of [null, { acel: 1.8 }, { atrito: 0.6 }]) for (let x = -4; x < 4; x += 0.37) {
    const p = nova(vs(2)); p.mod = mod; poe(p, 0, x, 0); poe(p, 1, -7, 4.5); p.jogadores[0].ent.x = 1; p.jogadores[0].ent.y = 0.3;
    for (let t = 0; t < 2; t += dt) passo(p, dt);
    assert.equal(p.dados.lutas[0].vidas, VIDAS, `dt ${dt} mod ${JSON.stringify(mod)} x ${x}`);
  }
});

test('frutas-festa: com 3 todos largam a mesma distancia uns dos outros e olhando para o meio', () => {
  const p = partidaCom(jogo, undefined, vs(3)), [a, b, c] = p.jogadores, m = (u, v) => Math.hypot(u.x - v.x, u.z - v.z);
  assert.ok(Math.abs(m(a, b) - m(b, c)) < 1e-6 && Math.abs(m(a, b) - m(a, c)) < 1e-6);
  p.jogadores.forEach((j, i) => assert.ok(j.x * p.dados.lutas[i].dir[0] + j.z * p.dados.lutas[i].dir[1] < 0));
});

test('frutas-festa: pular e socar quase juntos vira mergulho', () => {
  for (const espera of [0, 1, 2]) { const p = nova(vs(2)); toca(p, 0, 'B'); for (let k = 0; k < espera; k++) passo(p, DT); toca(p, 0); roda(p, 0.4); assert.equal(p.dados.fx.filter(f => f.tipo === 'mergulho').length, 1, 'espera ' + espera); }
});

test('frutas-festa: com 5 no sofa comemora a fruta de quem venceu, sem ficar presa no mergulho', () => {
  const p = nova(vs(4)), c = contexto(p); jogo.monta(c); p.dados.lutas[1].mergulho = true;
  Object.assign(p, { duelo: [0, 2, 3, 4], fase: 'resultado', vencedor: 2 }); jogo.desenha(c, DT, 0);
  assert.deepEqual(c.pecas.frutas.map(u => u.luvas[0].g.position.y > 2), [false, true, false, false]);
});

test('frutas-festa: a tela pode remontar no meio da rodada sem repetir os respingos', () => {
  const p = nova(vs(2)); soco(p, 0); const c = contexto(p); jogo.monta(c); jogo.desenha(c, DT, 0);
  assert.equal(c.pecas.gotas.length, 0);
  roda(p, 0.5); poe(p, 0, 0, 0); poe(p, 1, 2, 0); soco(p, 1); jogo.desenha(c, DT, 0); assert.ok(c.pecas.gotas.length > 0);
});

test('frutas-festa: montar a arena de novo e barato e as listas da rodada nao crescem sem limite', () => {
  const p = nova(vs(4)); jogo.monta(contexto(p));
  const t0 = performance.now(); for (let k = 0; k < 5; k++) jogo.monta(contexto(p));
  const ms = performance.now() - t0; assert.ok(ms < 700, `5 montagens em ${ms.toFixed(0)} ms`);
  const { p: q } = rodada(jogo, aleatorio, 2, vs(4)), d = q.dados;
  assert.ok(d.itens.length <= 2 && d.carocos.length <= 8 && d.fx.length < 400, [d.itens.length, d.carocos.length, d.fx.length].join(' '));
});

test('frutas-festa: fumaca com 2, 3, 4 e times', () => { for (const o of COMBOS) assert.equal(fumaca(jogo, o).length, 15); });
