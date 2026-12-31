// Teste de navegador do aviso de versao nova: no menu a TV e o celular se atualizam sozinhos; no meio da partida so avisam, e o toque atualiza.
// Sobe o proprio servidor (porta seguinte a do teste) para trocar as novidades sem mexer nos arquivos do projeto.
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require(process.env.PW || 'playwright');

const PORTA = Number(new URL(process.env.URL_JOGO || 'http://localhost:8130').port) + 1000, BASE = `http://localhost:${PORTA}`;
const FOTOS = path.join(__dirname, 'fotos'), pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'almofadada-atualiza-')), arq = path.join(pasta, 'NOVIDADES.txt');
const erros = [];
fs.writeFileSync(arq, 'Versão um');
const sobe = () => spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORTA), DADOS: pasta, NOVIDADES: arq }, stdio: 'ignore' });
let servidor = sobe();
const fim = c => { servidor.kill(); process.exit(c); };

(async () => {
  for (let k = 0; k < 50; k++) { try { await fetch(BASE + '/ip'); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const vigia = (pg, quem) => { pg.on('pageerror', e => erros.push(`${quem}: ${e}`)); return pg; };
  const tela = vigia(await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), 'tela');
  await tela.goto(BASE); await tela.waitForFunction(() => window.__p && window.__carregados.size > 90);
  const fones = [];
  for (const i of [1, 2]) {
    const f = vigia(await (await browser.newContext({ viewport: { width: 760, height: 360 }, hasTouch: true, isMobile: true })).newPage(), 'celular ' + i);
    await f.goto(BASE + '/c'); await f.locator('#lugares button').nth(i - 1).tap(); fones.push(f);
  }
  const todas = [tela, ...fones], marca = () => Promise.all(todas.map(f => f.evaluate(() => { window.__antiga = true; }))), antiga = f => f.evaluate(() => window.__antiga === true);

  // 1. no menu: avisa e atualiza sozinho, e o celular volta para o mesmo lugar
  await fones[0].locator('#menuLista button[data-m=vs]').tap();       // escolhe, para a partida nao comecar sozinha
  await marca();
  fs.writeFileSync(arq, 'Versão dois');
  await tela.locator('#atualiza', { hasText: 'Versão dois' }).waitFor({ timeout: 12000 });
  await Promise.all(todas.map(f => f.waitForFunction(() => !window.__antiga, null, { timeout: 15000 })));
  await tela.waitForFunction(() => window.__p && window.__carregados.size > 90 && window.__sala().seguidos === 2, null, { timeout: 15000 });
  await tela.locator('#atualiza', { hasText: 'Jogo atualizado' }).waitFor({ timeout: 8000 });
  await tela.screenshot({ path: path.join(FOTOS, 'atualiza-menu.png') });
  console.log('ok no menu a TV e os celulares se atualizam sozinhos e todos voltam ao lugar');

  // 2. no meio da partida: so avisa. O toque no celular atualiza so ele, e a partida continua
  await tela.evaluate(() => fetch('/modo', { method: 'POST', body: JSON.stringify({ j: 1, modo: 'vs', comeca: false, par: 4 }) }));       // a dupla de Ana e o lugar 4
  await tela.waitForFunction(() => window.__sala().parceiro === 3);
  await fones[0].locator('#menuLista button[data-m=vs]').tap(); await fones[0].locator('#menuGo:enabled').tap();
  await tela.bringToFront(); await tela.waitForFunction(() => window.__sala().iniciou);
  await fones[0].waitForFunction(() => document.getElementById('menu').style.display === 'none');
  await marca();
  fs.writeFileSync(arq, 'Versão três');
  await tela.locator('#atualiza', { hasText: 'Nova versão pronta' }).waitFor({ timeout: 12000 });
  await fones[1].locator('#atualiza').waitFor(); await tela.waitForTimeout(6000);
  assert.deepEqual(await Promise.all(todas.map(antiga)), [true, true, true], 'ninguem recarrega no meio da partida');
  await tela.screenshot({ path: path.join(FOTOS, 'atualiza-tv.png') }); await fones[1].screenshot({ path: path.join(FOTOS, 'atualiza-celular.png') });
  // toque curto no celular e um clique na TV nao recarregam
  await fones[1].locator('#atualiza').tap(); await tela.locator('#atualiza').dblclick(); await tela.waitForTimeout(1500);
  await tela.locator('#atualiza', { hasText: 'recomeçar do zero' }).waitFor({ timeout: 3000 });
  assert.deepEqual(await Promise.all(todas.map(antiga)), [true, true, true], 'toque sem querer nao recarrega');
  // servidor reinicia ja com outra versao no meio da partida: ninguem recarrega, e o celular continua com o controle da rodada
  const saiu = new Promise(ok => servidor.on('exit', ok)); servidor.kill(); await saiu; fs.writeFileSync(arq, 'Versão quatro'); servidor = sobe();
  await tela.waitForTimeout(8000);
  assert.deepEqual(await Promise.all(todas.map(antiga)), [true, true, true], 'reinicio do servidor nao derruba a partida');
  await fones[1].waitForFunction(() => document.getElementById('espera').style.display === 'none', null, { timeout: 5000 });
  console.log('ok servidor reiniciado no meio da partida: todos continuam jogando');
  await fones[1].locator('#atualiza').dispatchEvent('pointerdown');
  await fones[1].waitForFunction(() => !window.__antiga && document.getElementById('atualiza')?.innerText === 'Atualizado');
  assert.deepEqual([await antiga(tela), await antiga(fones[0]), await tela.evaluate(() => window.__sala().iniciou)], [true, true, true]);
  console.log('ok no meio da partida so avisa, e quem segura atualiza o proprio celular');

  // 3. acabou a partida: no podio, depois de ver o resultado, a atualizacao entra sozinha
  await tela.bringToFront();
  await tela.evaluate(() => { const p = window.__p; p.jogadores[0].pontos = p.alvo; Object.assign(p, { fase: 'fim', vencedor: 0, campeao: 0, campeoes: [0], t: 0 }); });
  await Promise.all([tela, fones[0]].map(f => f.waitForFunction(() => !window.__antiga, null, { timeout: 20000 })));
  await tela.waitForFunction(() => window.__sala?.().seguidos >= 2); await tela.waitForTimeout(8000);
  assert.deepEqual(await tela.evaluate(() => { const s = window.__sala(); return [s.escolhaModo, s.iniciou, s.parceiro]; }), ['vs', false, 3], 'volta no modo e com a dupla que o grupo jogava, sem comecar sozinho');
  console.log('ok no podio a atualizacao pendente entra');
  assert.deepEqual(erros, []);
  console.log('TUDO OK'); await browser.close(); fim(0);
})().catch(e => { console.log('FALHOU:', e.message, '\n', erros); fim(1); });
