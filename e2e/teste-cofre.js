// O celular que perdeu o perfil (o IP do PC mudou) acha as moedas de volta no cofre do PC.
// Uso: PORT=8164 DADOS=<pasta vazia> node server.js e depois URL_JOGO=http://localhost:8164 node e2e/teste-cofre.js
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
const URL = process.env.URL_JOGO || 'http://localhost:8164';
const FOTOS = path.join(__dirname, 'fotos-cofre');
fs.mkdirSync(FOTOS, { recursive: true });
const erros = [];
let browser;
(async () => {
  browser = await chromium.launch();
  const celular = async () => {
    const f = await (await browser.newContext({ viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true })).newPage();
    f.on('pageerror', e => erros.push(e.message));
    f.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
    const lido = f.waitForResponse(r => r.url().endsWith('/cofre'));
    await f.goto(URL + '/c'); await lido;
    return f;
  };
  // 1. PC sem ninguem conhecido: entra direto, sem pergunta
  const a = await celular();
  await a.getByRole('button', { name: 'Jogador 1' }).tap();
  await a.locator('#escolha').waitFor({ state: 'hidden' });
  const gravou = a.waitForResponse(r => r.url().endsWith('/cofre') && r.request().method() === 'POST');
  await a.evaluate(() => { perfil.nome = 'Bia'; perfil.moedas = 340; guardaPerfil(); });
  assert.equal((await gravou).status(), 200);
  console.log('ok o perfil foi para o cofre do PC');
  // 2. o mesmo celular volta: o perfil dele ainda esta la, sem pergunta
  await a.reload(); await a.getByRole('button', { name: 'Jogador 1' }).tap({ timeout: 4000 }).catch(() => {});
  await a.locator('#escolha').waitFor({ state: 'hidden' });
  assert.equal(await a.evaluate(() => perfil.moedas), 340);
  console.log('ok quem ja tem perfil no celular nao e perguntado');
  // 3. celular sem perfil: acha a Bia e recupera as moedas
  const b = await celular();
  await b.getByRole('button', { name: 'Jogador 2' }).tap();
  await b.getByText('Você já jogou aqui?').waitFor();
  await b.screenshot({ path: path.join(FOTOS, '1-voce-ja-jogou.png') });
  await b.getByRole('button', { name: /Bia/ }).tap();
  await b.locator('#escolha').waitFor({ state: 'hidden' });
  assert.deepEqual(await b.evaluate(() => [perfil.nome, perfil.moedas]), ['Bia', 340]);
  await b.screenshot({ path: path.join(FOTOS, '2-de-volta.png') });
  console.log('ok escolheu o nome e as 340 moedas voltaram');
  // 4. quem e novo comeca do zero e nao mexe no perfil da Bia
  const c = await celular();
  await c.getByRole('button', { name: 'Jogador 3' }).tap();
  await c.getByRole('button', { name: /Sou novo/ }).tap();
  await c.locator('#escolha').waitFor({ state: 'hidden' });
  assert.deepEqual(await c.evaluate(() => [perfil.nome, perfil.moedas]), ['', 0]);
  console.log('ok quem e novo comeca do zero');
  // 5. o PC volta para um endereco antigo (aqui, localhost e 127.0.0.1): a copia velha daquele endereco nao apaga a nova
  await c.context().close();
  const outro = URL.replace('localhost', '127.0.0.1') === URL ? URL.replace('127.0.0.1', 'localhost') : URL.replace('localhost', '127.0.0.1');
  const moedasNoPc = async () => (await (await fetch(URL + '/cofre')).json()).find(p => p.nome === 'Bia').moedas;
  await b.goto(outro + '/c'); await b.getByRole('button', { name: 'Jogador 2' }).tap(); await b.getByRole('button', { name: /Bia/ }).tap();
  await b.locator('#escolha').waitFor({ state: 'hidden' });
  await b.evaluate(() => { perfil.moedas = 900; guardaPerfil(); guardaPerfil(); guardaPerfil(); });
  await b.waitForTimeout(700); assert.equal(await moedasNoPc(), 900);
  await a.reload(); await a.locator('#escolha').waitFor({ state: 'hidden' }); await a.waitForTimeout(700);
  assert.equal(await moedasNoPc(), 900, 'abrir o endereco antigo nao volta as moedas');
  assert.equal(await a.evaluate(() => perfil.moedas), 900, 'e o celular fica com a copia nova');
  console.log('ok voltar para o endereco antigo pega a copia nova, nao apaga');
  // 6. PC lento para responder: espera e pergunta mesmo assim
  const d = await (await browser.newContext({ viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true })).newPage();
  await d.route('**/cofre', async r => { await new Promise(ok => setTimeout(ok, 1500)); await r.continue(); }, { times: 1 });
  await d.goto(URL + '/c'); await d.getByRole('button', { name: 'Jogador 4' }).tap();
  await d.getByText('Você já jogou aqui?').waitFor({ timeout: 4000 });
  console.log('ok com o PC lento a pergunta ainda aparece');
  // 7. a busca do perfil falhou: avisa, nao entra zerado, e o segundo toque funciona
  await d.route('**/cofre/*', r => r.abort(), { times: 1 });
  await d.getByRole('button', { name: /Bia/ }).tap(); await d.getByText('Não consegui buscar').waitFor();
  assert.equal(await d.evaluate(() => localStorage.getItem('perfil4')), null);
  await d.getByRole('button', { name: /Bia/ }).tap(); await d.locator('#escolha').waitFor({ state: 'hidden' });
  assert.equal(await d.evaluate(() => perfil.moedas), 900);
  console.log('ok busca que falhou avisa e deixa tentar de novo');
  // 8. a busca falhou ao entrar com copia velha: a primeira gravacao recusada troca pela copia nova, e jogar nao apaga nada
  await d.evaluate(() => { const v = JSON.parse(localStorage.getItem('perfil4')); v.moedas = 100; v.v = 1; localStorage.setItem('perfil4', JSON.stringify(v)); });
  await d.route('**/cofre/*', r => r.abort(), { times: 1 });
  await d.reload(); await d.locator('#escolha').waitFor({ state: 'hidden' });
  await d.waitForFunction(() => perfil.moedas === 900, null, { timeout: 4000 });
  for (let k = 0; k < 20; k++) await d.evaluate(() => { perfil.est.reacoes++; guardaPerfil(); });
  await d.waitForTimeout(600); assert.equal(await moedasNoPc(), 900);
  console.log('ok copia velha que escapou na entrada e trocada pela nova');
  // 9. o mesmo perfil em dois celulares, um com uma mudanca so de atraso: a compra feita no outro nao some
  await a.reload(); await a.locator('#escolha').waitFor({ state: 'hidden' }); await a.waitForTimeout(500);
  await d.reload(); await d.locator('#escolha').waitFor({ state: 'hidden' }); await d.waitForTimeout(500);
  await d.evaluate(() => { perfil.moedas = 2000; perfil.chapeus.push(3); guardaPerfil(); }); await d.waitForTimeout(600);
  await a.evaluate(() => { perfil.moedas += 10; guardaPerfil(); });
  await a.waitForFunction(() => perfil.moedas === 2000 && perfil.chapeus.includes(3), null, { timeout: 4000 });
  assert.equal(await moedasNoPc(), 2000);
  // mudancas seguidas, inclusive com o PC lento para responder, chegam todas
  await d.reload(); await d.locator('#escolha').waitFor({ state: 'hidden' }); await d.waitForTimeout(500);
  await d.route('**/cofre', async r => { await new Promise(ok => setTimeout(ok, 500)); await r.continue().catch(() => {}); });
  for (let k = 0; k < 6; k++) { await d.evaluate(() => { perfil.moedas += 5; guardaPerfil(); }); await d.waitForTimeout(300); }
  await d.waitForTimeout(1800); assert.equal(await d.evaluate(() => perfil.moedas), 2030); assert.equal(await moedasNoPc(), 2030);
  await d.evaluate(() => { perfil.moedas = 900; guardaPerfil(); }); await d.waitForTimeout(1200);
  console.log('ok dois celulares com o mesmo perfil: a copia atrasada nao apaga a do outro, e nenhuma mudanca seguida se perde');
  // 10. toque em Bia (busca lenta) e logo em "Sou novo"; e /lugares atrasado: vale o primeiro toque e a lista nao some
  const e = await (await browser.newContext({ viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true })).newPage();
  await e.route('**/lugares', async r => { await new Promise(ok => setTimeout(ok, 900)); await r.continue(); });
  await e.route('**/cofre/*', async r => { await new Promise(ok => setTimeout(ok, 900)); await r.continue(); });
  await e.goto(URL + '/c'); await e.getByRole('button', { name: 'Jogador 5' }).tap();
  await e.getByText('Você já jogou aqui?').waitFor(); await e.waitForTimeout(1200);
  assert.equal(await e.getByRole('button', { name: /Bia/ }).count(), 1, 'a lista continua depois que /lugares chega');
  await e.getByRole('button', { name: /Bia/ }).tap(); await e.getByRole('button', { name: /Sou novo/ }).tap();
  await e.locator('#escolha').waitFor({ state: 'hidden' }); await e.waitForTimeout(400);
  assert.equal(await e.evaluate(() => perfil.moedas), 900);
  console.log('ok toque duplo na escolha nao troca de perfil');
  assert.deepEqual(erros, []);
  console.log('TUDO OK');
})().catch(e => { console.log('FALHOU:', e.message); console.log(erros); process.exitCode = 1; }).finally(() => browser?.close());
