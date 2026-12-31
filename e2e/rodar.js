// Sobe o servidor numa porta livre de teste, roda cada teste de navegador contra ele e desliga no fim.
// Uso: npm run e2e   (antes, uma vez: npm install && npx playwright install chromium)
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const PORTA = Number(process.env.PORTA_E2E) || 8170;
const URL_JOGO = `http://127.0.0.1:${PORTA}`;
const TESTES = ['teste-boost.js', 'teste-festa.js', 'teste-duplas.js', 'teste-cinco.js', 'teste-controles.js', ['teste-textos.js', 'festa'], ['teste-textos.js', 'duelo1'], ['teste-textos.js', 'duelo2'], 'teste-novos.js', 'teste-robo.js', 'teste-reacoes.js', 'teste-kart.js', 'teste-itens.js', 'teste-cofre.js', 'teste-sofa.js', 'teste-cartas.js', 'teste-atualiza.js', 'teste-notas.js', 'teste-rei.js', 'teste-tabuleiro.js'];
const TEMPO_POR_TESTE = 10 * 60 * 1000;      // um navegador travado nao segura o runner para sempre
const raiz = path.join(__dirname, '..');

function responde() {
  return new Promise(ok => http.get(URL_JOGO + '/ip', r => { r.resume(); ok(r.statusCode === 200); }).on('error', () => ok(false)));
}

(async () => {
  // Se ja tem alguem na porta, os testes rodariam contra ele (talvez um servidor velho ou a partida de verdade)
  if (await responde()) {
    console.error(`A porta ${PORTA} ja esta em uso. Feche o que esta nela ou escolha outra com PORTA_E2E.`);
    process.exit(1);
  }
  let falhas = 0;
  for (const [t, PARTE] of TESTES.map(x => [x].flat())) {
    // servidor e perfis novos a cada teste: um teste nao ve os perfis do outro, e nenhum toca em dados/ (os perfis de verdade)
    const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'almofadada-e2e-'));
    const servidor = spawn(process.execPath, ['server.js'], { cwd: raiz, env: { ...process.env, PORT: String(PORTA), DADOS: dados }, stdio: ['ignore', 'ignore', 'inherit'] });
    const saiu = new Promise(ok => servidor.on('exit', ok));
    try {
      console.log(`\n== ${t} ${PARTE ?? ''}`);
      let pronto = false;
      for (let k = 0; k < 50 && !pronto && servidor.exitCode === null; k++) { pronto = await responde(); if (!pronto) await new Promise(r => setTimeout(r, 200)); }
      if (!pronto) throw new Error(`o servidor nao subiu na porta ${PORTA}`);
      const r = spawnSync(process.execPath, [path.join(__dirname, t)], { stdio: 'inherit', env: { ...process.env, URL_JOGO, ...(PARTE && { PARTE }) }, timeout: TEMPO_POR_TESTE });
      await new Promise(ok => setTimeout(ok, 100));      // deixa chegar o aviso de que o servidor saiu
      if (servidor.exitCode !== null) throw new Error('o servidor de teste caiu no meio');
      if (r.status !== 0) { falhas++; console.log(`FALHOU: ${t}${r.error ? ' (' + r.error.code + ')' : ''}`); }
    } catch (e) {
      falhas++; console.error(e.message);
    } finally {
      servidor.kill(); await saiu;
      fs.rmSync(dados, { recursive: true, force: true });
    }
  }
  console.log(falhas ? `\n${falhas} teste(s) de navegador falharam` : '\nTodos os testes de navegador passaram');
  process.exit(falhas ? 1 : 0);
})();
