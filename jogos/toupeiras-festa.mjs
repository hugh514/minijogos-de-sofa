// Martelo nas toupeiras (Festa: todos contra todos ou times). A terra treme, a toupeira sobe, espera e desce. A martela em volta:
// comum vale 1, dourada vale 3 e a de capacete com pavio tira 2 (o placar não passa de zero para baixo). Errar custa um golpe mais lento.
// No mesmo buraco vale o martelo que bateu antes; no mesmo quadro, o de quem está mais perto. No fim vence quem tiver mais pontos.
import { posicionaCantos, timeDe, quem } from '../logica.mjs';

export const TEMPO = 40, LX = 10, LZ = 6.4, ALCANCE = 2.5, T_AVISO = 0.55, T_GOLPE = 0.16;
export const BURACOS = [[-6.3, -4.1], [-2.1, -4.1], [2.1, -4.1], [6.3, -4.1], [-7.6, 0], [-3.8, 0], [0, 0], [3.8, 0], [7.6, 0], [-6.3, 4.1], [-2.1, 4.1], [2.1, 4.1], [6.3, 4.1]].map(([x, z]) => ({ x, z }));
const T_SOBE = 0.16, T_DESCE = 0.25, T_TONTA = 0.5, CD_ACERTO = 0.28, CD_ERRO = 0.7, T_QUER = 0.15, R_SOLIDO = 1.5;
const VALE = { comum: 1, dourada: 3, capacete: -2 }, NOME_TIME = ['laranja', 'roxo'];

const times = p => p.modo === 'times';
const dono = p => i => (times(p) ? timeDe(p, i) : i);
const limita = (v, m) => Math.max(-m, Math.min(m, v));
const longe = (j, b) => Math.hypot(BURACOS[b].x - j.x, BURACOS[b].z - j.z);

// Quanto a toupeira está para fora do buraco (0 a 1).
export function altura(t) {
  const s = t.t - T_AVISO;
  if (s <= 0) return 0;
  if (s < T_SOBE) return Math.sin(s / T_SOBE * Math.PI / 2);
  return Math.max(0, Math.min(1, 1 - (s - T_SOBE - t.fica) / T_DESCE));
}
// Intervalo entre toupeiras e tempo que cada uma fica em cima: aperta com o relógio e com o número de jogadores.
export function ritmo(t, n) {
  const k = Math.min(1, t / TEMPO);
  return { espera: (0.9 - 0.55 * k) * (1.28 - 0.14 * n), fica: 1.7 - 0.85 * k };
}

function nasce(p) {
  const d = p.dados, r = p.rng(), tipo = p.t < 3 || r > 0.36 ? 'comum' : r < 0.14 ? 'dourada' : 'capacete';
  const livres = BURACOS.map((_, b) => b).filter(b => !d.toupeiras.some(t => t.b === b));
  const vazios = livres.filter(b => p.jogadores.every(j => longe(j, b) > R_SOLIDO)), lista = vazios.length ? vazios : livres;
  if (lista.length) d.toupeiras.push({ b: lista[Math.floor(p.rng() * lista.length)], tipo, t: 0, fica: ritmo(p.t, p.jogadores.length).fica * (tipo === 'dourada' ? 0.7 : 1), bateu: 0 });
}

function textos(p, r) {
  const d = p.dados, de = dono(p);
  if (r !== undefined) d.aviso = r < 0 ? 'Empate!' : times(p) ? `Time ${NOME_TIME[r]} venceu!` : `${quem(p, r)} venceu!`;
  p.jogadores.forEach((_, i) => {
    const t = r === undefined ? `${times(p) ? 'Pontos do time' : 'Seus pontos'}: ${d.placar[de(i)]}. Dourada vale 3. Fuja da que tem pavio!`
      : r < 0 ? 'Empate!' : de(i) === r ? 'Você venceu!' : 'Não foi desta vez. Boa martelada!';
    if (p.celular[i].texto !== t) p.celular[i] = { ...p.celular[i], texto: t };
  });
}

export default {
  id: 'toupeiras-festa', genero: 'reflexo', nome: 'Martelo nas toupeiras',
  dica: 'Martele as toupeiras que sobem: a dourada vale 3 e a de capacete com pavio tira 2.',
  festa: { min: 2, max: 4, modos: ['vs', 'times'] },
  controle: { modo: 'padrao', a: 'Martela', b: '' }, semDash: true, semPulo: true, semNome: true,
  rotulo: 'pontos', duracao: TEMPO, tema: 0,

  inicia(p) {
    const n = p.jogadores.length;
    p.arena = { tipo: 'ret', lx: LX + 1.3, lz: LZ + 1.3, parede: false };       // a cerca do jardim é daqui
    posicionaCantos(p, 4.2, 2.1);
    if (n === 3) p.jogadores[2].x = 0;
    p.jogadores.forEach(j => { j.turbo = 0.8; });
    p.dados = {
      toupeiras: [], prox: 0.3, golpe: Array(n).fill(0), cd: Array(n).fill(0), quer: Array(n).fill(0), dir: Array(n).fill(0),
      placar: Array(times(p) ? 2 : n).fill(0), fx: [], aviso: 'Cuidado com o pavio!', avisoCor: '#ffd23f',
    };
    textos(p);
  },

  atualiza(p, dt) {
    const d = p.dados, js = p.jogadores, de = dono(p);
    if (p.t > 2.2) d.aviso = '';
    d.prox -= dt;
    if (d.prox <= 0) { nasce(p); d.prox = ritmo(p.t, js.length).espera; }
    for (const t of d.toupeiras) { if (t.valeu) t.bateu -= dt; else t.t += dt; }
    d.toupeiras = d.toupeiras.filter(t => (t.valeu ? t.bateu > 0 : t.t < T_AVISO + T_SOBE + t.fica + T_DESCE));
    const erguidas = () => d.toupeiras.filter(t => !t.valeu && altura(t) > 0.3);

    const bateram = [];
    js.forEach((j, i) => {
      d.cd[i] -= dt; d.quer[i] -= dt;
      if (Math.hypot(j.ent.x, j.ent.y) > 0.2 && d.golpe[i] <= 0) d.dir[i] = Math.hypot(j.vx, j.vz) > 0.3 ? Math.atan2(j.vx, j.vz) : d.dir[i];
      if (j.apertouA > 0) d.quer[i] = T_QUER;
      if (d.golpe[i] > 0) { d.golpe[i] -= dt; if (d.golpe[i] <= 0) bateram.push(i); }
      else if (d.quer[i] > 0 && d.cd[i] <= 0) {
        d.golpe[i] = T_GOLPE; d.quer[i] = 0;
        const alvo = erguidas().filter(t => longe(j, t.b) < ALCANCE).sort((a, b) => longe(j, a.b) - longe(j, b.b))[0];
        if (alvo) d.dir[i] = Math.atan2(BURACOS[alvo.b].x - j.x, BURACOS[alvo.b].z - j.z);
      }
      for (const t of erguidas()) {                 // erguida ela ocupa lugar: o boneco escorrega para o lado e não a esconde
        const b = BURACOS[t.b], r = longe(j, t.b);
        if (r < R_SOLIDO) { const [nx, nz] = r > 1e-6 ? [(j.x - b.x) / r, (j.z - b.z) / r] : [0, 1]; j.x = b.x + nx * R_SOLIDO; j.z = b.z + nz * R_SOLIDO; }
      }
      if (Math.abs(j.x) > LX - 0.8) { j.x = limita(j.x, LX - 0.8); j.vx = 0; }
      if (Math.abs(j.z) > LZ - 0.8) { j.z = limita(j.z, LZ - 0.8); j.vz = 0; }
    });

    const acertou = new Set();
    if (bateram.length) for (const t of erguidas()) {
      const perto = bateram.filter(k => longe(js[k], t.b) < ALCANCE), menor = Math.min(...perto.map(k => longe(js[k], t.b)));
      const iguais = perto.filter(k => longe(js[k], t.b) < menor + 0.05), i = iguais[Math.floor(p.rng() * iguais.length)];       // encostados na toupeira ficam à mesma distância: sorteia
      if (i === undefined) continue;
      if (t.tipo !== 'capacete') acertou.add(i);
      t.valeu = true; t.bateu = T_TONTA;
      d.placar[de(i)] = Math.max(0, d.placar[de(i)] + VALE[t.tipo]);
      d.fx.push({ tipo: t.tipo, i, ...BURACOS[t.b] });
      p.eventos.push(t.tipo === 'capacete' ? 'explosao' : 'moeda');
      p.celular[i] = { ...p.celular[i], vibra: (p.celular[i].vibra ?? 0) + 1 };
    }
    for (const i of bateram) { d.cd[i] = acertou.has(i) ? CD_ACERTO : CD_ERRO; d.fx.push({ tipo: 'golpe', i, x: js[i].x + Math.sin(d.dir[i]) * 1.8, z: js[i].z + Math.cos(d.dir[i]) * 1.8 }); }
    if (bateram.length) p.eventos.push('batida');

    let r;
    if (p.t >= TEMPO) {
      const maior = Math.max(...d.placar);
      r = d.placar.filter(v => v === maior).length > 1 ? -1 : d.placar.indexOf(maior);
      js.forEach(j => { j.vx = j.vz = 0; });        // no resultado a cerca não é mais conferida
    }
    textos(p, r);
    return r;
  },

  camera: () => ({ x: 0, y: 16.8, z: 12.8, ox: 0, oy: 0, oz: -0.5 }),

  monta(c) {
    const { THREE, malha, grupo, pecas, p } = c, TERRA = 0x8a5636, GRAMA = 0x6cb74e, CREME = 0xfff1d8, COUVE = 0x3f8f4a;
    const bola = (r, cor, x, y, z, sx = 1, sy = 1, sz = 1, extra) => { const m = malha(new THREE.SphereGeometry(r, ...(r < 0.4 ? [12, 8] : [20, 14])), cor, extra); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };
    // terra da horta por baixo e gramado aparado em faixas
    const chao = (lx, lz, y, cor, x = 0) => { const m = malha(new THREE.BoxGeometry(lx * 2, 0.04, lz * 2), cor, { roughness: 1 }); m.position.set(x, y, 0); m.castShadow = false; grupo.add(m); };
    chao(LX + 1.3, LZ + 1.3, 0.01, TERRA); chao(LX, LZ, 0.03, GRAMA);
    for (let k = 0; k < 5; k++) chao(LX / 10, LZ, 0.04, 0x7cc65b, -LX + LX * 0.3 + k * LX * 0.4);
    // fileira de repolhos e tomates em volta e cerca de ripas arredondadas por fora
    const jardim = new THREE.Group();
    const planta = (x, z, k) => {
      const g = new THREE.Group();
      if (k % 3 === 2) { g.add(bola(0.36, COUVE, 0, 0.3, 0, 1.1, 0.8, 1.1)); for (const [a, b] of [[-0.25, 0.2], [0.27, 0.12], [0, -0.22]]) g.add(bola(0.2, 0xe2483a, a, 0.55, b, 1, 0.9, 1, { roughness: 0.3 })); }
      else {
        g.add(bola(0.36, 0xa9d873, 0, 0.38, 0));
        for (let f = 0; f < 5; f++) { const a = f * Math.PI * 0.4, m = bola(0.32, COUVE, Math.cos(a) * 0.32, 0.27, Math.sin(a) * 0.32, 1, 0.9, 0.35); m.rotation.y = Math.PI / 2 - a; g.add(m); }
      }
      g.position.set(x, 0, z); g.rotation.y = k; jardim.add(g);
    };
    let k = 0;
    for (let x = -LX - 0.4; x <= LX + 0.5; x += 1.26) for (const s of [-1, 1]) planta(x, s * (LZ + 0.55), k++);
    for (let z = -LZ + 0.9; z < LZ; z += 1.26) for (const s of [-1, 1]) planta(s * (LX + 0.55), z, k++);
    const ripa = (x, z, giro) => { const m = malha(new THREE.CapsuleGeometry(0.17, 0.75, 4, 10), CREME); m.scale.z = 0.5; m.rotation.y = giro; m.position.set(x, 0.5, z); jardim.add(m); };
    const X = LX + 1.3, Z = LZ + 1.3;
    for (let x = -X; x <= X + 0.01; x += X / 14) for (const s of [-1, 1]) ripa(x, s * Z, 0);
    for (let z = -Z + Z / 9; z < Z - 0.1; z += Z / 9) for (const s of [-1, 1]) ripa(s * X, z, Math.PI / 2);
    for (const s of [-1, 1]) for (const [lx, lz, x, z] of [[X * 2, 0.1, 0, s * Z], [0.1, Z * 2, s * X, 0]]) { const m = malha(new THREE.BoxGeometry(lx, 0.14, lz), CREME); m.position.set(x, 0.55, z); jardim.add(m); }
    // são centenas de peças que nunca se mexem: vira uma malha por cor, senão pesa em cada quadro
    const porCor = new Map(); jardim.updateMatrixWorld(true);
    jardim.traverse(m => {
      if (!m.isMesh) return;
      const cor = m.material.color.getHex(), g = m.geometry.applyMatrix4(m.matrixWorld).toNonIndexed(), l = porCor.get(cor) ?? { pos: [], nor: [] };
      l.pos.push(...g.attributes.position.array); l.nor.push(...g.attributes.normal.array); porCor.set(cor, l);
    });
    for (const [cor, l] of porCor) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(l.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(l.nor, 3)); grupo.add(malha(g, cor));
    }

    // buracos: anel de terra fofa com torrões, fundo escuro e o montinho que incha quando vem toupeira
    pecas.montes = BURACOS.map((b, q) => {
      const g = new THREE.Group(), anel = malha(new THREE.TorusGeometry(1.08, 0.33, 10, 28), TERRA, { roughness: 1 }); anel.rotation.x = Math.PI / 2; anel.scale.z = 0.85; anel.position.y = 0.08;
      const fundo = malha(new THREE.CylinderGeometry(1, 1, 0.05, 28), 0x2c1a14, { roughness: 1 }); fundo.position.y = 0.05; fundo.castShadow = false;
      const incha = bola(0.9, 0xa56a43, 0, 0, 0, 1, 0.01, 1, { roughness: 1 });
      g.add(anel, fundo, incha);
      for (let e = 0; e < 7; e++) { const a = e * 0.9 + q; g.add(bola(0.16 + (e % 3) * 0.05, e % 2 ? TERRA : 0xa56a43, Math.cos(a) * 1.3, 0.14, Math.sin(a) * 1.3, 1, 0.8, 1, { roughness: 1 })); }
      g.position.set(b.x, 0.04, b.z); g.userData = { anel, incha }; grupo.add(g); return g;
    });

    // um martelo de madeira por jogador, com as cintas na cor dele
    pecas.martelos = c.bonecos.map((_, i) => {
      const g = new THREE.Group(), braco = new THREE.Group(), cor = times(p) ? c.times[timeDe(p, i)] : c.cores[i], tomba = m => { m.rotation.x = Math.PI / 2; return m; };
      const cabo = malha(new THREE.CylinderGeometry(0.1, 0.12, 1.9, 10), 0xc98b4e); cabo.position.y = 0.85;
      const cabeca = tomba(malha(new THREE.CylinderGeometry(0.4, 0.4, 1, 20), 0xe0a866)); cabeca.position.y = 1.9;
      const cintas = [-1, 1].map(s => { const m = malha(new THREE.TorusGeometry(0.4, 0.11, 8, 22), cor, { roughness: 0.35 }); m.position.set(0, 1.9, s * 0.38); return m; });
      braco.add(cabo, cabeca, ...cintas); braco.position.set(0.85, 0.7, 0.1); g.add(braco); g.userData = { braco, solta: 9 };
      const onda = malha(new THREE.TorusGeometry(1, 0.07, 6, 36), cor, { emissive: cor, emissiveIntensity: 0.6 }); onda.rotation.x = Math.PI / 2; onda.castShadow = false; onda.visible = false; g.userData.onda = onda;
      grupo.add(g, onda); return g;
    });
    const s = new THREE.Shape();
    for (let q = 0; q < 10; q++) { const a = Math.PI / 2 + q * Math.PI / 5, r = q % 2 ? 0.27 : 0.55; s[q ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    pecas.formaEstrela = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.06, bevelSegments: 2 });
    pecas.saltos = []; pecas.visto = p.dados.fx.length; pecas.bola = bola;
  },

  desenha(c, dt, t) {
    const { THREE, malha, p, pecas } = c, { bola } = pecas, d = p.dados;
    const PELO = { comum: 0x5d3d33, dourada: 0xffc21f, capacete: 0x5d3d33 };
    const cria = tipo => () => {
      const g = new THREE.Group(), cor = PELO[tipo], ouro = tipo === 'dourada' ? { emissive: 0xb36b00, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.2 } : { roughness: 0.8 };
      const corpo = malha(new THREE.CapsuleGeometry(0.8, 0.85, 8, 22), cor, ouro); corpo.position.y = 0.95;
      g.add(corpo, bola(0.6, 0xf3d3ae, 0, 0.7, 0.36, 0.95, 1.1, 0.95), bola(0.42, 0xf3d3ae, 0, 1.34, 0.68, 1.15, 0.8, 0.9), bola(0.19, 0xef6a7a, 0, 1.52, 1.02, 1.2, 0.9, 1, { roughness: 0.3 }));
      for (const s of [-1, 1]) {
        g.add(bola(0.2, 0xffffff, s * 0.34, 1.78, 0.62), bola(0.115, 0x17141c, s * 0.32, 1.8, 0.78));
        const pata = new THREE.Group(); pata.add(bola(0.3, cor, 0, 0, 0, 1, 0.65, 1.1, ouro));
        for (const u of [-1, 0, 1]) pata.add(bola(0.09, 0xfff1d8, u * 0.17, -0.02, 0.3, 1, 0.8, 1.5));
        pata.position.set(s * 0.82, 0.62, 0.62); g.add(pata);
      }
      const dente = malha(new THREE.BoxGeometry(0.24, 0.22, 0.08), 0xffffff); dente.position.set(0, 1.08, 1); g.add(dente);
      if (tipo === 'dourada') {
        const aro = malha(new THREE.CylinderGeometry(0.44, 0.4, 0.26, 18, 1, true), 0xfff1d8, { side: THREE.DoubleSide, emissive: 0x6b5a30 }); aro.position.y = 2.25; g.add(aro);
        for (let q = 0; q < 5; q++) { const a = q * Math.PI * 0.4 + 0.3; g.add(bola(0.13, 0xfff1d8, Math.cos(a) * 0.43, 2.47, Math.sin(a) * 0.43, 1, 1.4, 1, { emissive: 0x6b5a30 })); }
      }
      if (tipo === 'capacete') {
        const casco = malha(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x23222e, { roughness: 0.3 }); casco.position.set(0, 1.9, -0.05);
        const aba = malha(new THREE.TorusGeometry(0.9, 0.12, 8, 28), 0xe2483a); aba.rotation.x = Math.PI / 2; aba.position.set(0, 1.93, -0.05);
        const pavio = malha(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 8), 0xfff1d8); pavio.position.set(0.1, 2.95, -0.05); pavio.rotation.z = -0.35;
        const faisca = malha(pecas.formaEstrela, 0xff7a00, { emissive: 0xff3000, emissiveIntensity: 0.3 }); faisca.position.set(0.22, 3.25, -0.05); faisca.rotation.x = -0.6;
        g.add(casco, aba, pavio, faisca); g.userData.faisca = faisca;
      }
      return g;
    };
    pecas.montes.forEach(g => { g.userData.incha.scale.y = 0.01; g.userData.anel.scale.set(1, 1, 0.85); });
    for (const tipo of ['comum', 'dourada', 'capacete']) {
      const lista = d.toupeiras.filter(q => q.tipo === tipo);
      c.pool(tipo, lista.length, cria(tipo)).forEach((g, k) => {
        const q = lista[k]; if (!q) return;
        const b = BURACOS[q.b], m = pecas.montes[q.b].userData, h = altura(q);
        if (q.t < T_AVISO) { const v = q.t / T_AVISO; m.incha.scale.y = 0.2 + v * 0.5 + Math.sin(t * 40) * 0.08; m.anel.scale.set(1 + Math.sin(t * 45) * 0.03, 1, 0.85 + v * 0.3); }
        const tonta = q.bateu > 0, amassa = tonta ? Math.min(1, (T_TONTA - q.bateu) / 0.08) : 0, some = tonta ? Math.max(0, 1 - q.bateu / 0.18) : 0;
        g.visible = q.t >= T_AVISO;
        g.position.set(b.x, tonta ? -some * 1.6 : -3.3 * (1 - h) + 0.05, b.z);
        const estica = q.t - T_AVISO < T_SOBE * 2 ? 1 + Math.sin(Math.min(1, (q.t - T_AVISO) / (T_SOBE * 2)) * Math.PI) * 0.18 : 1 + Math.sin(t * 6 + q.b) * 0.025;
        g.scale.set(1 + amassa * 0.35, tonta ? 1 - amassa * 0.55 : estica, 1 + amassa * 0.35);
        g.rotation.set(-0.22, tonta ? Math.sin(t * 30) * 0.2 : Math.sin(t * 3 + q.b) * 0.25, 0);
        const f = g.userData.faisca; if (f) { f.scale.setScalar(0.6 + Math.abs(Math.sin(t * 18)) * 0.35); f.rotation.z = t * 7; }
      });
    }

    for (; pecas.visto < d.fx.length; pecas.visto++) {
      const e = d.fx[pecas.visto];
      if (e.tipo === 'golpe') { const u = pecas.martelos[e.i].userData; u.solta = 0; u.onda.position.set(p.jogadores[e.i].x, 0.12, p.jogadores[e.i].z); c.particulas(e.x, 0.3, e.z, 0xa56a43, 7, 4); }
      else if (e.tipo === 'capacete') { c.particulas(e.x, 1.5, e.z, 0xff6a00, 18, 8); c.particulas(e.x, 1.5, e.z, 0x23222e, 10, 6); }
      else for (let k = 0; k < VALE[e.tipo]; k++) pecas.saltos.push({ x: e.x + (k - (VALE[e.tipo] - 1) / 2) * 1.3, z: e.z, t: -k * 0.08 });
    }
    pecas.martelos.forEach((g, i) => {
      const u = g.userData, b = c.bonecos[i], j = p.jogadores[i], corpo = b.userData.corpo; u.solta += dt;
      const parado = -0.35 + Math.sin(t * 4 + i) * 0.04, k = 1 - d.golpe[i] / T_GOLPE;
      // puxa para trás, desce de uma vez, segura no chão e volta
      const giro = d.golpe[i] > 0 ? (k < 0.6 ? parado - k / 0.6 * 0.95 : -1.3 + (k - 0.6) / 0.4 * 2.95) : u.solta < 0.1 ? 1.65 : parado + (1.65 - parado) * Math.max(0, 1 - (u.solta - 0.1) / 0.2);
      const golpeando = d.golpe[i] > 0 || u.solta < 0.25;
      if (corpo && p.fase === 'jogando' && golpeando) { corpo.rotation.y = d.dir[i]; b.userData.alvoY = d.dir[i]; }
      g.position.set(j.x, 0, j.z); g.rotation.y = corpo?.rotation.y ?? d.dir[i]; u.braco.rotation.x = giro; u.braco.rotation.z = golpeando ? 0 : -0.45; u.braco.position.x = golpeando ? 0.4 : 0.95;
      const o = u.solta / 0.28; u.onda.visible = o < 1; if (o < 1) u.onda.scale.set(ALCANCE * o + 0.01, ALCANCE * o + 0.01, 1 - o * 0.7);
    });
    pecas.saltos.forEach(s => { s.t += dt * 1.1; });
    pecas.saltos = pecas.saltos.filter(s => s.t < 1);
    c.pool('estrelas', pecas.saltos.length, () => malha(pecas.formaEstrela, 0xffd23f, { emissive: 0xff9000, emissiveIntensity: 0.18, roughness: 0.35 })).forEach((m, k) => {
      const s = pecas.saltos[k]; if (!s) return;
      const q = Math.max(0, s.t);
      m.position.set(s.x, 2 + Math.sin(Math.min(1, q * 1.6) * Math.PI / 2) * 1.8, s.z);
      m.rotation.set(-0.8, 0, Math.sin(q * 9) * 0.25); m.scale.setScalar(Math.min(1, q * 7) * Math.min(1, (1 - q) * 5) * 1.1 + 0.001);
    });
  },
};
