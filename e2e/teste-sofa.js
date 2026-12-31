// Teste do sofa da espera: lugar vazio nao mostra boneco, mao presa ao corpo, pets sem atravessar ninguem.
// Uso: PORT=8130 node server.js (em outro terminal) e depois node teste-sofa.js
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require(process.env.PW || 'playwright');

const URL = process.env.URL_JOGO || 'http://localhost:8130';
const FOTOS = path.join(__dirname, 'fotos');
const erros = [];

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const tela = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  tela.on('pageerror', e => erros.push(`tela: ${e}`));
  tela.on('console', m => { if (m.type() === 'error') erros.push(`tela: ${m.text()}`); });
  await tela.goto(URL);
  await tela.waitForFunction(() => window.__atores);
  await tela.waitForTimeout(500);
  const visiveis = () => tela.evaluate(() => window.__atores.map(a => a.visible));
  assert.deepEqual(await visiveis(), [false, false, false, false, false], 'sofa vazio nao tem boneco');
  console.log('ok lugar vazio fica so com a almofada');

  // vigia cada quadro: o pet nunca aparece no sofa antes de o dono terminar de cair
  await tela.evaluate(() => {
    window.__petSozinho = 0; window.__caiu = 0;
    const olha = () => { window.__atores.forEach((a, i) => { if (a.userData.cai > 0) { window.__caiu++; if (window.__pets[i].visible) window.__petSozinho++; } }); requestAnimationFrame(olha); };
    olha();
  });
  const fones = [];
  const conecta = async i => {
    const ctx = await browser.newContext({ viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(([i, p]) => { try { localStorage.setItem('perfil' + i, JSON.stringify(p)); } catch {} },
      [i, { nome: 'T' + i, cor: i, chapeu: [18, 8, 12, 16, 18][i - 1], pet: [7, 2, 1, 5, 3][i - 1], moedas: 0, cores: [0, i], chapeus: [0, [18, 8, 12, 16, 18][i - 1]], pets: [0, [7, 2, 1, 5, 3][i - 1]] }]);
    const cel = await ctx.newPage();
    cel.on('pageerror', e => erros.push(`celular ${i}: ${e}`));
    await cel.goto(URL + '/c');
    await cel.locator('#lugares button').nth(i - 1).tap();
    await tela.waitForFunction(i => window.__atores[i - 1].visible, i, { timeout: 8000 });
    return cel;
  };
  for (let i = 1; i <= 5; i++) {
    fones.push(await conecta(i));
    assert.deepEqual(await visiveis(), [1, 2, 3, 4, 5].map(k => k <= i));
    if (i === 2) await fones[0].locator('#menuLista button[data-m=vs]').tap();       // o anfitriao mexeu no menu: a partida nao comeca sozinha no meio da medicao
  }
  console.log('ok boneco aparece so quando o celular entra');
  await tela.bringToFront();
  await tela.waitForTimeout(2500);

  const r = await tela.evaluate(() => {
    const caixa = o => {       // caixa do objeto no mundo, medida nos vertices
      let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; o.updateWorldMatrix(true, true);
      o.traverse(m => { if (!m.isMesh || !m.visible) return; const p = m.geometry.attributes.position, v = m.position.clone();
        for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld); [v.x, v.y, v.z].forEach((q, e) => { a[e] = Math.min(a[e], q); b[e] = Math.max(b[e], q); }); } });
      return [a, b];
    };
    // quantos vertices do pet estao dentro do corpo (a almofada e uma esfera de raio 0,8; encostar de leve pode)
    const dentro = (pet, casca) => { let n = 0; pet.traverse(m => { if (!m.isMesh || !m.visible) return; const p = m.geometry.attributes.position, v = m.position.clone();
      for (let k = 0; k < p.count; k++) if (casca.worldToLocal(v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld)).length() < 0.74) n++; }); return n; };
    return { dentro: window.__pets.map(g => window.__atores.map(a => dentro(g, a.userData.casca))), pets: window.__pets.map(caixa), petsVisiveis: window.__pets.map(g => g.visible),
      noChapeu: window.__atores.map(a => { let perto = 9; const mao = new (a.position.constructor)(), v = mao.clone();       // folga entre a mao e a peca de chapeu mais perto
        a.userData.maos.forEach(m => { m.getWorldPosition(mao); a.userData.chapeu.traverse(o => { if (!o.isMesh) return; const q = o.geometry.attributes.position; for (let k = 0; k < q.count; k++) perto = Math.min(perto, v.fromBufferAttribute(q, k).applyMatrix4(o.matrixWorld).distanceTo(mao)); }); }); return perto - 0.17 * a.scale.x; }),
      maos: window.__atores.map(a => a.userData.maos.map(m => m.position.toArray())), sozinho: window.__petSozinho, caiu: window.__caiu };
  });
  const FOLGA = 0.06;       // tecido encostando de leve pode
  const cruza = (p, q) => [0, 1, 2].every(e => p[0][e] < q[1][e] - FOLGA && q[0][e] < p[1][e] - FOLGA);
  assert.deepEqual(r.petsVisiveis, Array(5).fill(true));
  r.pets.forEach((p, i) => {
    r.pets.forEach((q, k) => { if (k > i) assert.ok(!cruza(p, q), `pet ${i + 1} atravessa o pet ${k + 1}`); });
  });
  assert.deepEqual(r.dentro, Array(5).fill(Array(5).fill(0)), 'vertices de pet (linha) dentro de boneco (coluna)');
  console.log('ok pets nao atravessam ninguem');
  r.maos.flat().forEach(([x, y]) => { assert.ok(Math.abs(x) >= 0.8, 'mao do lado do corpo, nao em cima'); assert.ok(y <= 0.6, 'mao abaixo do chapeu'); });
  r.noChapeu.forEach((f, i) => assert.ok(f > 0, `mao do lugar ${i + 1} dentro do chapeu (${f.toFixed(2)})`));
  console.log('ok maos ficam ao lado do corpo');
  assert.ok(r.caiu > 0, 'o teste viu a queda'); assert.equal(r.sozinho, 0, 'pet espera o dono cair');
  console.log('ok o pet chega junto com o dono');
  await tela.screenshot({ path: path.join(FOTOS, 'sofa.png') });
  assert.equal(await tela.evaluate(() => window.__sala().iniciou), false, 'a medicao foi na espera');

  // celular cai no meio da partida, a tela volta ao menu e ele reconecta: o pet aparece ao lado do dono, sem vir deslizando da arena
  await tela.keyboard.press('Enter');
  await tela.waitForFunction(() => window.__sala().iniciou);
  await fones[1].context().close();
  await tela.waitForTimeout(3500);
  await tela.keyboard.press('v');
  await tela.waitForFunction(() => !window.__sala().iniciou && !window.__atores[1].visible, null, { timeout: 12000 });
  await tela.evaluate(() => {
    window.__longe = null; let caiu = false;
    const olha = () => { const a = window.__atores[1], g = window.__pets[1]; if (a.userData.cai > 0) caiu = true; else if (caiu && g.visible) { window.__longe = Math.hypot(g.position.x - a.position.x, g.position.y - a.position.y); return; } requestAnimationFrame(olha); };
    olha();
  });
  await conecta(2);
  await tela.bringToFront();
  await tela.waitForFunction(() => window.__longe !== null, null, { timeout: 8000 });
  const longe = await tela.evaluate(() => window.__longe);
  assert.ok(longe < 2, 'o pet apareceu a ' + longe.toFixed(2) + ' do dono');
  console.log('ok quem volta reencontra o pet no lugar');
  assert.deepEqual(erros, []);
  console.log('TUDO OK');
  await browser.close();
  process.exit(0);
})().catch(e => { console.log('FALHOU:', e.message, '\n', erros); process.exit(1); });
