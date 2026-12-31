// Teste de navegador da mao do celular (carta de acao e itens entre o joystick e os botoes) e do embalo de quem esta perdendo.
// Uso: PORT=8130 node server.js (em outro terminal) e depois node teste-cartas.js
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require(process.env.PW || 'playwright');

const URL = process.env.URL_JOGO || 'http://localhost:8130';
const FOTOS = path.join(__dirname, 'fotos');
const erros = [];

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const vigia = (pg, quem) => { pg.on('pageerror', e => erros.push(`${quem}: ${e}`)); pg.on('console', m => { if (m.type() === 'error') erros.push(`${quem}: ${m.text()}`); }); return pg; };
  const tela = vigia(await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), 'tela');
  await tela.goto(URL); await tela.waitForFunction(() => window.__p && window.__carregados.size > 90);
  const fones = [];
  for (const i of [1, 2]) {
    const ctx = await browser.newContext({ viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(([i, p]) => { try { localStorage.setItem('perfil' + i, JSON.stringify(p)); } catch {} }, [i, { nome: ['Ana', 'Bia'][i - 1], cor: i, moedas: 0, itens: { bomba: 2, gelo: 2, turbo: 2, guarda: 2, tinta: 2 } }]);
    const f = vigia(await ctx.newPage(), 'celular ' + i);
    await f.goto(URL + '/c'); await f.locator('#lugares button').nth(i - 1).tap(); fones.push(f);
  }
  const [ana, bia] = fones, ev = (f, a) => tela.evaluate(f, a);
  await ana.locator('#menuLista button[data-m=vs]').tap(); await ana.locator('#menuGo:enabled').tap();
  await tela.bringToFront(); await tela.waitForFunction(() => window.__sala().iniciou);
  await ev(() => { window.__p.modificadores = false; });
  const joga = async (pontos, cartas) => {
    await ev(v => { const p = window.__p; p.alvo = 10; p.jogadores.forEach((j, i) => { j.pontos = v[i]; j.direito = false; }); window.__jogo('moedas-festa'); }, pontos);
    await tela.waitForTimeout(400);
    const intro = await ev(() => window.__p.jogadores.map(j => [j.embalo, j.oferta?.length ?? 0]));
    if (cartas) {
      await ev(c => { window.__p.jogadores.forEach((j, i) => { j.oferta = null; j.carta = c[i]; }); }, cartas);
      for (let k = 0; k < 20 && await ev(() => window.__p.fase) === 'intro'; k++) { await ev(() => { window.__p.t = 99; window.__p.jogadores.forEach(j => { j.pronto = true; }); }); await tela.waitForTimeout(150); }
      await tela.waitForFunction(() => window.__p.fase === 'jogando' && window.__p.t > 3.2);
    }
    return intro;
  };

  // 1. a mao cabe entre o joystick e os botoes em todo tamanho de celular, com a carta e os 5 itens
  await joga([0, 0], ['sopro', 'gigante']);
  await ana.locator('#cartaMao.pode').waitFor();
  for (const [w, h] of [[568, 320], [640, 360], [760, 360], [915, 412], [360, 640], [412, 915]]) {
    await ana.setViewportSize({ width: w, height: h }); await ana.waitForTimeout(150);
    const q = await ana.evaluate(() => { const r = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
      return { mao: [document.getElementById('cartaMao'), ...document.querySelectorAll('#mao #barraItens button')].map(r), resto: ['base', 'btA', 'btB', 'topo'].map(id => r(document.getElementById(id))) }; });
    assert.equal(q.mao.length, 6);
    const cruza = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1, onde = `${w}x${h} `;
    q.mao.forEach((m, i) => {
      assert.ok(m[0] >= 0 && m[1] >= 0 && m[2] <= w && m[3] <= h, onde + 'dentro da tela ' + JSON.stringify(m));
      assert.ok(m[2] - m[0] >= 40 && m[3] - m[1] >= 40, onde + 'alvo de dedo');
      q.resto.forEach((r, k) => assert.ok(!cruza(m, r), onde + `peca ${i} da mao em cima de ${['joystick', 'A', 'B', 'topo'][k]}: ${JSON.stringify([m, r])}`));
      q.mao.forEach((o, k) => { if (k > i) assert.ok(!cruza(m, o), onde + 'pecas da mao uma sobre a outra'); });
    });
    if (w === 568 || w === 360) await ana.screenshot({ path: path.join(FOTOS, `mao-${w}.png`) });
  }
  await ana.setViewportSize({ width: 760, height: 360 });
  console.log('ok a mao cabe em seis tamanhos de celular, em pe e deitado');

  // 2. a carta dispara uma vez, sem mexer o joystick, e aparece na TV
  await ana.locator('#cartaMao').tap(); await tela.bringToFront();
  await tela.waitForFunction(() => window.__p.itens.some(u => u.id === 'sopro' && u.de === 0));
  assert.deepEqual(await ev(() => window.__p.jogadores[0].ent), { x: 0, y: 0, d: false, b: false });
  await tela.waitForFunction(() => document.getElementById('hudItens').innerText.includes('Ana soprou'));
  await ana.locator('#cartaMao.usada').waitFor();
  assert.equal(await ana.evaluate(() => perfil.itens.bomba), 2, 'carta nao gasta item');
  console.log('ok a carta de acao dispara pelo celular e a TV mostra');

  // 3. embalo: quem esta muito atras recebe cartas, 3 usos, e a vitoria rouba ponto de quem lidera
  assert.deepEqual(await joga([8, 1]), [[0, 0], [2, 3]]);
  await bia.locator('#opcoes.baralho button.carta').nth(2).waitFor(); assert.match(await bia.locator('#texto').innerText(), /Embalo total/);
  await tela.waitForFunction(() => /Bia entra no embalo/.test(document.getElementById('msg').innerText));
  await bia.waitForTimeout(500); await bia.screenshot({ path: path.join(FOTOS, 'embalo-cartas.png') });
  await joga([8, 1], ['dobro', 'gigante']);
  for (let k = 3; k >= 1; k--) {
    await bia.waitForFunction(n => { const b = document.getElementById('cartaMao'); return b.classList.contains('pode') && b.querySelector('small').textContent === (n > 1 ? `toque (${n})` : 'toque'); }, k, { timeout: 5000 });
    await bia.locator('#cartaMao').tap(); await tela.bringToFront();
    await tela.waitForFunction(n => window.__p.jogadores[1].cartaUsos === n, 4 - k);
  }
  await bia.locator('#cartaMao.usada').waitFor();
  await tela.screenshot({ path: path.join(FOTOS, 'embalo-tv.png') });
  await ev(() => { window.__p.dados.placar = [0, 99]; window.__p.t = 999; });
  await tela.waitForFunction(() => window.__p.fase === 'resultado');
  assert.deepEqual(await ev(() => window.__p.jogadores.map(j => j.pontos)), [7, 3]);
  await tela.waitForFunction(() => /Bia roubou ponto de Ana/.test(document.body.innerText));
  await tela.screenshot({ path: path.join(FOTOS, 'embalo-roubo.png') });
  console.log('ok embalo: tres usos, vitoria vale 2 e tira 1 de quem lidera');
  assert.deepEqual(await ev(() => window.__p.erros), []); assert.deepEqual(erros, []);
  console.log('TUDO OK');
  await browser.close(); process.exit(0);
})().catch(e => { console.log('FALHOU:', e.message, '\n', erros); process.exit(1); });
