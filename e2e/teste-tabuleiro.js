// Teste de navegador do Tabuleiro: escolhe no celular, para o dado com o dedo, os bonecos andam, as casas especiais funcionam e quem chega no sofa leva.
// Uso: PORT=8130 node server.js (em outro terminal) e depois node teste-tabuleiro.js
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require(process.env.PW || 'playwright');

const URL = process.env.URL_JOGO || 'http://localhost:8130', FOTOS = path.join(__dirname, 'fotos'), erros = [];
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const vigia = (pg, quem) => { pg.on('pageerror', e => erros.push(`${quem}: ${e}`)); pg.on('console', m => m.type() === 'error' && !/favicon|404/.test(m.text()) && erros.push(`${quem}: ${m.text()}`)); return pg; };
  const tela = vigia(await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), 'tela');
  await tela.goto(URL); await tela.waitForFunction(() => window.__p && window.__carregados.size > 90);
  const fones = [], foto = (pg, n) => pg.screenshot({ path: path.join(FOTOS, `tabuleiro-${n}.png`) });
  for (const i of [1, 2, 3, 4]) {
    const ctx = await browser.newContext({ viewport: i === 2 ? { width: 360, height: 640 } : { width: 640, height: 360 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(([i, nome]) => { try { localStorage.getItem('perfil' + i) ?? localStorage.setItem('perfil' + i, JSON.stringify({ nome, cor: i, chapeu: i, pet: i === 1 ? 1 : 0, moedas: 0 })); } catch {} }, [i, ['Ana', 'Bia', 'Caio', 'Duda'][i - 1]]);
    const f = vigia(await ctx.newPage(), 'celular ' + i); await f.goto(URL + '/c'); await f.locator('#lugares button').nth(i - 1).tap(); fones.push(f);
  }
  const ana = fones[0], bt = ana.locator('#menuLista button[data-m=tabuleiro]'); await bt.waitFor();
  for (const [w, h] of [[568, 320], [640, 360], [844, 390], [360, 640], [412, 915]]) {
    await ana.setViewportSize({ width: w, height: h }); await ana.waitForTimeout(250); await foto(ana, 'menu-' + w);
    const ruins = await ana.evaluate(() => [...document.querySelectorAll('#menuLista button, #menuGo')].flatMap(b => {
      const r = b.getBoundingClientRect(), t = b.querySelector('b')?.getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || r.height < 44 || (t && (t.left < r.left || t.right > r.right || t.top < r.top || t.bottom > r.bottom)) ? [b.dataset.m ?? b.id] : [];
    }));
    assert.deepEqual(ruins, [], `menu em ${w}x${h}`);
  }
  await ana.setViewportSize({ width: 640, height: 360 });
  await bt.tap(); await tela.waitForFunction(() => window.__sala().escolhaModo === 'tabuleiro'); await tela.waitForTimeout(500); await foto(tela, 'espera');
  await ana.locator('#menuGo:enabled').tap(); await tela.waitForFunction(() => window.__sala().iniciou);
  assert.deepEqual(await tela.evaluate(() => { const { modo, regra, n, alvo } = window.__p; return [modo, regra, n, alvo]; }), ['vs', 'tabuleiro', 4, 24]);
  console.log('ok o anfitriao escolhe Tabuleiro e a partida comeca');

  const vence = async (quem, casas) => {       // termina um minijogo com este vencedor e espera o tabuleiro abrir
    await tela.evaluate(c => { const p = window.__p; p.modificadores = false; window.__jogo('moedas-festa'); p.mod = null; p.jogadores.forEach((j, i) => { j.direito = false; j.oferta = null; if (c) j.pontos = c[i]; }); }, casas);
    for (let k = 0; k < 40 && await tela.evaluate(() => window.__p.fase) === 'intro'; k++) { await tela.evaluate(() => { window.__p.t = 99; window.__p.jogadores.forEach(j => { j.pronto = true; j.oferta = null; }); }); await tela.waitForTimeout(120); }
    await tela.evaluate(q => { const p = window.__p; p.jogadores.forEach(j => { j.embalo = 0; j.carta = null; }); p.dados.placar = [0, 1, 2, 3].map(i => i === q ? 99 : 0); p.t = 999; }, quem);
    await tela.waitForFunction(() => window.__p.fase === 'resultado');
  };
  const fase = (f, e) => tela.waitForFunction(([f, e]) => window.__p.fase === f && (!e || window.__p.tab?.etapa === e), [f, e], { timeout: 15000 });
  await vence(1); await tela.waitForTimeout(400); assert.match(await tela.locator('#resultado').innerText(), /Bia venceu[\s\S]*Dado grande para Bia/i);
  await fase('tabuleiro', 'dado'); await tela.waitForTimeout(700); await foto(tela, 'dados');
  assert.match(await tela.locator('.tabu').innerText(), /Parem o dado/i); assert.equal(await tela.locator('.tabu .jg.leva').innerText().then(s => /Bia/i.test(s)), true);
  await fones[1].waitForFunction(() => /Parar o dado/i.test(document.getElementById('btG').innerText)); await foto(fones[1], 'fone-dado'); await foto(ana, 'fone-dado-deitado');
  await fones[1].locator('#btG').tap(); await tela.waitForFunction(() => window.__p.tab.parou[1]);
  assert.deepEqual(await tela.evaluate(() => [window.__p.tab.parou, window.__p.jogadores.map(j => j.pontos)]), [[false, true, false, false], [0, 0, 0, 0]]);
  for (const k of [0, 2, 3]) await fones[k].locator('#btG').tap();
  await fase('tabuleiro', 'anda'); const quer = await tela.evaluate(() => window.__p.tab.lances.map(l => l.para));
  await tela.waitForTimeout(350); await foto(tela, 'numeros'); const antes = await tela.evaluate(() => window.__tab().bonecos);
  await tela.waitForTimeout(1300); await foto(tela, 'andando'); assert.notDeepEqual(await tela.evaluate(() => window.__tab().bonecos), antes);
  await foto(fones[1], 'fone-depois');
  await fase('intro'); assert.deepEqual(await tela.evaluate(() => window.__p.jogadores.map(j => j.pontos)), quer); await tela.waitForTimeout(900); await foto(tela, 'explicacao');
  assert.equal(await tela.evaluate(() => window.__tab().visivel), false);
  console.log('ok cada um para o proprio dado no celular e os bonecos andam ate a casa certa');

  await vence(0, [1, 6, 16, 20]); await tela.evaluate(() => { const v = [0, 0, 0, 0], p = window.__p, r = p.rng; p.rng = () => v.length ? v.shift() : r(); });       // cai em mola, furo, furo e ima
  await fase('tabuleiro', 'dado'); assert.deepEqual(await tela.evaluate(() => window.__p.tab.lances.map(l => [l.efeito, l.para])), [['mola', 6], ['furo', 5], ['furo', 15], ['ima', 21]]);
  await fase('tabuleiro', 'efeito'); await tela.waitForTimeout(750); await foto(tela, 'efeitos'); const tx = await tela.locator('.tabu').innerText();
  assert.match(tx, /mola/i); assert.match(tx, /furou/i); assert.match(tx, /ímã/i);
  await fase('intro'); console.log('ok casas especiais');

  await vence(-1, [13, 10, 2, 2]); await tela.evaluate(() => { const v = [0, 0, 0, 0], p = window.__p, r = p.rng; p.rng = () => v.length ? v.shift() : r(); });       // mola e ima na mesma jogada
  await fase('tabuleiro', 'efeito'); assert.match(await tela.locator('.tabu').innerText(), /mola, mas o ímã puxou/i); await fase('intro');

  await vence(0, [2, 2, 2, 2]); await fase('tabuleiro', 'dado'); const pulo = await tela.evaluate(() => window.__p.tab.lances.map(l => l.para));
  await ana.locator('#pausar').tap(); await ana.locator('#pausaPula').tap(); await fase('intro');
  assert.deepEqual(await tela.evaluate(() => window.__p.jogadores.map(j => j.pontos)), pulo); console.log('ok pular na pausa leva todos a casa final');

  await vence(2, [23, 23, 22, 9]); await tela.waitForTimeout(100);
  await fase('fim'); await tela.waitForTimeout(700); await foto(tela, 'chegou'); assert.match(await tela.locator('.tabu').innerText(), /Caio chegou no sofá/i);
  assert.doesNotMatch(await fones[3].locator('#texto, #esperaMsg').allInnerTexts().then(t => t.join(' ')), /Faltam/);
  assert.deepEqual(await tela.evaluate(() => [window.__p.campeoes, window.__p.jogadores.map(j => j.pontos > 22)]), [[2], [true, true, true, false]]);
  await tela.waitForSelector('#fim.on'); await tela.waitForTimeout(900); await foto(tela, 'podio'); assert.match(await tela.locator('#fim').innerText(), /Caio/i);
  await fones[2].waitForFunction(() => { const q = Object.keys(localStorage).filter(k => /^perfil/.test(k)).map(k => JSON.parse(localStorage.getItem(k))); return q.some(x => x.est?.partidas === 1 && x.est.seq === 1 && x.moedas >= 43); }, null, { timeout: 5000 });       // 3 + 3 + 10 + 30: o titulo soma sem quebrar a sequencia
  console.log('ok quem chega no sofa leva a partida e o premio');
  assert.deepEqual(erros, []); console.log('TUDO OK'); await browser.close(); process.exit(0);
})().catch(e => { console.log('FALHOU:', e.stack.slice(0, 700), '\n', erros); process.exit(1); });
