// Notas dos minijogos: o celular manda, o PC guarda uma por pessoa e o sorteio puxa os amados para perto.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { JOGOS, criaPartida, elegiveis, pesoDaNota, registra, reinicia } from './logica.mjs';

const PORT = 8161, URL = `http://127.0.0.1:${PORT}`, pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'almofadada-notas-'));
const EMBUTIDOS = JOGOS.map(j => j.id);       // os que moram no motor, antes de o teste registrar outros
const espera = ms => new Promise(r => setTimeout(r, ms));
let proc;
async function sobe() {
  proc = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), DADOS: pasta }, stdio: 'ignore' });
  for (let k = 0; k < 50; k++) { try { await fetch(URL + '/ip'); return; } catch { await espera(100); } }
  throw new Error('servidor nao subiu');
}
const desce = () => new Promise(ok => { proc.on('exit', ok); proc.kill(); });
const manda = (corpo, headers) => fetch(URL + '/nota', { method: 'POST', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo), headers }).then(r => r.status);
const notas = () => fetch(URL + '/notas').then(r => r.json());
const A = 'a'.repeat(16), B = 'b'.repeat(16);
test.before(sobe); test.after(async () => { await desce(); fs.rmSync(pasta, { recursive: true, force: true }); });

test('notas: uma por pessoa, a ultima vale, e sobrevive a reinicio do servidor', async () => {
  assert.equal(await manda({ quem: A, jogo: 'kart', nota: 0 }), 200); assert.equal(await manda({ quem: B, jogo: 'kart', nota: 2 }), 200);
  assert.deepEqual((await notas()).kart, [1, 0, 1]);
  await manda({ quem: B, jogo: 'kart', nota: 1 }); assert.deepEqual((await notas()).kart, [1, 1, 0]);
  await desce(); await sobe(); assert.deepEqual((await notas()).kart, [1, 1, 0]);
});

test('notas: recusa valor torto e pagina de fora, e nunca mostra quem votou', async () => {
  for (const c of [{ quem: A, jogo: 'kart', nota: 3 }, { quem: A, jogo: 'kart', nota: '1' }, { quem: 'x', jogo: 'kart', nota: 1 }, { quem: A, jogo: '__proto__', nota: 1 }, { quem: A, jogo: 'x'.repeat(41), nota: 1 }, { quem: A, jogo: '../server', nota: 1 }, 'lixo', 'null', '[]'])
    assert.equal(await manda(c), 400, JSON.stringify(c));
  assert.equal(await manda({ quem: A, jogo: 'kart', nota: 2 }, { Origin: 'http://outro.site' }), 403);
  const txt = JSON.stringify(await notas()); assert.equal(txt, '{"kart":[1,1,0]}'); assert.ok(!txt.includes(A));
});

test('notas: a TV e avisada na hora', async () => {
  const c = new AbortController(), r = await fetch(URL + '/eventos', { signal: c.signal }), le = r.body.getReader(); let txt = '';
  (async () => { try { for (;;) { const { value, done } = await le.read(); if (done) return; txt += Buffer.from(value); } } catch {} })();
  await espera(150); await manda({ quem: A, jogo: 'sumo', nota: 0 }); await espera(150); c.abort();
  assert.match(txt, /"notas":\{[^}]*"sumo":\[1,0,0\]/);
});

test('notas: o sorteio adianta os amados e atrasa os que ninguem curtiu, sem tirar nenhum', () => {
  assert.equal(pesoDaNota(undefined), 1); assert.equal(pesoDaNota([0, 5, 0]), 1);
  assert.ok(pesoDaNota([2, 0, 0]) > 1.5); assert.ok(pesoDaNota([0, 0, 2]) < 0.6); assert.ok(pesoDaNota([0, 0, 60]) > 0);
  assert.equal(pesoDaNota('lixo'), 1); assert.equal(pesoDaNota([NaN, 1, 'x']), 1);
  for (let k = 0; k < 24; k++) registra({ id: 'nota-' + k, nome: 'N' + k, dica: 'x', festa: { min: 2, max: 5, modos: ['times'] }, inicia() {}, atualiza() {} });
  const onde = { 'nota-3': 0, 'nota-7': 0 }, N = 300;
  for (let s = 1; s <= N; s++) {
    let x = s * 7919; const rng = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
    const p = criaPartida(rng, { n: 5, modo: 'times' }); p.notas = { 'nota-3': [3, 0, 0], 'nota-7': [0, 0, 3] }; p.fase = 'jogando'; reinicia(p);
    const ordem = [p.jogo, ...p.fila].map(j => j.id);
    assert.equal(new Set(ordem).size, elegiveis('times', 5).length, 'todos continuam no baralho');
    for (const id in onde) onde[id] += ordem.indexOf(id) / N;
  }
  assert.ok(onde['nota-3'] < 9 && onde['nota-7'] > 14, JSON.stringify(onde));
});

test('notas: minijogo que nao existe e recusado, e arquivo estragado nao impede o servidor de abrir', async () => {
  assert.equal(await manda({ quem: A, jogo: 'nao-existe', nota: 0 }), 400);
  const todos = [...EMBUTIDOS, ...fs.readdirSync('jogos').filter(n => /^[a-z0-9-]+\.mjs$/.test(n)).map(n => n.slice(0, -4))]; assert.ok(todos.length > 100);
  for (const jogo of todos) assert.equal(await manda({ quem: A, jogo, nota: 0 }), 200, jogo);
  await desce(); await sobe(); assert.deepEqual(Object.keys(await notas()).sort(), todos.sort(), 'todos sobrevivem ao reinicio');
  await desce(); const arq = path.join(pasta, 'notas.json');
  for (const lixo of ['{quebrado', '{}', '[["kart"]]', 'null']) {
    fs.writeFileSync(arq, lixo); await sobe();
    assert.deepEqual(await notas(), {}, lixo); assert.equal(await manda({ quem: A, jogo: 'kart', nota: 0 }), 200, lixo); await desce();
  }
  await sobe();
});
