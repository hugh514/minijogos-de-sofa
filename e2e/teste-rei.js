// Teste de navegador do Rei do sofa: escolhe no celular, a coroa segue quem venceu, a defesa vale 2 e o podio sai no alvo do modo.
// Uso: PORT=8130 node server.js (em outro terminal) e depois node teste-rei.js
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require(process.env.PW || 'playwright');

const URL = process.env.URL_JOGO || 'http://localhost:8130', FOTOS = path.join(__dirname, 'fotos'), erros = [];
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const vigia = (pg, quem) => { pg.on('pageerror', e => erros.push(`${quem}: ${e}`)); return pg; };
  const tela = vigia(await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), 'tela');
  await tela.goto(URL); await tela.waitForFunction(() => window.__p && window.__carregados.size > 90);
  const fones = [];
  for (const i of [1, 2, 3]) {
    const ctx = await browser.newContext({ viewport: [{ width: 568, height: 320 }, { width: 360, height: 640 }, { width: 760, height: 360 }][i - 1], hasTouch: true, isMobile: true });
    await ctx.addInitScript(([i, nome]) => { try { localStorage.getItem('perfil' + i) ?? localStorage.setItem('perfil' + i, JSON.stringify({ nome, cor: i, chapeu: i === 2 ? 1 : 0, moedas: 0 })); } catch {} }, [i, ['Ana', 'Bia', 'Caio'][i - 1]]);
    const f = vigia(await ctx.newPage(), 'celular ' + i);
    await f.goto(URL + '/c'); await f.locator('#lugares button').nth(i - 1).tap(); fones.push(f);
  }
  const ana = fones[0], bt = ana.locator('#menuLista button[data-m=rei]');
  // o menu inteiro cabe no celular, deitado (tres tamanhos) e em pe, e nenhum texto sai do botao
  await bt.waitFor();
  for (const [w, h] of [[568, 320], [640, 360], [844, 390], [360, 640], [412, 915]]) {
    await ana.setViewportSize({ width: w, height: h }); await ana.waitForTimeout(250);
    await ana.screenshot({ path: path.join(FOTOS, `rei-menu-${w}.png`) });
    const ruins = await ana.evaluate(() => [...document.querySelectorAll('#menuLista button, #menuGo')].flatMap(b => {
      const r = b.getBoundingClientRect(), t = b.querySelector('b')?.getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || r.height < 44 || (t && (t.left < r.left || t.right > r.right || t.top < r.top || t.bottom > r.bottom)) ? [b.dataset.m ?? b.id] : [];
    }));
    assert.deepEqual(ruins, [], `menu em ${w}x${h}`);
  }
  await ana.setViewportSize({ width: 568, height: 320 });
  await bt.tap(); await tela.bringToFront();
  await tela.waitForFunction(() => window.__sala().escolhaModo === 'rei'); assert.match(await tela.locator('#modoEsp').innerText(), /Rei do sofá/i);
  await tela.waitForTimeout(600); await tela.screenshot({ path: path.join(FOTOS, 'rei-espera.png') });
  await ana.locator('#menuGo:enabled').tap(); await tela.waitForFunction(() => window.__sala().iniciou);
  assert.deepEqual(await tela.evaluate(() => { const { modo, regra, n, rei } = window.__p; return [modo, regra, n, rei]; }), ['vs', 'rei', 3, -1]);
  await tela.evaluate(() => { window.__p.modificadores = false; });
  console.log('ok o anfitriao escolhe Rei do sofa e a partida comeca sem rei');

  const vence = async quem => {
    await tela.evaluate(() => { const p = window.__p; window.__jogo('moedas-festa'); p.jogadores.forEach(j => { j.direito = false; j.oferta = null; }); });
    for (let k = 0; k < 30 && await tela.evaluate(() => window.__p.fase) === 'intro'; k++) { await tela.evaluate(() => { window.__p.t = 99; window.__p.jogadores.forEach(j => { j.pronto = true; j.embalo = 0; }); }); await tela.waitForTimeout(150); }
    await tela.evaluate(q => { const p = window.__p; p.jogadores.forEach(j => { j.embalo = 0; j.carta = null; }); p.dados.placar = [0, 1, 2].map(i => i === q ? 99 : 0); p.t = 999; }, quem);
    await tela.waitForFunction(() => window.__p.fase === 'resultado' || window.__p.fase === 'fim');
  };
  await vence(1); await tela.waitForTimeout(500);
  assert.match(await tela.locator('.anuns').innerText(), /Bia tomou o trono/i); assert.equal(await tela.evaluate(() => window.__coroa().quem), 1);
  assert.equal(await tela.locator('#placar .cartao.rei').getAttribute('data-i'), '1');
  await tela.screenshot({ path: path.join(FOTOS, 'rei-trono.png') });
  await vence(1); await tela.waitForTimeout(500);
  assert.match(await tela.locator('.anuns').innerText(), /Bia defendeu o trono/i); assert.deepEqual(await tela.evaluate(() => window.__p.jogadores.map(j => j.pontos)), [0, 3, 0]);
  console.log('ok tomar o trono vale 1, defender vale 2, e a TV anuncia');
  await tela.waitForFunction(() => window.__p.fase === 'intro', null, { timeout: 8000 });
  await tela.evaluate(() => window.__jogo('moedas-festa')); await tela.waitForFunction(() => /Bia está no trono/i.test(document.getElementById('msg').innerText));
  await tela.waitForTimeout(900); await tela.screenshot({ path: path.join(FOTOS, 'rei-intro.png') });
  for (let k = 0; k < 30 && await tela.evaluate(() => window.__p.fase) === 'intro'; k++) { await tela.evaluate(() => { window.__p.t = 99; window.__p.jogadores.forEach(j => { j.oferta = null; j.pronto = true; }); }); await tela.waitForTimeout(150); }
  await tela.waitForTimeout(1500);
  const c = await tela.evaluate(() => window.__coroa()); assert.deepEqual(c, { quem: 1, vestida: [-1, 1], semChapeu: 1 });
  await tela.screenshot({ path: path.join(FOTOS, 'rei-arena.png') });
  console.log('ok a coroa acompanha o rei na arena');
  await vence(0); await tela.waitForTimeout(400); assert.equal(await tela.evaluate(() => window.__p.rei), 0);
  // rei a 2 pontos do alvo: a defesa fecha a partida, e a TV avisa
  await tela.evaluate(() => { window.__p.jogadores[0].pontos = 6; });
  await tela.waitForFunction(() => window.__p.fase === 'intro', null, { timeout: 8000 });
  await tela.waitForFunction(() => /Ana está a uma vitória do título/i.test(document.getElementById('msg').innerText), null, { timeout: 5000 });
  assert.equal(await tela.locator('#placar .cartao.quase').getAttribute('data-i'), '0');
  await vence(0);
  assert.deepEqual(await tela.evaluate(() => [window.__p.fase, window.__p.campeoes, window.__p.alvo]), ['fim', [0], 8]);
  assert.deepEqual(erros, []); console.log('TUDO OK'); await browser.close(); process.exit(0);
})().catch(e => { console.log('FALHOU:', e.message, '\n', erros); process.exit(1); });
