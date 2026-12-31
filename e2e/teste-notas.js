// Teste de navegador das notas: no fim da rodada o celular pergunta se a pessoa gostou, a TV mostra o ranking e nao pergunta duas vezes.
// Uso: PORT=8130 node server.js (em outro terminal) e depois node teste-notas.js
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
  for (const i of [1, 2]) {
    const ctx = await browser.newContext({ viewport: i === 1 ? { width: 640, height: 320 } : { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(([i, nome]) => { try { localStorage.getItem('perfil' + i) ?? localStorage.setItem('perfil' + i, JSON.stringify({ nome, cor: i, moedas: 0 })); } catch {} }, [i, ['Ana', 'Bia'][i - 1]]);
    const f = vigia(await ctx.newPage(), 'celular ' + i);
    await f.goto(URL + '/c'); await f.locator('#lugares button').nth(i - 1).tap(); fones.push(f);
  }
  const [ana, bia] = fones;
  await ana.locator('#menuLista button[data-m=vs]').tap(); await ana.locator('#menuGo:enabled').tap();
  await tela.bringToFront(); await tela.waitForFunction(() => window.__sala().iniciou);
  const acaba = async id => {       // joga o minijogo ate o fim, com a Ana vencendo; depois a Ana e a Bia tocam em Entendi no seguinte
    await tela.evaluate(x => { const p = window.__p; window.__jogo(x); p.jogadores.forEach(j => { j.direito = false; j.oferta = null; }); }, id);
    for (let k = 0; k < 30 && await tela.evaluate(() => window.__p.fase) === 'intro'; k++) { await tela.evaluate(() => { window.__p.t = 99; window.__p.jogadores.forEach(j => { j.pronto = true; }); }); await tela.waitForTimeout(150); }
    await tela.evaluate(() => { window.__p.dados.placar = [99, 0]; window.__p.t = 999; });
    await tela.waitForFunction(() => window.__p.fase === 'resultado');
  };
  await acaba('moedas-festa');
  for (const f of fones) {
    await f.locator('#gostou').waitFor();
    assert.match(await f.locator('#gostou').innerText(), /Corrida do ouro/);
    const fora = await f.evaluate(() => [...document.querySelectorAll('#gostou button')].filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || r.height < 44 || r.width < 44; }).length);
    assert.equal(fora, 0, 'os tres botoes cabem na tela');
  }
  await ana.screenshot({ path: path.join(FOTOS, 'notas-celular.png') }); await bia.screenshot({ path: path.join(FOTOS, 'notas-celular-em-pe.png') });
  await ana.waitForTimeout(800);
  await ana.locator('#gostou button').nth(0).tap(); await bia.locator('#gostou button').nth(0).tap();
  await tela.waitForFunction(() => window.__p.notas?.['moedas-festa']?.[0] === 2);
  await ana.locator('#gostou').waitFor({ state: 'hidden' });
  console.log('ok o celular pergunta no fim da rodada e a nota chega na TV');

  await acaba('sumo-vidas'); await bia.waitForTimeout(800); await bia.locator('#gostou button').nth(2).tap();
  await tela.waitForFunction(() => window.__p.notas?.['sumo-vidas']?.[2] === 1);
  await acaba('moedas-festa'); await tela.waitForTimeout(700);
  assert.equal(await ana.locator('#gostou').isVisible(), false, 'nao pergunta de novo o que ja respondeu');
  console.log('ok nao pergunta duas vezes o mesmo minijogo');
  // a pergunta divide a tela com Tire onda e Torcer, sem esconder nada
  await acaba('colina-festa'); await ana.locator('#gostou').waitFor();
  for (const [f, ids] of [[ana, ['#provoca', '#torcer', '#visual', '#gostou']], [bia, ['#torcer', '#visual', '#gostou']]]) for (const id of ids) {
    assert.equal(await f.locator(id).isVisible(), true, id);
    assert.ok(await f.locator(id).evaluate(e => { const r = e.getBoundingClientRect(), t = document.getElementById('topo').getBoundingClientRect(); return r.top >= t.bottom - 2 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }), id + ' cabe');
  }
  await ana.screenshot({ path: path.join(FOTOS, 'notas-junto.png') }); await bia.screenshot({ path: path.join(FOTOS, 'notas-junto-em-pe.png') });
  // sem rede a resposta nao vale: a pergunta continua
  await bia.route('**/nota', r => r.abort()); await bia.waitForTimeout(800); await bia.locator('#gostou button').nth(0).tap(); await bia.waitForTimeout(500);
  assert.equal(await bia.locator('#gostou button.sel').count(), 0); await bia.unroute('**/nota');
  // da para trocar a resposta logo depois
  await bia.locator('#gostou button').nth(0).tap(); await bia.locator('#gostou button.sel').waitFor(); await bia.locator('#gostou button').nth(2).tap();
  await tela.waitForFunction(() => String(window.__p.notas?.['colina-festa']) === '0,0,1');
  console.log('ok a pergunta convive com os outros botoes, sobrevive a falha de rede e aceita troca');
  // quem ainda esta martelando o botao quando a rodada acaba nao vota sem querer
  await tela.waitForFunction(() => window.__p.fase === 'intro', null, { timeout: 8000 });
  await acaba('lava-festa'); await ana.evaluate(async () => { for (let k = 0; k < 14; k++) { document.querySelectorAll('#gostou button')[k % 3].click(); await new Promise(r => setTimeout(r, 100)); } });
  await ana.waitForTimeout(400); assert.equal(await tela.evaluate(() => window.__p.notas?.['lava-festa']), undefined);
  // as respostas sao da pessoa, nao do aparelho
  assert.ok(await ana.evaluate(() => Object.keys(localStorage).some(k => /^notas-[a-z0-9]{16}$/.test(k)) && !localStorage.getItem('notas')));
  console.log('ok toque de fim de rodada nao vira voto');

  await tela.waitForFunction(() => window.__p.fase === 'intro', null, { timeout: 8000 });
  await tela.evaluate(() => window.__jogo('moedas-festa')); await tela.bringToFront();
  await tela.waitForFunction(() => /2 pessoas amam/.test(document.getElementById('msg').innerText));
  await tela.evaluate(() => { window.__p.mod = { id: 'lua', nome: 'Na lua', dica: 'Pulo alto e lento' }; }); await tela.waitForTimeout(1500);
  assert.equal(await tela.locator('#msg .mod').evaluate(e => getComputedStyle(e).webkitTextStrokeWidth), '0px', 'o selo da rodada temperada se le');
  await tela.screenshot({ path: path.join(FOTOS, 'notas-intro.png') });
  await tela.keyboard.press('o'); await tela.locator('#ajRank summary').click();
  const linhas = await tela.locator('#ajRank li').allInnerTexts();
  assert.match(linhas[0], /Corrida do ouro/); assert.match(linhas.at(-1), /Fora do ringue|Sumô|sumo/i);
  await tela.screenshot({ path: path.join(FOTOS, 'notas-ranking.png') });
  console.log('ok a TV mostra quem ama e o ranking'); assert.deepEqual(erros, []);
  console.log('TUDO OK'); await browser.close(); process.exit(0);
})().catch(e => { console.log('FALHOU:', e.message, '\n', erros); process.exit(1); });
