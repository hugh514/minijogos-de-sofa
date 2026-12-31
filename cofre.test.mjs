// Cofre: os perfis (moedas, compras, trofeus) ficam guardados no PC. Sem isso, quando o IP do PC muda o celular comeca do zero.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = 8159, U = `http://127.0.0.1:${PORT}`, dados = fs.mkdtempSync(path.join(os.tmpdir(), 'cofre-'));
const espera = ms => new Promise(r => setTimeout(r, ms));
let proc;
async function sobe() {
  proc = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), DADOS: dados }, stdio: 'ignore' });
  for (let k = 0; k < 50; k++) { try { await fetch(U + '/ip'); return; } catch { await espera(100); } }
  throw new Error('servidor nao subiu');
}
const desce = () => new Promise(r => { proc.once('exit', r); proc.kill(); });
const manda = async (id, perfil) => { const r = await fetch(U + '/cofre', { method: 'POST', body: JSON.stringify({ id, perfil }) }); return { status: r.status, corpo: await r.json().catch(() => null) }; };
const pega = async id => (await fetch(U + '/cofre/' + id)).json();
// como o celular faz: manda em cima da versao que o PC tem (sem v no perfil do teste, usa a guardada)
const guarda = async (id, perfil) => { try { return (await manda(id, perfil && typeof perfil === 'object' && !Array.isArray(perfil) && !('v' in perfil) ? { ...perfil, v: (await pega(id))?.v ?? 0 } : perfil)).status; } catch { return 0; } };
const lista = () => fetch(U + '/cofre').then(r => r.json());
const A = 'a'.repeat(16), B = 'b'.repeat(16);

test.before(sobe);
test.after(async () => { await desce(); fs.rmSync(dados, { recursive: true, force: true }); });

test('cofre: guarda o perfil, lista so o resumo e devolve inteiro pelo id', async () => {
  await guarda(A, { nome: 'Bia', cor: 3, moedas: 120, chapeus: [0, 2] });
  assert.deepEqual(await lista(), [{ id: A, nome: 'Bia', cor: 3, moedas: 120 }]);
  assert.deepEqual((await (await fetch(U + '/cofre/' + A)).json()).chapeus, [0, 2]);
});
test('cofre: sem nome so aparece com 30 moedas ou mais, e depois de quem tem nome', async () => {
  await guarda(B, { nome: '', moedas: 30 });
  assert.deepEqual((await lista()).map(p => [p.nome, p.moedas]), [['Bia', 120], ['', 30]]);
  await guarda(B, { nome: '', moedas: 29 });
  assert.equal((await lista()).length, 1);
});
test('cofre: id torto, perfil que nao e objeto e corpo gigante sao recusados', async () => {
  for (const id of ['../x', 'A'.repeat(16), 'a', null, 7, '__proto__']) await guarda(id, { nome: 'X', moedas: 1 });
  for (const p of [null, 'x', 5, [1]]) await guarda('c'.repeat(16), p);
  await guarda('d'.repeat(16), { nome: 'Grande', lixo: 'x'.repeat(40000) });
  assert.deepEqual((await lista()).map(p => p.nome), ['Bia']);
  for (const id of ['..%2fserver.js', 'e'.repeat(16)]) assert.equal(await (await fetch(U + '/cofre/' + id)).text(), 'null');
});
test('cofre: sobrevive a reiniciar o servidor, e arquivo estragado nao impede de subir', async () => {
  await guarda(A, { nome: 'Bia', cor: 3, moedas: 121 }); await desce(); await sobe();       // sem esperar nada: fechar a janela logo depois nao perde
  assert.equal((await lista())[0].moedas, 121);
  await desce(); fs.writeFileSync(path.join(dados, 'perfis.json'), '{quebrado'); await sobe();
  assert.deepEqual(await lista(), []);
  assert.ok(fs.readdirSync(dados).some(n => n.startsWith('perfis.json.estragado')), 'o arquivo estragado fica guardado');
});
test('cofre: outro site aberto no navegador nao consegue gravar perfil (Origin de fora)', async () => {
  const manda = origin => fetch(U + '/cofre', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ id: 'f'.repeat(16), perfil: { nome: 'Site', moedas: 1 } }) }).then(r => r.status);
  assert.equal(await manda('http://site-qualquer.example'), 403);
  assert.equal(await manda('null'), 403);
  assert.equal((await lista()).length, 0);
  assert.equal(await manda(U), 200);
  assert.equal((await lista()).length, 1);
});
test('cofre: cheio, sai primeiro quem nao tem nome; a familia nao perde as moedas para visitas', async () => {
  await guarda(A, { nome: 'Bia', moedas: 500 });
  for (let k = 0; k < 70; k++) await guarda('v' + String(k).padStart(15, '0'), { nome: '', moedas: 3 });
  assert.equal((await lista()).find(p => p.id === A)?.moedas, 500);
  assert.equal(await (await fetch(U + '/cofre/' + 'v'.padEnd(16, '0'))).json(), null, 'a visita mais antiga saiu');
});
test('cofre: perfil com campo torto e recusado e nao derruba o servidor, nem vindo do arquivo', async () => {
  const E = 'e'.repeat(16), tortos = [{ nome: 'X', moedas: { valueOf: 1, toString: 1 } }, { nome: { toString: 1 }, moedas: 1 }, { nome: 'X', moedas: -5 }, { nome: 'X', moedas: 1.5 }, { nome: 'X' }, { nome: 'X', moedas: 1, v: 'a' }];
  for (const p of tortos) assert.equal(await guarda(E, p), 400, JSON.stringify(p));
  assert.ok(Array.isArray(await lista()));
  const antes = fs.readdirSync(dados).filter(n => n.includes('estragado')).length;
  await desce(); fs.writeFileSync(path.join(dados, 'perfis.json'), JSON.stringify([...tortos.map((p, k) => [String(k).repeat(16), p]), [A, { nome: 'Bia', moedas: 7 }], null])); await sobe();
  assert.deepEqual((await lista()).map(p => p.moedas), [7]);
  assert.equal(fs.readdirSync(dados).filter(n => n.includes('estragado')).length, antes + 1, 'o que ficou de fora continua guardado numa copia');
});
test('cofre: so aceita mudanca feita em cima da ultima copia; a recusada recebe a copia do PC', async () => {
  const H = 'h'.repeat(16), chapeu = { nome: 'Leo', moedas: 2000, chapeus: [0, 5] };
  assert.deepEqual((await manda(H, { nome: 'Leo', moedas: 900, v: 41 })).corpo, { v: 42 }, 'primeira vez neste PC: entra com a versao seguinte');
  assert.deepEqual((await manda(H, { ...chapeu, v: 42 })).corpo, { v: 43 });
  for (const v of [0, 41, 42]) assert.deepEqual((await manda(H, { nome: 'Leo', moedas: 910, v })).corpo, { velho: { ...chapeu, v: 43 } }, 'versao ' + v);
  assert.equal((await pega(H)).moedas, 2000);
  assert.deepEqual((await manda(H, { ...chapeu, v: 43 })).corpo, { v: 43 }, 'mandar o mesmo de novo (reconexao) nao sobe a versao');
  assert.deepEqual((await manda(H, { ...chapeu, v: 42 })).corpo, { v: 43 }, 'a resposta se perdeu e o celular repetiu: vale');
  const I = 'i'.repeat(16); await manda(I, { nome: 'Teto', moedas: 1, v: 1e9 });
  assert.deepEqual((await manda(I, { nome: 'Teto', moedas: 2, v: (await pega(I)).v })).status, 200); assert.equal((await pega(I)).moedas, 2, 'versao no teto nao trava o perfil');
});
test('cofre: versao ou moedas absurdas sao recusadas, e lista valida em formato errado e posta de lado', async () => {
  assert.equal(await guarda('g'.repeat(16), { nome: 'X', moedas: 1, v: Number.MAX_SAFE_INTEGER }), 400);
  assert.equal(await guarda('g'.repeat(16), { nome: 'X', moedas: 2e9 }), 400);
  const antes = fs.readdirSync(dados).filter(n => n.includes('estragado')).length;
  await desce(); fs.writeFileSync(path.join(dados, 'perfis.json'), '{"a":1}'); await sobe();
  assert.equal(fs.readdirSync(dados).filter(n => n.includes('estragado')).length, antes + 1);
});
test('cofre: se o PC nao conseguiu gravar no disco, o celular que esta a frente devolve o que faltou', async () => {
  const J = 'j'.repeat(16), arq = path.join(dados, 'perfis.json');
  await manda(J, { nome: 'Nina', moedas: 101, v: 1 });       // PC em 2
  const antigo = fs.readFileSync(arq);
  let v = 2; for (const moedas of [200, 400, 601]) v = (await manda(J, { nome: 'Nina', moedas, v })).corpo.v;
  await desce(); fs.writeFileSync(arq, antigo); await sobe();       // como se as tres gravacoes tivessem falhado
  assert.equal((await pega(J)).moedas, 101);
  assert.deepEqual((await manda(J, { nome: 'Nina', moedas: 601, v })).corpo, { v: v + 1 });
  assert.equal((await pega(J)).moedas, 601);
});
