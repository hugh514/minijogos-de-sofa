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
  // menor folga ao longo de um aceno inteiro (0,9 s), com cada pet em todos os lugares e um chapeu diferente por vez: mao contra chapeu, mao contra pet e pet contra corpo
  const folgas = async (onde, lugares) => {
    for (let k = 1; k <= 8; k++) {
      const chapeu = [18, 8, 12, 16, 18, 4, 9, 18][k - 1];
      const r = await tela.evaluate(async ({ k, chapeu, lugares }) => {
        for (const j of lugares) window.__veste({ j, nome: 'T' + j, cor: j, chapeu, pet: k, rastro: 0 });
        await new Promise(ok => setTimeout(ok, 350));
        const pior = { maoChapeu: 9, maoPet: 9, petCorpo: 9 }, fim = performance.now() + 950;
        const V = window.__atores[0].position.constructor, v = new V(), mao = new V();
        const perto = (g, alvo) => { let m = 9; g.traverse(o => { if (!o.isMesh || !o.visible) return; const q = o.geometry.attributes.position; for (let n = 0; n < q.count; n++) m = Math.min(m, v.fromBufferAttribute(q, n).applyMatrix4(o.matrixWorld).distanceTo(alvo)); }); return m; };
        const vis = lugares.map(j => window.__atores[j - 1]).filter(a => a.visible);
        while (performance.now() < fim) {
          for (const a of vis) {
            const i = window.__atores.indexOf(a), g = window.__pets[i], u = a.userData; a.updateWorldMatrix(true, true); g.updateWorldMatrix(true, true);
            for (const m of u.maos) { m.getWorldPosition(mao); const raio = 0.17 * a.scale.x;
              pior.maoChapeu = Math.min(pior.maoChapeu, perto(u.chapeu, mao) - raio); if (g.visible) pior.maoPet = Math.min(pior.maoPet, perto(g, mao) - raio); }
            if (g.visible) g.traverse(o => { if (!o.isMesh || !o.visible) return; const q = o.geometry.attributes.position; for (let n = 0; n < q.count; n += 2) pior.petCorpo = Math.min(pior.petCorpo, u.casca.worldToLocal(v.fromBufferAttribute(q, n).applyMatrix4(o.matrixWorld)).length() - 0.74); });
          }
          await new Promise(ok => requestAnimationFrame(ok));
        }
        return { ...pior, medidos: vis.length, palco: window.__atores[0].parent.visible };
      }, { k, chapeu, lugares });
      if (process.env.MEDE) { console.log(onde, 'pet', k, 'chapeu', chapeu, JSON.stringify(r)); continue; }
      assert.ok(r.medidos > 0 && r.palco, onde + ': bonecos em cena durante a medicao');
      for (const e of ['maoChapeu', 'maoPet', 'petCorpo']) assert.ok(r[e] > 0, `${onde}, pet ${k}, chapeu ${chapeu}: ${e} ${r[e].toFixed(2)}`);
    }
  };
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
  console.log('ok maos ficam ao lado do corpo');
  await folgas('sofa', [1, 2, 3, 4, 5]);
  assert.ok(r.caiu > 0, 'o teste viu a queda'); assert.equal(r.sozinho, 0, 'pet espera o dono cair');
  console.log('ok o pet chega junto com o dono');
  await tela.screenshot({ path: path.join(FOTOS, 'sofa.png') });
  assert.equal(await tela.evaluate(() => window.__sala().iniciou), false, 'a medicao foi na espera');

  // celular cai no meio da partida, a tela volta ao menu e ele reconecta: o pet aparece ao lado do dono, sem vir deslizando da arena
  await tela.keyboard.press('Enter');
  await tela.waitForFunction(() => window.__sala().iniciou);
  await tela.evaluate(() => { const p = window.__p; p.jogadores.forEach((j, i) => { j.pontos = i ? 2 : p.alvo; }); Object.assign(p, { fase: 'fim', vencedor: 0, campeao: 0, campeoes: [0, 2, 4], t: 0 }); });
  await tela.waitForFunction(() => window.__atores[0].parent.visible, null, { timeout: 15000 });       // o corte da arena para o podio
  await tela.waitForTimeout(1500);
  await tela.screenshot({ path: path.join(FOTOS, 'podio.png') });
  await folgas('podio', [1, 2, 3, 4, 5]);
  console.log('ok aceno e comemoracao: mao livre de chapeu e de pet');
  await tela.evaluate(() => window.__veste({ j: 2, nome: 'T2', cor: 2, chapeu: 8, pet: 2, rastro: 0 }));       // o mesmo pet de quem vai voltar: pet trocado nasceria novo e esconderia o defeito
  await tela.waitForTimeout(400);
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
