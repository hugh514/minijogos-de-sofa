// Guerra de almofadas (Festa: todos contra todos ou times). Um quarto de noite do pijama, com duas camas e um tapete.
// O joystick anda e aponta; o A dá uma almofadada em arco à frente (segurar carrega: mais força e um pouco mais de alcance).
// Cada acerto passa 1 pena de quem apanhou para quem bateu, e empurra. No fim do tempo vence quem tiver mais penas; com penas
// iguais, quem acertou mais. Sem ninguém no joystick, a almofada mira no rival mais perto.
import { timeDe, quem, RAIO } from '../logica.mjs';

export const TEMPO = 40, PENAS = 5;
const LX = 11, LZ = 7;
export const CAMAS = [-1, 1].map(s => ({ x: s * 8.4, z: -4.3, lx: 2.3, lz: 2.5 }));      // meia-largura e meia-profundidade
const T_CARGA = 0.7, T_RECARGA = 0.45, T_IMUNE = 0.8, T_ESPERA = 0.25;
const T_GOLPE = 0.32, BATE_DE = 0.08, BATE_ATE = 0.22;      // recua, varre (só aí acerta) e volta
const ALCANCE = 2.7, ALCANCE_EXTRA = 0.8, ARCO = 1.2, FORCA = 11, FORCA_EXTRA = 12;
const NOMES_TIMES = ['Time laranja', 'Time roxo'];
const MADEIRA = 0xb57b4e, ESCURA = 0x74452c, INDIGO = 0x3b4685, MENTA = 0x7cc9b5, CREME = 0xfff1da;

const dono = p => i => (p.modo === 'times' ? timeDe(p, i) : i);
const alcance = carga => ALCANCE + ALCANCE_EXTRA * carga;

function celulares(p, fim) {
  const d = p.dados, de = dono(p), times = p.modo === 'times';
  p.jogadores.forEach((_, i) => {
    const t = fim?.[i] ?? `${times ? 'Penas do time' : 'Suas penas'}: ${d.placar[de(i)]}. Segure e solte para bater forte!`;
    if (p.celular[i].texto !== t) p.celular[i] = { ...p.celular[i], texto: t };
  });
}

// Direção do boneco: a do joystick; solto, a do rival mais perto (mira de quem joga com um dedo só).
function aponta(p, i) {
  const j = p.jogadores[i], de = dono(p), sinal = p.mod?.inverte ? -1 : 1;
  let x = j.ent.x * sinal, z = j.ent.y * sinal;
  if (Math.hypot(x, z) < 0.25) {
    let menor = Infinity;
    p.jogadores.forEach((o, k) => {
      const m = Math.hypot(o.x - j.x, o.z - j.z);
      if (de(k) !== de(i) && m < menor) { menor = m; x = o.x - j.x; z = o.z - j.z; }
    });
  }
  const m = Math.hypot(x, z);
  if (m > 1e-6) p.dados.dir[i] = [x / m, z / m];
}

// Acertos do quadro: cada um apanha de um só, o mais perto entre os que estão batendo nele. Primeiro junta todos e depois aplica
// (tira as penas antes de dar), para a ordem dos jogadores não decidir uma troca de golpes no mesmo instante.
function acertos(p) {
  const d = p.dados, de = dono(p), lista = [];
  p.jogadores.forEach((o, k) => {
    if (d.imune[k] > 0) return;
    let melhor = null;
    p.jogadores.forEach((j, i) => {
      const g = d.golpe[i];
      if (!g || g.t < BATE_DE || g.t > BATE_ATE || de(k) === de(i)) return;
      const dx = o.x - j.x, dz = o.z - j.z, m = Math.hypot(dx, dz) || 1;
      if (m > alcance(g.carga) || (dx * g.dir[0] + dz * g.dir[1]) / m < Math.cos(ARCO) || m >= (melhor?.m ?? Infinity)) return;
      melhor = { i, k, m, dx: dx / m, dz: dz / m, forca: g.carga };
    });
    if (melhor) lista.push(melhor);
  });
  for (const { k } of lista) d.placar[de(k)] = Math.max(0, d.placar[de(k)] - 1);
  for (const { i, k, dx, dz, forca } of lista) {
    const o = p.jogadores[k], f = FORCA + FORCA_EXTRA * forca;
    d.placar[de(i)]++; d.acertos[de(i)]++;
    o.vx += dx * f; o.vz += dz * f;
    d.imune[k] = T_IMUNE; d.carga[k] = 0;
    d.fx.push({ tipo: 'acerto', i: k, x: o.x, z: o.z, dx, dz, forca });
    p.eventos.push('batida');
    p.celular[k] = { ...p.celular[k], vibra: (p.celular[k].vibra ?? 0) + 1 };
  }
}

// A cama é um retângulo macio: tira o boneco de cima e devolve um pouco da velocidade.
function cama(j, c) {
  const px = Math.max(c.x - c.lx, Math.min(c.x + c.lx, j.x)), pz = Math.max(c.z - c.lz, Math.min(c.z + c.lz, j.z));
  let nx = j.x - px, nz = j.z - pz, m = Math.hypot(nx, nz);
  if (m >= RAIO) return;
  if (m < 1e-6) { nx = 0; nz = m = 1; }          // caiu bem em cima: sai pelo pé da cama
  nx /= m; nz /= m;
  j.x = px + nx * RAIO; j.z = pz + nz * RAIO;
  const v = j.vx * nx + j.vz * nz;
  if (v < 0) { j.vx -= 1.6 * v * nx; j.vz -= 1.6 * v * nz; }
}

function resultado(p) {
  const d = p.dados, times = p.modo === 'times', de = dono(p);
  const vale = d.placar.map((v, k) => v * 1000 + d.acertos[k]), maior = Math.max(...vale);
  const v = vale.indexOf(maior) === vale.lastIndexOf(maior) ? vale.indexOf(maior) : -1;
  const nome = v < 0 ? '' : times ? NOMES_TIMES[v] : quem(p, v);
  d.aviso = v < 0 ? 'Empate!' : nome + ' venceu!';
  celulares(p, p.jogadores.map((_, i) => (v < 0 ? d.aviso : de(i) !== v ? nome + ' venceu' : times ? 'Seu time venceu!' : 'Você venceu!')));
  return v;
}

export default {
  id: 'almofadas-festa', genero: 'empurra', nome: 'Guerra de almofadas',
  dica: 'Acerte os outros com a almofada e roube as penas deles. Segure o botão para bater mais forte.',
  festa: { min: 2, max: 4, modos: ['vs', 'times'] },
  controle: { modo: 'padrao', a: 'Bate', b: '' }, semDash: true, semPulo: true,
  semNome: true,       // o nome ficaria em cima da almofada
  rotulo: 'penas', duracao: TEMPO, tema: 2,

  inicia(p) {
    const n = p.n, times = p.modo === 'times', donos = times ? 2 : n;
    p.arena = { tipo: 'ret', lx: LX, lz: LZ, parede: true };
    [[-3.6, -2.6], [3.6, -2.6], [-5.5, 4], [5.5, 4]].slice(0, n).forEach(([x, z], i) => Object.assign(p.jogadores[i], { x, z }));
    const zeros = () => Array(n).fill(0);
    p.dados = {
      placar: Array(donos).fill(times ? PENAS * 2 : PENAS), acertos: Array(donos).fill(0),
      dir: p.jogadores.map(j => [-Math.sign(j.x), 0]), carga: zeros(), golpe: Array(n).fill(null), recarga: zeros(), quer: zeros(), imune: zeros(),
      fx: [], aviso: 'Guerra!',
    };
    celulares(p);
  },

  atualiza(p, dt) {
    const d = p.dados;
    d.aviso = p.t < 1.2 ? 'Guerra!' : '';
    d.imune = d.imune.map(v => Math.max(0, v - dt));
    p.jogadores.forEach((j, i) => {
      for (const c of CAMAS) cama(j, c);
      const g = d.golpe[i];
      if (!g) aponta(p, i);
      d.recarga[i] = Math.max(0, d.recarga[i] - dt);
      d.quer[i] = j.apertouA ? T_ESPERA : d.quer[i] - dt;       // toque um pouco antes da hora espera a recarga
      if (g) {
        g.t += dt;
        if (g.t >= T_GOLPE) { d.golpe[i] = null; d.recarga[i] = T_RECARGA; }
      } else if (j.tonto > 0 || j.gelo > 0) d.carga[i] = d.quer[i] = 0;       // preso por item: o motor solta o botão, mas isso não é um golpe
      else if (d.recarga[i] <= 0) {
        if (j.ent.d) d.carga[i] = Math.min(1, d.carga[i] + dt / T_CARGA);
        else if (d.carga[i] > 0 || d.quer[i] > 0) {
          d.golpe[i] = { t: 0, carga: d.carga[i] < 0.25 ? 0 : d.carga[i], dir: d.dir[i] };       // toque comum não conta como carga
          d.carga[i] = d.quer[i] = 0;
          d.fx.push({ tipo: 'golpe' }); p.eventos.push('dash');
        }
      }
      j.turbo = d.carga[i] > 0.25 ? 0.6 : 1;       // carregando anda mais devagar
    });
    acertos(p);
    celulares(p);
    if (p.t >= TEMPO) return resultado(p);
  },

  camera: () => ({ x: 0, y: 17.2, z: 14.6, ox: 0, oy: 0, oz: -0.9 }),

  monta(c) {
    const { THREE, malha, grupo, pecas, p } = c, de = dono(p);
    Object.assign(pecas, { visto: 0, penas: [] });
    const poe = (geo, cor, x, y, z, pai = grupo, extra = {}) => { const m = malha(geo, cor, { roughness: 0.85, ...extra }); m.position.set(x, y, z); m.receiveShadow = true; pai.add(m); return m; };
    // bloco de cantos redondos: l largura, h altura, f fundura; a base fica em y 0
    const bloco = (l, h, f, r = 0.25) => {
      const s = new THREE.Shape(), b = Math.min(0.12, h / 3), x = l / 2 - b, y = f / 2 - b;
      s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
      s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
      return new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 6 }).rotateX(-Math.PI / 2).translate(0, b, 0);
    };
    const estrela = r => {
      const s = new THREE.Shape();
      for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 + Math.PI / 2, q = k % 2 ? r * 0.5 : r; s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
      return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
    };
    // almofada: duas faces infladas com as pontas esticadas
    const fofa = new THREE.BoxGeometry(2, 2, 2, 12, 12, 1), v = fofa.attributes.position;
    for (let k = 0; k < v.count; k++) {
      const x = v.getX(k), y = v.getY(k);
      v.setXYZ(k, x * (0.86 + 0.14 * y * y), y * (0.86 + 0.14 * x * x), Math.sign(v.getZ(k)) * 0.62 * ((1 - x * x) * (1 - y * y)) ** 0.42);
    }
    fofa.computeVertexNormals();

    // piso de tábuas e tapete
    for (let k = 0; k < 10; k++) {
      const t = poe(new THREE.BoxGeometry(LX * 2, 0.06, 1.36), k % 2 ? MADEIRA : 0xa86f45, 0, 0.02, -LZ + 0.7 + k * 1.4); t.castShadow = false;
    }
    const chato = (geo, cor, y, x = 0, z = 1.2) => { const m = poe(geo, cor, x, y, z); m.castShadow = false; return m; };
    chato(new THREE.CylinderGeometry(1, 1, 0.08, 56), CREME, 0.07).scale.set(7.2, 1, 4.6);
    chato(new THREE.CylinderGeometry(1, 1, 0.08, 56), INDIGO, 0.09).scale.set(6.8, 1, 4.2);
    chato(new THREE.RingGeometry(0.86, 0.9, 56).rotateX(-Math.PI / 2), MENTA, 0.14).scale.set(6.8, 1, 4.2);
    for (let k = 0; k < 44; k++) {       // franja
      const a = k * Math.PI / 22, f = chato(new THREE.CapsuleGeometry(0.07, 0.3, 3, 6).rotateX(Math.PI / 2), CREME, 0.08, Math.cos(a) * 7.35, 1.2 + Math.sin(a) * 4.75);
      f.rotation.y = Math.PI / 2 - a;
    }
    const lua = new THREE.Shape(); lua.absarc(0, 0, 1.3, 0.75, Math.PI * 2 - 0.75, false); lua.absarc(0.95, 0, 0.9, Math.PI * 2 - 1.8, 1.8, true);
    chato(new THREE.ShapeGeometry(lua, 24).rotateX(-Math.PI / 2), CREME, 0.145, -0.3);
    for (const [x, z, r] of [[-3.8, 0.2, 0.42], [3.5, 0, 0.5], [2, 3.2, 0.34], [-2.8, 3, 0.36], [4.6, 2, 0.28]]) chato(estrela(r), CREME, 0.145, x, z);

    // rodapé de madeira por cima do muro do motor, parede de trás listrada e luzinhas
    const lado = new THREE.CapsuleGeometry(0.36, LZ * 2, 4, 10).rotateX(Math.PI / 2), frente = new THREE.CapsuleGeometry(0.36, LX * 2, 4, 10).rotateZ(Math.PI / 2);
    for (const s of [-1, 1]) {
      poe(new THREE.BoxGeometry(0.6, 0.75, LZ * 2 + 0.6), ESCURA, s * (LX + 0.2), 0.37, 0); poe(lado, ESCURA, s * (LX + 0.2), 0.72, 0);
      for (const [z, h] of [[LZ + 0.15, 1.7], [-LZ - 0.15, 3.1]]) {
        poe(new THREE.CylinderGeometry(0.46, 0.5, h, 16), ESCURA, s * (LX + 0.15), h / 2, z).castShadow = false;
        poe(new THREE.SphereGeometry(0.5, 18, 12), CREME, s * (LX + 0.15), h + 0.2, z);
      }
    }
    poe(new THREE.BoxGeometry(LX * 2 + 0.6, 0.75, 0.6), ESCURA, 0, 0.37, LZ + 0.2); poe(frente, ESCURA, 0, 0.72, LZ + 0.2);
    for (let k = 0; k < 16; k++) poe(new THREE.BoxGeometry(1.44, 2.9, 0.7), k % 2 ? INDIGO : 0x4a569b, -LX + 0.2 + k * 1.44, 1.45, -LZ - 0.2);
    poe(frente, CREME, 0, 2.95, -LZ - 0.2);
    pecas.luzes = Array.from({ length: 17 }, (_, k) => {
      const q = (k % 4) / 4, l = poe(new THREE.SphereGeometry(0.17, 12, 8), 0xffe39a, -LX + 1 + k * 1.25, 2.55 - Math.sin(q * Math.PI) * 0.75, 0.3 - LZ, grupo, { emissive: 0xffc54a, emissiveIntensity: 1 });
      l.castShadow = false; return l;
    });

    // camas: estrado, colchão, coberta de bolinhas com dobra, travesseiro e um urso em cada uma
    for (const { x, z, lx, lz } of CAMAS) {
      const g = new THREE.Group(), s = Math.sign(x); g.position.set(x, 0, z); grupo.add(g);
      poe(bloco(lx * 2, 0.55, lz * 2), ESCURA, 0, 0.1, 0, g);
      poe(bloco(lx * 2 - 0.25, 0.6, lz * 2 - 0.25, 0.4), CREME, 0, 0.55, 0, g);
      poe(bloco(lx * 2 - 0.05, 0.62, lz * 1.25, 0.4), MENTA, 0, 0.62, lz * 0.36, g);
      poe(new THREE.CapsuleGeometry(0.2, lx * 2 - 0.6, 4, 10).rotateZ(Math.PI / 2), CREME, 0, 1.2, -lz * 0.27, g);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
        const m = poe(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16), CREME, -1.4 + a * 1.4 + (b % 2) * 0.35 - 0.17, 1.25, 0.15 + b * 0.8, g); m.castShadow = false;
      }
      poe(bloco(lx * 2, 1.9, 0.4), ESCURA, 0, 0, -lz + 0.1, g); poe(bloco(lx * 2, 0.95, 0.35), ESCURA, 0, 0, lz - 0.12, g);
      for (const q of [-1, 1]) poe(new THREE.SphereGeometry(0.26, 14, 10), CREME, q * (lx - 0.25), 2.05, -lz + 0.1, g);
      const tr = poe(fofa, 0xffffff, -s * 0.95, 1.4, -lz + 1.05, g); tr.scale.set(0.95, 0.7, 0.6); tr.rotation.x = -1.2;
      const urso = new THREE.Group(); urso.position.set(s * 1.05, 1.15, -lz + 1.2); urso.rotation.y = -s * 0.4; g.add(urso);
      const bola = (r, cor, a, b, q) => poe(new THREE.SphereGeometry(r, 16, 12), cor, a, b, q, urso);
      bola(0.46, MADEIRA, 0, 0.4, 0); bola(0.42, MADEIRA, 0, 1.05, 0.05); bola(0.19, CREME, 0, 0.98, 0.42); bola(0.07, 0x2a1a14, 0, 1.03, 0.6);
      for (const q of [-1, 1]) { bola(0.17, MADEIRA, q * 0.33, 1.4, 0); bola(0.19, MADEIRA, q * 0.4, 0.15, 0.4); bola(0.16, MADEIRA, q * 0.5, 0.6, 0.2); bola(0.055, 0x2a1a14, q * 0.16, 1.17, 0.41); }
    }

    // almofada de cada um: creme, com debrum e estrela na cor do dono, presa a um eixo que gira em volta do boneco
    pecas.armas = p.jogadores.map((_, i) => {
      const cor = p.modo === 'times' ? c.times[de(i)] : c.cores[i], eixo = new THREE.Group(), alm = new THREE.Group();
      poe(fofa, CREME, 0, 0, 0, alm, { emissive: CREME, emissiveIntensity: 0.12 });
      const pts = Array.from({ length: 48 }, (_, k) => {        // contorno da fofa
        const q = k / 12, e = Math.floor(q), u = (q - e) * 2 - 1, f = 0.86 + 0.14 * u * u;
        return new THREE.Vector3(...[[u, -f], [f, u], [-u, f], [-f, -u]][e], 0);
      });
      poe(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.2), 96, 0.11, 8, true), cor, 0, 0, 0, alm, { emissive: cor, emissiveIntensity: 0.25 });
      for (const s of [-1, 1]) { const e = poe(estrela(0.42).rotateX(Math.PI / 2), cor, 0, 0, s * 0.63, alm, { emissive: cor, emissiveIntensity: 0.25 }); if (s < 0) e.rotation.y = Math.PI; }
      eixo.add(alm); grupo.add(eixo);
      const arco = malha(new THREE.RingGeometry(0.35, 1, 28, 1, -Math.PI / 2 - ARCO, ARCO * 2).rotateX(-Math.PI / 2), cor, { transparent: true, opacity: 0, depthWrite: false, emissive: cor, emissiveIntensity: 0.6 });
      arco.castShadow = false; grupo.add(arco);
      return { eixo, alm, arco, giro: 0, lado: -1 };
    });
  },

  desenha(c, dt, t) {
    const { THREE, malha, pecas, p } = c, d = p.dados;
    pecas.luzes.forEach((l, k) => { l.material.emissiveIntensity = 0.8 + Math.sin(t * 2.2 + k * 1.9) * 0.45; });
    p.jogadores.forEach((j, i) => {
      const { eixo, alm, arco } = pecas.armas[i], g = d.golpe[i], q = p.fase !== 'jogando' ? 0 : g ? g.carga : d.carga[i], [dx, dz] = g?.dir ?? d.dir[i], frente = Math.atan2(dx, dz);
      const p1 = pecas.armas[i]; if (!g && Math.abs(dx) > 0.25) p1.lado = Math.sign(dx);      // na mão mais longe da câmera, para não tapar o rosto
      // giro da almofada em volta do corpo: descansa do lado, carrega indo para trás, varre a frente toda
      let giro = -1.25, alto = 0.95, raio = 1.15, tomba = 0.7;
      if (g) {
        const k = Math.max(0, Math.min(1, (g.t - 0.05) / (BATE_ATE - 0.05)));
        giro = -2.3 + 3.9 * k * k * (3 - 2 * k); raio = 1.2 + Math.sin(k * Math.PI) * (0.7 + 0.5 * q); alto = 1.3 - 0.3 * k; tomba = 0.9;
      } else if (q > 0) { giro = -1.25 - q * 1.1; alto = 0.95 + q * 0.75; tomba = 0.7 + q * 0.3; if (q >= 1) giro += Math.sin(t * 45) * 0.06; }
      giro *= -p1.lado; p1.giro = g ? giro : p1.giro + (giro - p1.giro) * Math.min(1, dt * 12);
      eixo.position.set(j.x, j.y, j.z); eixo.rotation.y = frente + p1.giro; eixo.visible = j.vivo;
      alm.position.set(0, alto + Math.sin(t * 3 + i) * 0.04, raio); alm.rotation.set(-tomba, g ? 0.3 * p1.lado : 0, 0.35 * p1.lado, 'YXZ');       // face sempre virada um pouco para cima: a câmera vê a almofada, não a quina
      const inc = 1 + q * 0.3; alm.scale.set((g ? 0.9 : 0.72) * inc, (g ? 1 : 0.8) * inc, 0.75 * inc);
      const corpo = c.bonecos[i].userData?.corpo;
      if (corpo && p.fase === 'jogando') corpo.rotation.y = frente + (g ? p1.giro * 0.35 : q * 0.6 * p1.lado);       // torce o tronco com o golpe
      arco.position.set(j.x, 0.17, j.z); arco.rotation.y = frente; arco.scale.setScalar(alcance(q));
      arco.material.opacity = p.fase !== 'jogando' ? 0 : g ? 0.85 * (1 - g.t / T_GOLPE) : q > 0.25 ? 0.15 + q * 0.25 : 0;
    });

    for (; pecas.visto < d.fx.length; pecas.visto++) {
      const e = d.fx[pecas.visto];
      if (e.tipo !== 'acerto') continue;
      c.som(150, 0.16, 'sine', 0.16); c.som(520 + e.forca * 200, 0.09, 'triangle', 0.08);
      const mola = c.bonecos[e.i].userData?.anim; if (mola) mola.sv = -9 - 4 * e.forca;       // amassa o boneco no impacto (a mola da tela devolve)
      for (let k = 0; k < 8 + e.forca * 6; k++) {
        const a = Math.random() * Math.PI * 2, f = 3 + Math.random() * 3;
        pecas.penas.push({ x: e.x + Math.cos(a) * 0.9, y: 0.8 + Math.random(), z: e.z + Math.sin(a) * 0.9, vx: e.dx * 3 + Math.cos(a) * f, vy: 2 + Math.random() * 4, vz: e.dz * 3 + Math.sin(a) * f, a, fase: Math.random() * 6 });
      }
      if (pecas.penas.length > 80) pecas.penas.splice(0, pecas.penas.length - 80);        // as mais velhas somem do chão
    }
    // penas: sobem com o golpe, caem planando de um lado para o outro e ficam no chão
    if (!pecas.pluma) {
      const s = new THREE.Shape(); s.moveTo(0, -0.42); s.bezierCurveTo(0.24, -0.15, 0.2, 0.28, 0, 0.42); s.bezierCurveTo(-0.14, 0.25, -0.2, -0.15, 0, -0.42);
      const geo = pecas.pluma = new THREE.ShapeGeometry(s, 8), v = geo.attributes.position;
      for (let k = 0; k < v.count; k++) v.setZ(k, v.getY(k) ** 2 * 0.6);
      geo.rotateX(-Math.PI / 2);
    }
    const ms = c.pool('plumas', pecas.penas.length, () => malha(pecas.pluma, 0xffffff, { side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.25 }));
    pecas.penas.forEach((f, k) => {
      const m = ms[k], solta = f.y > 0.2;
      if (solta) {
        f.vy = Math.max(-1.5, f.vy - 14 * dt); const at = Math.exp(-2 * dt); f.vx *= at; f.vz *= at;
        f.x += (f.vx + Math.sin(t * 4 + f.fase) * 0.9) * dt; f.z += f.vz * dt; f.y = Math.max(0.2, f.y + f.vy * dt);
        f.x = Math.max(-LX + 0.4, Math.min(LX - 0.4, f.x)); f.z = Math.max(-LZ + 0.4, Math.min(LZ - 0.4, f.z));
      }
      m.position.set(f.x, f.y, f.z); m.rotation.set(solta ? Math.sin(t * 5 + f.fase) * 0.6 : 0, f.a, solta ? Math.cos(t * 4 + f.fase) * 0.6 : 0);
    });
  },
};
