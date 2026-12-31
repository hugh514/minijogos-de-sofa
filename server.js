// Servidor sem dependencias. Tudo fica na rede local, nada passa pela internet.
// Celular -> POST /in -> tela (SSE /eventos).   Tela -> POST /tela -> celulares (SSE /eventos-c).
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8080;    // PORT=81xx sobe uma copia de teste sem mexer na partida de verdade
const HTML = 'text/html; charset=utf-8', JS = 'text/javascript; charset=utf-8';
// Lista fechada de arquivos servidos (nada de caminho vindo da URL).
const ARQUIVOS = {
  '/': ['tela.html', HTML],
  '/c': ['controle.html', HTML],
  '/logica.mjs': ['logica.mjs', JS],
  '/sala.mjs': ['sala.mjs', JS],
  '/three/three.module.js': ['node_modules/three/build/three.module.js', JS],
  '/three/three.core.js': ['node_modules/three/build/three.core.js', JS],
  // carregador de modelos glTF (o importmap da tela aponta 'three/addons/' para ca); so o que o GLTFLoader importa
  '/three/addons/loaders/GLTFLoader.js': ['node_modules/three/examples/jsm/loaders/GLTFLoader.js', JS],
  '/three/addons/utils/BufferGeometryUtils.js': ['node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', JS],
  '/three/addons/utils/SkeletonUtils.js': ['node_modules/three/examples/jsm/utils/SkeletonUtils.js', JS],
  '/three/addons/geometries/RoundedBoxGeometry.js': ['node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js', JS],
  '/three/addons/environments/RoomEnvironment.js': ['node_modules/three/examples/jsm/environments/RoomEnvironment.js', JS],
};
const PASTA_JOGOS = path.join(__dirname, 'jogos');
const PASTA_MODELOS = path.join(__dirname, 'modelos');
const MODELO = /^\/modelos\/([a-z0-9_-]+)\/([a-z0-9_-]+)\.(glb|png)$/;     // so modelos/<pacote>/<arquivo>.glb ou .png (a textura); licenca e o resto nao saem
const TIPO_MODELO = { glb: 'model/gltf-binary', png: 'image/png' };
const NOME_JOGO = /^[a-z0-9-]+\.mjs$/;          // so minijogos prontos; testes e apoio (_x, x.test) ficam de fora
const PASTA_FONTES = path.join(__dirname, 'fontes');
const FONTE = /^\/fontes\/([a-z0-9_-]+)\.woff2$/;    // so fontes/<nome>.woff2; a licenca OFL fica ao lado e nao sai
const COMANDOS = ['pula', 'reinicia', 'menu', 'continua'];      // o que o Jogador 1 pode pedir pela pausa do celular

// Cofre: copia do perfil de cada pessoa (moedas, compras, trofeus) no PC. O navegador do celular guarda por endereco, e o IP do PC muda.
// Copia de teste em outra porta usa outra pasta: nunca mexe nos perfis de verdade.
const PASTA_DADOS = process.env.DADOS || path.join(__dirname, 'dados', PORT === 8080 ? '' : String(PORT)), ARQ_COFRE = path.join(PASTA_DADOS, 'perfis.json');
const ID_COFRE = /^[a-z0-9]{16}$/, MAX_COFRE = 60;
const cofre = new Map();                        // id -> perfil, do mais antigo ao mais recente
let cofreTravado = false;                       // o arquivo existe mas nao deu para ler (antivirus, permissao): nao grava por cima dele
function natural(v) { return Number.isInteger(v) && v >= 0 && v <= 1e9; }
function perfilValido(id, p) {
  return typeof id === 'string' && ID_COFRE.test(id) && !!p && typeof p === 'object' && !Array.isArray(p)
    && typeof p.nome === 'string' && natural(p.moedas) && (p.v === undefined || natural(p.v));
}
function temNome(p) { return !!p.nome.trim(); }
try {
  const salvos = JSON.parse(fs.readFileSync(ARQ_COFRE, 'utf8'));
  if (!Array.isArray(salvos)) throw new SyntaxError('nao e uma lista de perfis');
  for (const par of salvos) if (Array.isArray(par) && perfilValido(par[0], par[1])) cofre.set(par[0], par[1]);
  if (cofre.size < salvos.length) { fs.copyFileSync(ARQ_COFRE, `${ARQ_COFRE}.estragado-${Date.now()}`); console.error('Havia perfil estragado no arquivo: ele ficou de fora, e a copia inteira esta em', PASTA_DADOS); }
} catch (e) {
  if (e instanceof SyntaxError) { console.error('O arquivo de perfis estava estragado e foi posto de lado:', e.message); try { fs.renameSync(ARQ_COFRE, `${ARQ_COFRE}.estragado-${Date.now()}`); } catch { cofreTravado = true; } }
  else if (e.code !== 'ENOENT') { cofreTravado = true; console.error('Nao consegui ler os perfis salvos. Nesta partida as moedas ficam so no celular:', e.message); }
}
// Quem numera a versao e o PC: so vale mudanca feita em cima da ultima copia dele (perfil.v). Assim aba velha, endereco antigo
// ou o mesmo perfil em dois celulares nunca apagam moeda ou compra mais nova. Devolve { v } ou { velho: copia do PC }.
const semVersao = ({ v, ...resto }) => JSON.stringify(resto);
function guardaCofre(id, perfil) {
  const tem = cofre.get(id), base = perfil.v ?? 0;
  if (tem && semVersao(tem) === semVersao(perfil)) return { v: tem.v ?? 0 };
  if (tem && base < (tem.v ?? 0)) return { velho: tem };       // base maior: o PC perdeu gravacao (disco cheio, arquivo travado) e o celular devolve
  const novo = { ...perfil, v: base < 1e9 ? base + 1 : 1 };
  cofre.delete(id); cofre.set(id, novo);
  if (cofre.size > MAX_COFRE) cofre.delete(([...cofre].find(([k, p]) => k !== id && !temNome(p)) ?? [...cofre][0])[0]);       // cheio: sai o mais antigo sem nome
  if (cofreTravado) return { v: novo.v };
  // grava na hora (fechar a janela do jogo nao avisa ninguem) e troca o arquivo de uma vez, para nunca ficar pela metade
  try { fs.mkdirSync(PASTA_DADOS, { recursive: true }); fs.writeFileSync(ARQ_COFRE + '.tmp', JSON.stringify([...cofre])); fs.renameSync(ARQ_COFRE + '.tmp', ARQ_COFRE); }
  catch (e) { console.error('Nao consegui salvar os perfis:', e.message); }
  return { v: novo.v };
}

// Notas dos minijogos: uma por pessoa e por minijogo (0 amei, 1 legal, 2 nao curti). Para fora so sai a contagem, nunca quem votou.
const ARQ_NOTAS = path.join(PASTA_DADOS, 'notas.json'), MAX_NOTAS = 60;
const JOGOS_NOTA = new Set(fs.readdirSync(path.join(__dirname, 'jogos')).filter(n => /^[a-z0-9-]+\.mjs$/.test(n)).map(n => n.slice(0, -4)));       // so recebe nota minijogo que existe: os de jogos/ e os que moram no motor
import('./logica.mjs').then(m => m.JOGOS.forEach(j => JOGOS_NOTA.add(j.id)), e => console.error('Nao consegui listar os minijogos do motor:', e.message));
const ID_JOGO = /^[a-z0-9-]{1,40}$/;
const notas = new Map();                        // id do minijogo -> Map(quem -> nota)
let notasTravadas = false;
try {
  for (const [jogo, votos] of JSON.parse(fs.readFileSync(ARQ_NOTAS, 'utf8')))
    if (ID_JOGO.test(jogo)) notas.set(jogo, new Map(votos.filter(([q, n]) => ID_COFRE.test(q) && [0, 1, 2].includes(n))));
} catch (e) {
  if (e.code !== 'ENOENT') { notas.clear(); try { fs.renameSync(ARQ_NOTAS, `${ARQ_NOTAS}.estragado-${Date.now()}`); } catch { notasTravadas = true; } console.error('Nao consegui ler as notas dos minijogos:', e.message); }
}
const contaNotas = () => Object.fromEntries([...notas].map(([jogo, v]) => [jogo, [0, 1, 2].map(n => [...v.values()].filter(x => x === n).length)]));
function guardaNota(m) {
  if (typeof m?.quem !== 'string' || !ID_COFRE.test(m.quem) || ![0, 1, 2].includes(m.nota) || !JOGOS_NOTA.has(m.jogo)) return false;
  const votos = notas.get(m.jogo) ?? new Map();
  if (votos.get(m.quem) === m.nota) return true;
  votos.delete(m.quem); votos.set(m.quem, m.nota); notas.set(m.jogo, votos);
  if (votos.size > MAX_NOTAS) votos.delete(votos.keys().next().value);
  if (!notasTravadas) try { fs.mkdirSync(PASTA_DADOS, { recursive: true }); fs.writeFileSync(ARQ_NOTAS + '.tmp', JSON.stringify([...notas].map(([j, v]) => [j, [...v]]))); fs.renameSync(ARQ_NOTAS + '.tmp', ARQ_NOTAS); }
  catch (e) { console.error('Nao consegui salvar as notas:', e.message); }
  const msg = JSON.stringify({ notas: contaNotas() });
  for (const t of telas) manda(t, msg);
  return true;
}

let telas = [];
const SLOTS = 5;                                // de 1 a 5 jogadores (o Classico usa so os dois primeiros)
const celulares = Array.from({ length: SLOTS }, () => new Set());       // conexoes SSE de cada jogador
const perfis = Array(SLOTS).fill(null);         // ultimo perfil (nome e skin) de cada jogador, ja em JSON
const estado = Array(SLOTS).fill('{}');         // ultimo estado de controle mandado pela tela, por jogador
const MODOS = ['classico', 'vs', 'rei', 'tabuleiro', 'times', 'coop'];
let escolha = null;                             // ultima escolha de modo do anfitriao (Jogador 1), ja em JSON

// Rede de casa costuma ser 192.168; 10.x e 172.16-31 vem depois (VPN tambem usa essas faixas).
function ip() {
  const todos = Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);
  return todos.find(a => a.startsWith('192.168.'))
    ?? todos.find(a => /^(10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)) ?? 'localhost';
}

// Cliente que nao le (ou le devagar) nao pode fazer a memoria do servidor crescer: acima de 64 KB parado, cai.
function manda(res, msg) {
  if (res.writableLength > 64 * 1024) return res.destroy();
  res.write(`data: ${msg}\n\n`);
}

// Poucas conexoes de cada tipo bastam numa casa; a mais antiga sai quando passa do limite.
const MAX_CONEXOES = 6;

function sse(res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write('\n');
}

function leCorpo(req, limite, usa) {
  let corpo = '';
  req.on('data', d => { corpo += d; if (corpo.length > limite) req.destroy(); });
  req.on('end', () => { try { usa(JSON.parse(corpo)); } catch {} });
}

function inteiro(v) { return Number.isInteger(v) ? v : undefined; }
function slot(v) { return Number.isInteger(v) && v >= 1 && v <= SLOTS ? v : undefined; }       // numero do jogador, de 1 a 5
function reacao(v) { return Number.isInteger(v) && v >= 0 && v <= 63 ? v : undefined; }   // indice na lista fixa de emojis da tela
function item(v) { return Number.isInteger(v) && v >= 0 && v <= 15 ? v : undefined; }      // indice do item de rodada usado (lista ITENS do motor); ni e o contador
function contador(v) { return Number.isInteger(v) && v >= 0 && v <= 1e9 ? v : undefined; }    // contador que so cresce (torcida)

function listaJogos() {
  try {
    return fs.readdirSync(PASTA_JOGOS).filter(n => NOME_JOGO.test(n))
      .map(n => ({ arq: n, v: Math.round(fs.statSync(path.join(PASTA_JOGOS, n)).mtimeMs) }));
  } catch { return []; }
}

// Versao do jogo que esta no ar: muda quando um destes arquivos muda. Vai para a tela e os celulares ao conectar e de novo quando muda com o jogo aberto,
// junto com a primeira linha do NOVIDADES.txt (o que mudou). Quem recebe uma versao diferente da que abriu avisa e se atualiza.
const ARQ_NOVIDADES = process.env.NOVIDADES || path.join(__dirname, 'NOVIDADES.txt');
const DA_VERSAO = [...['tela.html', 'controle.html', 'logica.mjs', 'sala.mjs'].map(n => path.join(__dirname, n)), ARQ_NOVIDADES];
function versaoNoAr() {
  const marca = DA_VERSAO.map(a => { try { const s = fs.statSync(a); return s.mtimeMs + '-' + s.size; } catch { return ''; } }).join();
  let nota = '';
  try { nota = fs.readFileSync(ARQ_NOVIDADES, 'utf8').split('\n')[0].trim().slice(0, 140); } catch {}
  return JSON.stringify({ versao: crypto.createHash('sha1').update(marca).digest('hex').slice(0, 12), nota });
}
let noAr = versaoNoAr(), quaseNoAr = noAr;
setInterval(() => {       // so avisa quando duas leituras seguidas batem: a atualizacao troca varios arquivos e nao pode ser pega pela metade
  const agora = versaoNoAr();
  if (agora === quaseNoAr && agora !== noAr) { noAr = agora; for (const c of [...telas, ...celulares.flatMap(s => [...s])]) manda(c, noAr); }
  quaseNoAr = agora;
}, 2000);

function arquivo(res, caminho, tipo) {
  let conteudo;
  try { conteudo = fs.readFileSync(caminho); }
  catch { res.writeHead(500); return res.end('arquivo ausente'); }
  res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-cache' });
  res.end(conteudo);
}

// Entrada de um celular (vinda por POST /in ou pelo WebSocket): limpa e repassa para a tela.
function recebeEntrada(m) {
  if (!m || typeof m !== 'object' || !slot(m.j)) return;
  const msg = JSON.stringify({
    j: m.j, x: +m.x || 0, y: +m.y || 0, d: !!m.d, b: !!m.b,
    n: inteiro(m.n), nb: inteiro(m.nb), op: inteiro(m.op), nop: inteiro(m.nop), s: inteiro(m.s), q: inteiro(m.q),
    r: reacao(m.r), nr: inteiro(m.nr), nt: contador(m.nt),
    it: item(m.it), ni: contador(m.ni),
  });
  for (const t of telas) manda(t, msg);
}

// WebSocket minimo, so para receber as entradas do celular: quadros de texto curtos e mascarados (RFC 6455).
function websocket(req, socket) {
  const chave = req.headers['sec-websocket-key'];
  if (req.url !== '/ws' || !chave) return socket.destroy();
  const aceite = crypto.createHash('sha1').update(chave + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${aceite}\r\n\r\n`);
  socket.setNoDelay(true);
  socket.setTimeout(30000, () => socket.destroy());     // celular manda sinal de vida a cada 400 ms
  let buf = Buffer.alloc(0);
  socket.on('error', () => {});
  socket.on('data', pedaco => {
    buf = Buffer.concat([buf, pedaco]);
    if (buf.length > 8192) return socket.destroy();
    while (buf.length >= 2) {
      const op = buf[0] & 15, mascarado = buf[1] & 128;
      let tam = buf[1] & 127, cab = 2;
      if (tam === 126) { if (buf.length < 4) return; tam = buf.readUInt16BE(2); cab = 4; }
      if (!mascarado || tam === 127 || tam > 2000) return socket.destroy();     // cliente de navegador sempre mascara
      if (buf.length < cab + 4 + tam) return;
      const mascara = buf.subarray(cab, cab + 4), dados = Buffer.from(buf.subarray(cab + 4, cab + 4 + tam));
      for (let k = 0; k < tam; k++) dados[k] ^= mascara[k & 3];
      buf = buf.subarray(cab + 4 + tam);
      if (op === 8) return socket.end();
      if (op === 1) { try { recebeEntrada(JSON.parse(dados.toString('utf8'))); } catch {} }
    }
  });
}

const servidor = http.createServer((req, res) => {
  const [url, consulta = ''] = req.url.split('?');
  if (Object.hasOwn(ARQUIVOS, url)) return arquivo(res, path.join(__dirname, ARQUIVOS[url][0]), ARQUIVOS[url][1]);
  const modelo = MODELO.exec(url);
  if (modelo) {
    const caminho = path.join(PASTA_MODELOS, modelo[1], modelo[2] + '.' + modelo[3]);
    if (!fs.existsSync(caminho)) { res.writeHead(404); return res.end(); }
    return arquivo(res, caminho, TIPO_MODELO[modelo[3]]);
  }
  const fonte = FONTE.exec(url);
  if (fonte) {
    const caminho = path.join(PASTA_FONTES, fonte[1] + '.woff2');
    if (!fs.existsSync(caminho)) { res.writeHead(404); return res.end(); }
    return arquivo(res, caminho, 'font/woff2');
  }
  if (url === '/ip') return res.end(`http://${ip()}:${PORT}/c`);

  if (url === '/lugares' && req.method === 'GET') {     // quais lugares tem celular conectado agora (a escolha do lugar no celular mostra "ocupado")
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(celulares.map(c => c.size > 0)));
  }

  if (url === '/jogos') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(listaJogos()));
  }
  if (url.startsWith('/jogos/')) {
    const nome = url.slice(7);
    if (!NOME_JOGO.test(nome)) { res.writeHead(404); return res.end(); }
    return arquivo(res, path.join(PASTA_JOGOS, nome), JS);
  }

  if (url === '/eventos') {
    if (telas.length >= MAX_CONEXOES) { res.writeHead(503); return res.end(); }   // recusa a sobra em vez de derrubar a tela que ja esta
    sse(res);
    res.write(`data: ${noAr}\n\n`);
    for (const perfil of perfis) if (perfil) res.write(`data: ${perfil}\n\n`);
    if (escolha) res.write(`data: ${escolha}\n\n`);
    telas.push(res);
    req.on('close', () => { telas = telas.filter(t => t !== res); });
    return;
  }

  if (url === '/eventos-c') {                   // celular escuta o que a tela manda para ele
    const achou = /(^|&)j=(\d{1,3})(&|$)/.exec(consulta), i = slot(achou ? Number(achou[2]) : undefined) - 1;
    if (!(i >= 0)) { res.writeHead(400); return res.end(); }
    // todas as conexoes do slot sao do mesmo jogador: a mais antiga (provavel zumbi de celular que dormiu) sai
    if (celulares[i].size >= MAX_CONEXOES) {
      const velha = celulares[i].values().next().value;
      celulares[i].delete(velha); velha.destroy();
    }
    sse(res);
    res.write(`data: ${noAr}\n\n`);
    res.write(`data: ${estado[i]}\n\n`);
    celulares[i].add(res);
    req.on('close', () => celulares[i].delete(res));
    return;
  }

  if (url === '/in' && req.method === 'POST') {
    leCorpo(req, 500, recebeEntrada);
    req.on('end', () => res.end('ok'));
    return;
  }

  if (url === '/perfil' && req.method === 'POST') {   // nome, skin, pet e rastro escolhidos no celular
    leCorpo(req, 500, m => {
      if (!slot(m?.j)) return;
      const i = m.j - 1;
      perfis[i] = JSON.stringify({ perfil: { j: i + 1, nome: String(m.nome ?? '').slice(0, 10), cor: inteiro(m.cor) ?? i, chapeu: inteiro(m.chapeu) ?? 0, pet: inteiro(m.pet) ?? 0, rastro: inteiro(m.rastro) ?? 0 } });
      for (const t of telas) manda(t, perfis[i]);
    });
    req.on('end', () => res.end('ok'));
    return;
  }

  if (url === '/cofre' && req.method === 'POST') {
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) { res.writeHead(403); return res.end(); }   // so a pagina do proprio jogo grava
    let r = null;
    leCorpo(req, 32000, m => { if (perfilValido(m?.id, m?.perfil)) r = guardaCofre(m.id, m.perfil); });
    req.on('end', () => { res.writeHead(r ? 200 : 400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(r)); });
    return;
  }
  if (url === '/cofre') {                       // resumo de quem tem nome ou moedas, do mais recente ao mais antigo: o celular novo pergunta "E voce?"
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify([...cofre].reverse().filter(([, p]) => temNome(p) || p.moedas >= 30).sort((a, b) => temNome(b[1]) - temNome(a[1]))
      .map(([id, p]) => ({ id, nome: temNome(p) ? p.nome.slice(0, 10) : '', cor: inteiro(p.cor) ?? 0, moedas: p.moedas }))));
  }
  if (url.startsWith('/cofre/')) {
    const p = cofre.get(url.slice(7));
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(p ?? null));
  }

  if (url === '/nota' && req.method === 'POST') {     // o celular diz se gostou do minijogo
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) { res.writeHead(403); return res.end(); }
    let ok = false;
    leCorpo(req, 200, m => { ok = guardaNota(m); });
    req.on('end', () => { res.writeHead(ok ? 200 : 400); res.end(); });
    return;
  }
  if (url === '/notas') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(contaNotas()));
  }

  if (url === '/modo' && req.method === 'POST') {     // o Jogador 1 (anfitriao) escolhe o modo e manda comecar
    leCorpo(req, 200, m => {
      if (m?.j !== 1 || !MODOS.includes(m.modo)) return;
      const par = [2, 3, 4].includes(m.par) ? m.par : undefined;       // Duplas: o lugar de quem joga com o Jogador 1 (sem o campo, a tela usa o lugar 3)
      const msg = JSON.stringify({ escolha: { modo: m.modo, comeca: m.comeca === true, par } });
      for (const t of telas) manda(t, msg);
      // tela que abrir depois sabe o modo, mas nao recomeca nem cancela o inicio automatico; ao virar partida (comeca) a escolha e esquecida
      escolha = m.comeca === true ? null : JSON.stringify({ escolha: { modo: m.modo, comeca: false, par, antiga: true } });
    });
    req.on('end', () => res.end('ok'));
    return;
  }

  if (url === '/modo-limpa' && req.method === 'POST') {   // a tela voltou ao menu (ou a partida acabou): esquece a escolha velha
    escolha = null;
    req.resume();
    return res.end('ok');
  }

  if (url === '/pausa' && req.method === 'POST') {    // botao de pausa do celular; corpo opcional { j, continua }: quem pediu e se e so para continuar
    let corpo = '', grande = false;
    req.on('data', d => { corpo += d; if (corpo.length > 100) { grande = true; req.destroy(); } });
    req.on('end', () => {
      if (grande) return;
      let m = {};
      try { m = corpo ? JSON.parse(corpo) : {}; } catch {}
      const msg = { pausa: true };
      if (slot(m?.j)) msg.j = m.j;
      if (m?.continua === true) msg.continua = true;
      for (const t of telas) manda(t, JSON.stringify(msg));
      res.end('ok');
    });
    return;
  }

  if (url === '/comando' && req.method === 'POST') {  // pausa do celular do Jogador 1: pular, recomecar, voltar ao menu ou continuar
    leCorpo(req, 100, m => {
      if (m?.j !== 1 || !COMANDOS.includes(m.c)) return;
      for (const t of telas) manda(t, JSON.stringify({ comando: m.c }));
    });
    req.on('end', () => res.end('ok'));
    return;
  }

  if (url === '/tela' && req.method === 'POST') {     // { c: [estado do jogador 1, 2, 3 e 4] }
    leCorpo(req, 8000, m => {
      for (let i = 0; i < SLOTS; i++) {
        if (!m.c?.[i]) continue;
        delete m.c[i].versao;       // a versao quem diz e o servidor
        estado[i] = JSON.stringify(m.c[i]);
        for (const c of celulares[i]) manda(c, estado[i]);
      }
    });
    req.on('end', () => res.end('ok'));
    return;
  }
  res.writeHead(404); res.end();
});
servidor.on('upgrade', websocket);
servidor.on('error', e => {                       // abriu duas vezes: o jogo ja esta no ar, nao e defeito
  console.error(e.code === 'EADDRINUSE' ? `A porta ${PORT} ja esta em uso. Se o jogo ja esta aberto, use a tela em http://localhost:${PORT}. Se nao, feche o outro programa.` : e.message);
  process.exit(1);
});
servidor.listen(PORT, '0.0.0.0', () => {
  console.log(`Tela do PC:  http://localhost:${PORT}`);
  console.log(`Celulares:   http://${ip()}:${PORT}/c`);
});
