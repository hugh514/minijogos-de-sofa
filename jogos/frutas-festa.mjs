// Luta de frutas (Festa: todos contra todos ou times). Frutas de brinquedo, com luvas, lutam em cima de uma tábua de cozinha
// sem parede. A dá soco (três seguidos fazem o combo e o terceiro joga longe) e, no ar, vira mergulho com impacto em volta;
// B pula. Quanto mais dano a fruta tem, mais longe ela voa. Cair custa 1 das 3 vidas. Quem fica sem vidas vira fantasma e joga
// caroços da borda. Vence o último de pé; no tempo, quem tem mais vidas e depois menos dano. A fruta é só enfeite: a regra é igual.
import { posicionaRoda, timeDe, quem, RAIO } from '../logica.mjs';

export const TEMPO = 50, VIDAS = 3, LX = 10, LZ = 6;
const CANTO = 1.6, PULO = 10, ANDA = 0.8, LUGARES = [[-5, -2.5], [5, -2.5], [-5, 2.5], [5, 2.5]];
const BORDA_X = LX + 1.5, BORDA_Z = LZ + 1.3;      // por onde o fantasma anda
const T_JANELA = 0.4, T_VOLTA = 1, T_PROTEGE = 2.4, T_CAROCO = 1.2;
// força cresce com o dano: força * (1 + dano / cresce). de e ate: quando acerta; dura: quando acaba.
const SOCO = { dano: 6, forca: 4, cresce: 250, preso: 0.34, alcance: 2.6, arco: 1.1, de: 0.07, ate: 0.17, dura: 0.26 };
const GOLPES = {
  soco0: SOCO, soco1: SOCO,
  soco2: { dano: 12, forca: 7.5, cresce: 55, sobe: 5, preso: 0.5, alcance: 2.8, arco: 1.2, de: 0.1, ate: 0.22, dura: 0.5 },
  garfo: { dano: 17, forca: 11, cresce: 55, sobe: 6, preso: 0.6, alcance: 4.2, arco: 0.5, de: 0.16, ate: 0.3, dura: 0.55 },
  rolo: { dano: 17, forca: 11, cresce: 55, sobe: 6, preso: 0.6, alcance: 3.2, arco: 1.7, de: 0.16, ate: 0.3, dura: 0.55 },
  mergulho: { dano: 9, forca: 5.5, cresce: 55, sobe: 5, preso: 0.45, alcance: 2.8 },
  caroco: { dano: 4, forca: 4, cresce: 150, preso: 0.15 },
};
const NOMES_TIMES = ['Time laranja', 'Time roxo'];

const PINTURAS = {};       // pontos das texturas, pintados uma vez só: a arena é montada a cada rodada

const dono = p => i => (p.modo === 'times' ? timeDe(p, i) : i);
const prende = (v, m) => Math.max(-m, Math.min(m, v));
const fora = j => Math.hypot(Math.max(0, Math.abs(j.x) - LX + CANTO), Math.max(0, Math.abs(j.z) - LZ + CANTO)) > CANTO - 0.1;

function rivalPerto(p, i, x, z, raio = Infinity) {
  const de = dono(p); let melhor = -1;
  p.jogadores.forEach((o, k) => {
    const m = Math.hypot(o.x - x, o.z - z);
    if (o.vivo && de(k) !== de(i) && m < raio) { raio = m; melhor = k; }
  });
  return melhor;
}
function normal(x, z, reserva) { const m = Math.hypot(x, z); return m < 1e-6 ? reserva : [x / m, z / m]; }

function acerta(p, i, k, tipo, dx, dz) {
  const d = p.dados, de = dono(p), g = GOLPES[tipo], l = d.lutas[k], j = p.jogadores[k];
  if (!j.vivo || l.imune > 0 || de(i) === de(k)) return false;
  const [nx, nz] = normal(dx, dz, d.lutas[i].dir);
  l.dano = Math.min(999, l.dano + g.dano);
  const f = g.forca * (1 + l.dano / g.cresce);
  j.vx = nx * f; j.vz = nz * f;
  if (g.sobe) { j.vy = g.sobe; l.imune = 0.3; }
  Object.assign(l, { golpe: null, mergulho: false, fila: 0, preso: g.preso, solto: 0.9 });
  d.fx.push({ tipo: 'acerto', i, k, golpe: tipo, forte: !!g.sobe, x: j.x, y: j.y + 1.2, z: j.z, dx: nx, dz: nz });
  p.eventos.push('batida');
  p.celular[k] = { ...p.celular[k], vibra: (p.celular[k].vibra ?? 0) + 1 };
  return true;
}

function cai(p, i) {
  const j = p.jogadores[i], l = p.dados.lutas[i];
  j.vivo = false; j.vy = 3;
  Object.assign(l, { vidas: l.vidas - 1, dano: 0, volta: T_VOLTA, golpe: null, mergulho: false, item: null, passo: 0, janela: 0, fila: 0 });
  p.dados.fx.push({ tipo: 'caiu', k: i }); p.eventos.push('queda');
}
function renasce(p, i) {       // cai do alto no ponto mais longe dos outros
  const livre = ([x, z]) => Math.min(99, ...p.jogadores.map((o, k) => (k !== i && o.vivo ? Math.hypot(o.x - x, o.z - z) : 99)));
  const [x, z] = [[0, 0], ...LUGARES].reduce((a, b) => (livre(b) > livre(a) ? b : a));
  Object.assign(p.jogadores[i], { x, z, y: 6, vx: 0, vz: 0, vy: 0, vivo: true });
  Object.assign(p.dados.lutas[i], { imune: T_PROTEGE, preso: 0, solto: 0 });
}

function fantasma(p, i, dt) {
  const d = p.dados, j = p.jogadores[i], l = d.lutas[i], s = p.mod?.inverte ? -1 : 1;
  if (!l.fantasma) { l.fantasma = true; l.recarga = 0.5; p.celular[i] = { ...p.celular[i], a: 'Caroço', b: '' }; }
  j.vivo = false;
  let x = prende(prende(j.x, BORDA_X) + j.ent.x * s * 9 * dt, BORDA_X), z = prende(prende(j.z, BORDA_Z) + j.ent.y * s * 9 * dt, BORDA_Z);
  if (BORDA_X - Math.abs(x) < BORDA_Z - Math.abs(z)) x = Math.sign(x || 1) * BORDA_X; else z = Math.sign(z || 1) * BORDA_Z;
  Object.assign(j, { x, z, y: 1, vx: 0, vz: 0, vy: 0 });
  const k = rivalPerto(p, i, x, z);
  if (k < 0) return;
  const o = p.jogadores[k]; l.dir = normal(o.x - x, o.z - z, l.dir);
  if (j.apertouA && l.recarga <= 0) {
    l.recarga = T_CAROCO; d.carocos.push({ x, z, de: i, dir: l.dir, t: 0 }); p.eventos.push('dash');
  }
}

function comecaGolpe(p, i) {
  const l = p.dados.lutas[i], j = p.jogadores[i];
  if (l.item) { l.golpe = { tipo: l.item }; l.item = null; l.passo = 0; l.janela = 0; }
  else { l.passo = l.janela > 0 ? (l.passo + 1) % 3 : 0; l.golpe = { tipo: 'soco' + l.passo }; l.janela = GOLPES[l.golpe.tipo].dura + T_JANELA; }
  // mira: o joystick manda, com ajuda para o rival perto que está mais ou menos na frente
  const k = rivalPerto(p, i, j.x, j.z, 4.2);
  if (k >= 0) {
    const o = p.jogadores[k], n = normal(o.x - j.x, o.z - j.z, l.dir);
    if (Math.hypot(j.ent.x, j.ent.y) < 0.25 || n[0] * l.dir[0] + n[1] * l.dir[1] > 0.35) l.dir = n;
  }
  Object.assign(l.golpe, { t: 0, dir: l.dir, pegou: [] }); l.fila = 0; l.imune = 0;      // quem ataca abre mão da proteção
  j.vx += l.dir[0] * 5; j.vz += l.dir[1] * 5;
  p.eventos.push('dash');
}

function luta(p, i, dt) {
  const d = p.dados, j = p.jogadores[i], l = d.lutas[i], s = p.mod?.inverte ? -1 : 1, chao = j.y <= 0;
  if (chao && l.chao && l.solto <= 0) {       // andando sozinha, a fruta se equilibra na beira: só cai por golpe, pulo ou mergulho
    const bx = Math.max(0, Math.abs(j.x) - LX + CANTO), bz = Math.max(0, Math.abs(j.z) - LZ + CANTO), m = Math.hypot(bx, bz), volta = m - CANTO + 0.4;
    if (volta > 0) {
      const nx = bx / m * Math.sign(j.x), nz = bz / m * Math.sign(j.z), v = Math.max(0, j.vx * nx + j.vz * nz);
      j.x -= nx * volta; j.z -= nz * volta; j.vx -= nx * v; j.vz -= nz * v;
    }
  }
  if (chao && fora(j)) return cai(p, i);       // arremessado, ou pousou fora
  l.chao = chao;
  if (l.mergulho && chao) {
    l.mergulho = false; l.recarga = 0.45;
    d.fx.push({ tipo: 'mergulho', i, x: j.x, z: j.z }); p.eventos.push('batida');
    p.jogadores.forEach((o, k) => { if (k !== i && o.y < 1.2 && Math.hypot(o.x - j.x, o.z - j.z) < GOLPES.mergulho.alcance) d.batidas.push([i, k, 'mergulho', o.x - j.x, o.z - j.z]); });
  }
  if (!l.golpe && Math.hypot(j.ent.x, j.ent.y) > 0.25) l.dir = normal(j.ent.x * s, j.ent.y * s, l.dir);
  if (l.preso <= 0 && !l.mergulho) {
    if (j.apertouA) l.fila = 0.25;
    if (j.apertouB && chao && !l.golpe) { j.vy = PULO; p.eventos.push('pulo'); }
    else if (l.fila > 0 && !l.golpe && l.recarga <= 0) {
      if (chao) comecaGolpe(p, i);
      else if (l.solto > 0) l.fila = 0;       // arremessado não mergulha: só quem pulou
      else if (j.y > 0.4) { l.mergulho = true; l.fila = 0; l.imune = 0; j.vy = -20; j.vx += l.dir[0] * 4; j.vz += l.dir[1] * 4; p.eventos.push('dash'); }
    }
  }
  const g = l.golpe, regra = g && GOLPES[g.tipo];
  if (g) {
    g.t += dt;
    if (g.t >= regra.de && g.t <= regra.ate) p.jogadores.forEach((o, k) => {
      const dx = o.x - j.x, dz = o.z - j.z, m = Math.hypot(dx, dz) || 1;
      if (k === i || g.pegou.includes(k) || Math.abs(o.y - j.y) > 1.4 || m > regra.alcance || (dx * g.dir[0] + dz * g.dir[1]) / m < Math.cos(regra.arco)) return;
      d.batidas.push([i, k, g.tipo, dx, dz]); g.pegou.push(k);
    });
    if (g.t >= regra.dura) l.golpe = null;
  }
  j.turbo = l.preso > 0 ? 0 : l.golpe ? 0.3 : ANDA;
}

function itens(p, dt) {
  const d = p.dados;
  if ((d.proximo -= dt) <= 0) {
    d.proximo = 5 + p.rng() * 2;
    if (d.itens.length < 2) d.itens.push({ tipo: ['garfo', 'suco', 'rolo'][d.saiu++ % 3], x: (d.itens[0] ? -Math.sign(d.itens[0].x) : p.rng() < 0.5 ? -1 : 1) * (1 + p.rng() * (LX - 3.5)), z: (p.rng() * 2 - 1) * (LZ - 2), t: 0 });
  }
  d.itens = d.itens.filter(q => {
    q.t += dt;
    const k = q.t < 0.5 ? -1 : p.jogadores.findIndex((j, i) => j.vivo && j.y < 1.2 && Math.hypot(j.x - q.x, j.z - q.z) < RAIO + 0.8 && (q.tipo === 'suco' || !d.lutas[i].item));
    if (k < 0) return true;
    const l = d.lutas[k];
    if (q.tipo === 'suco') l.dano = Math.max(0, l.dano - 25); else l.item = q.tipo;
    d.fx.push({ tipo: 'pegou', k, item: q.tipo }); p.eventos.push('moeda');
    return false;
  });
  d.carocos = d.carocos.filter(q => {
    q.t += dt; q.x += q.dir[0] * 13 * dt; q.z += q.dir[1] * 13 * dt;
    const k = p.jogadores.findIndex((j, i) => j.vivo && j.y < 1.6 && Math.hypot(j.x - q.x, j.z - q.z) < RAIO + 0.4 && dono(p)(i) !== dono(p)(q.de));
    if (k >= 0) acerta(p, q.de, k, 'caroco', q.dir[0], q.dir[1]);
    return k < 0 && q.t < 2;
  });
}

function mostra(p, fim) {       // placar no alto da TV, selos e o texto de cada celular
  const d = p.dados, de = dono(p), times = p.modo === 'times';
  d.placar.fill(0); d.lutas.forEach((l, i) => { d.placar[de(i)] += l.vidas; });
  d.inventario = d.lutas.map(l => (l.vidas <= 0 ? ['Fantasma'] : times ? [`Vidas ${l.vidas}`, `Dano ${l.dano}`] : [`Dano ${l.dano}`]));
  d.lutas.forEach((l, i) => {
    const t = fim?.[i] ?? (l.vidas <= 0 ? 'Você virou fantasma! Ande pela borda e jogue caroços.'
      : `Dano ${l.dano}%, ${l.vidas} ${l.vidas === 1 ? 'vida' : 'vidas'}. ${l.item ? `Você pegou o ${l.item}: soque!` : 'Pule e soque no ar para mergulhar.'}`);
    if (p.celular[i].texto !== t) p.celular[i] = { ...p.celular[i], texto: t };
  });
}
function resultado(p, v) {
  const times = p.modo === 'times', de = dono(p), nome = v < 0 ? '' : times ? NOMES_TIMES[v] : quem(p, v);
  p.dados.aviso = v < 0 ? 'Empate!' : nome + ' venceu!';
  mostra(p, p.jogadores.map((_, i) => (v < 0 ? 'Empate!' : de(i) !== v ? nome + ' venceu' : times ? 'Seu time venceu!' : 'Você venceu!')));
  return v;
}

export default {
  id: 'frutas-festa', genero: 'empurra', nome: 'Luta de frutas',
  dica: 'Soque as outras frutas para fora da tábua. Quanto mais dano, mais longe elas voam!',
  festa: { min: 2, max: 4, modos: ['vs', 'times'] },
  controle: { modo: 'padrao', a: 'Soca', b: 'Pula' }, semDash: true, semPulo: true,      // o pulo é daqui: atordoado não pula
  semNome: true, rotulo: 'vidas', duracao: TEMPO, tema: 0,

  inicia(p) {
    const n = p.n, donos = p.modo === 'times' ? 2 : n;
    p.arena = { tipo: 'ret', lx: LX - 1, lz: LZ - 1, parede: false };       // a caixa embaixo da tábua; a queda é daqui
    p.jogadores.forEach((j, i) => { [j.x, j.z] = LUGARES[i]; });
    if (n === 2) p.jogadores.forEach(j => { j.z = 0; });
    if (n === 3) posicionaRoda(p, 4.8);       // ninguém larga isolado
    p.dados = {
      lutas: p.jogadores.map(j => ({ vidas: VIDAS, dano: 0, dir: normal(-j.x, -j.z, [0, 1]), golpe: null, passo: 0, janela: 0, fila: 0, preso: 0, solto: 0, imune: 0, recarga: 0, volta: 0, mergulho: false, item: null, fantasma: false, chao: true })),
      placar: Array(donos).fill(0), itens: [], carocos: [], batidas: [], proximo: 4, saiu: Math.floor(p.rng() * 3), fx: [], aviso: 'Lutem!',
    };
    mostra(p);
  },

  atualiza(p, dt) {
    const d = p.dados, de = dono(p);
    d.aviso = p.t < 1.2 ? 'Lutem!' : '';
    p.jogadores.forEach((j, i) => {
      const l = d.lutas[i];
      for (const k of ['janela', 'fila', 'preso', 'solto', 'imune', 'recarga', 'volta']) l[k] = Math.max(0, l[k] - dt);
      if (j.vivo && l.vidas > 0) luta(p, i, dt);
      else if (l.volta <= 0) l.vidas > 0 ? renasce(p, i) : fantasma(p, i, dt);
    });
    for (const b of d.batidas.splice(0)) acerta(p, ...b);       // só depois de todos: no mesmo quadro os dois golpes valem
    itens(p, dt);
    mostra(p);
    const dePe = [...new Set(d.lutas.flatMap((l, i) => (l.vidas > 0 ? [de(i)] : [])))];
    if (dePe.length < 2) return resultado(p, dePe[0] ?? -1);
    if (p.t >= TEMPO) {
      const vale = d.placar.map(v => v * 1e5); d.lutas.forEach((l, i) => { vale[de(i)] -= l.dano; });
      const maior = Math.max(...vale), v = vale.indexOf(maior);
      return resultado(p, v === vale.lastIndexOf(maior) ? v : -1);
    }
  },

  // baixa e perto; abre e fecha para caber todo mundo
  camera(p) {
    const xs = p.jogadores.map(j => prende(j.x, BORDA_X)), zs = p.jogadores.map(j => prende(j.z, BORDA_Z));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, D = Math.max(15, (hx + 1.6) / 0.74 + hz * 0.82, (hz * 0.57 + 2.5) / 0.33 + hz * 0.6);
    return { x, y: 0.8 + D * 0.57, z: z + D * 0.822, ox: x, oy: p.fase === 'resultado' ? 2.6 : 0.8, oz: z - 0.4 };       // no fim desce a cena: a faixa de quem venceu cobre o alto da tela
  },

  monta(c) {
    const { THREE, malha, grupo, pecas, p } = c, de = dono(p);
    const poe = (geo, cor, x, y, z, pai = grupo, extra = {}) => { const m = malha(geo, cor, { roughness: 0.5, ...extra }); m.position.set(x, y, z); pai.add(m); return m; };
    const SRGB = THREE.LinearSRGBColorSpace;       // lê o hex sem converter: a textura já é gravada em sRGB
    const pinta = (nome, w, h, cor) => {       // textura feita ponto a ponto (sem canvas: o teste roda no node)
      let px = PINTURAS[nome];
      if (!px) {
        px = PINTURAS[nome] = new Uint8Array(w * h * 4); const k = new THREE.Color();
        for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const q = cor((x + 0.5) / w, (y + 0.5) / h), { r, g, b } = q.isColor ? q : k.setHex(q, SRGB); px[o] = r * 255; px[o + 1] = g * 255; px[o + 2] = b * 255; px[o + 3] = 255; }
      }
      const t = new THREE.DataTexture(px, w, h); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
      return t;
    };
    const esfera = r => new THREE.SphereGeometry(r, 32, 24), vareta = (r, h) => new THREE.CapsuleGeometry(r, h, 6, 14);

    // ---------- a tábua: nogueira em ripas, com canaleta, cantos redondos e furo de pendurar ----------
    const forma = (x, z, r) => { const s = new THREE.Shape(); s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.absarc(x - r, -z + r, r, -Math.PI / 2, 0); s.lineTo(x, z - r); s.absarc(x - r, z - r, r, 0, Math.PI / 2); s.lineTo(-x + r, z); s.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -z + r); s.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5); return s; };
    const corpo = new THREE.ExtrudeGeometry(forma(LX - 0.15, LZ - 0.15, CANTO), { depth: 0.8, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 4, curveSegments: 12 }).rotateX(-Math.PI / 2);
    poe(corpo, 0xe2b777, 0, -0.93, 0);
    const TONS = [0x7d4a2c, 0x8f5a36, 0x74432a, 0x865031, 0x96603b, 0x7a4830], tom = new THREE.Color(), escuro = new THREE.Color().setHex(0x3a1e14, SRGB), claro = new THREE.Color().setHex(0xf0c890, SRGB);
    const veio = pinta('tabua', 1000, 600, (u, v) => {
      const x = (u - 0.5) * 2 * LX, z = (v - 0.5) * 2 * LZ, r = Math.floor(v * 8), corte = Math.floor((x + 40 + r * 3.7) / 7.4);
      tom.setHex(TONS[(r * 5 + corte * 7) % 6], SRGB).lerp(escuro, 0.1 + 0.1 * Math.sin(z * 26 + Math.sin(x * 0.7 + r * 2) * 3 + Math.sin(x * 2.3) * 0.6));
      const beira = LX - Math.abs(x) < CANTO + 0.7 && LZ - Math.abs(z) < CANTO + 0.7 ? CANTO + 0.7 - Math.hypot(CANTO + 0.7 - LX + Math.abs(x), CANTO + 0.7 - LZ + Math.abs(z)) : Math.min(LX - Math.abs(x), LZ - Math.abs(z));
      if (Math.abs(beira - 0.85) < 0.13) tom.lerp(escuro, 0.6); else if (Math.abs(beira - 0.68) < 0.04) tom.lerp(claro, 0.45);
      return tom;
    });
    const topo = new THREE.ShapeGeometry(forma(LX - 0.15, LZ - 0.15, CANTO), 12), uv = topo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / LX / 2 + 0.5, uv.getY(k) / LZ / 2 + 0.5);
    poe(topo.rotateX(-Math.PI / 2), 0xffffff, 0, 0.03, 0, grupo, { map: veio, roughness: 0.55 }).castShadow = false;

    // ---------- as frutas: pé no y 0, de frente para +z ----------
    const dobra = (geo, k, y0) => { const v = geo.attributes.position; for (let n = 0; n < v.count; n++) v.setX(n, v.getX(n) + k * ((v.getY(n) - y0) / 1.3) ** 2); geo.computeVertexNormals(); return geo; };
    const torno = (pts, curva) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(q => new THREE.Vector2(...q))).getPoints(curva), 40, Math.PI);
    const folha = (pai, cor, r, h, x, y, z, a, tomba) => { const eixo = new THREE.Group(), f = poe(esfera(1), cor, 0, h * 0.85, 0, eixo, { roughness: 0.6 }); f.scale.set(r, h, r * 0.35); eixo.position.set(x, y, z); eixo.rotation.set(tomba, a, 0, 'YXZ'); pai.add(eixo); };
    const FRUTAS = [
      { suco: 0xff4d5e, raio: 1.16, testa: 1.85, rosto: [1.32, 1.0], monta(g) {       // melancia: larga e listrada
        const m = poe(esfera(1), 0xffffff, 0, 1.22, 0, g, { roughness: 0.35, map: pinta('melancia', 512, 128, u => { const f = (u * 9) % 1; return Math.abs(f - 0.5) < 0.2 ? 0x1f6b35 : 0x8fd65a; }) });
        m.scale.set(1.2, 1, 1.02);
        const cabo = poe(new THREE.TorusGeometry(0.22, 0.07, 8, 16, 4), 0x6b8a3a, 0.1, 2.3, 0, g); cabo.rotation.z = 0.4;
      } },
      { suco: 0xffd23e, raio: 0.86, testa: 2.0, rosto: [1.47, 0.84], monta(g) {       // abacaxi: alto, com losangos e coroa
        const m = poe(esfera(1), 0xffffff, 0, 1.35, 0, g, { map: pinta('abacaxi', 512, 256, (u, v) => { const a = (u * 11 + v * 7) % 1, b = (u * 11 - v * 7 + 7) % 1; return Math.min(a, 1 - a, b, 1 - b) < 0.09 ? 0xa85a14 : Math.hypot(a - 0.5, b - 0.5) < 0.13 ? 0xc87a1c : 0xf6b22e; }) });
        m.scale.set(0.88, 1.15, 0.85);
        for (let k = 0; k < 16; k++) { const n = k < 7 ? 0 : k < 12 ? 1 : 2; folha(g, [0x2f8a4a, 0x43a558, 0x69c26a][n], 0.17, 0.5 + n * 0.1, 0, 2.35, 0, k * 2.4, [0.95, 0.55, 0.18][n]); }
      } },
      { suco: 0xff3048, raio: 1.02, testa: 1.86, rosto: [1.36, 0.96], monta(g) {       // morango: largo em cima, ponta embaixo, sementes e folhas
        const geo = torno([[0, 0.16], [0.36, 0.3], [0.75, 0.8], [1, 1.4], [0.98, 1.85], [0.6, 2.2], [0, 2.26]], 28), v = geo.attributes.position, nn = geo.attributes.normal;
        poe(geo, 0xe8233c, 0, 0, 0, g, { roughness: 0.35, side: THREE.DoubleSide });
        for (let a = 0; a < 5; a++) for (let b = 0; b < 10; b++) {
          const n = ((b * 4 + (a % 2) * 2) % 40) * 29 + 6 + a * 4;
          if (v.getZ(n) > 0.45 && Math.abs(v.getX(n)) < 0.62 && v.getY(n) > 0.8) continue;       // sem semente em cima do rosto
          const s = poe(esfera(0.07), 0xffd76a, v.getX(n), v.getY(n), v.getZ(n), g); s.scale.set(0.7, 1.2, 0.5); s.rotation.y = Math.atan2(nn.getX(n), nn.getZ(n)); s.castShadow = false;
        }
        for (let k = 0; k < 7; k++) folha(g, 0x3fa04e, 0.25, 0.5, 0, 2.3, 0, k * Math.PI * 2 / 7, 1.55);
        poe(vareta(0.09, 0.3), 0x5c8a3a, 0, 2.45, 0, g).rotation.z = 0.3;
      } },
      { suco: 0xfff0a0, raio: 0.68, testa: 2.1, rosto: [1.56, 0.63], monta(g) {       // banana: lua fina e alta
        const geo = torno([[0, 0.08], [0.2, 0.12], [0.44, 0.55], [0.63, 1.2], [0.64, 1.75], [0.46, 2.4], [0.2, 2.8], [0.15, 3.1], [0, 3.12]], 36);
        poe(dobra(geo, 0.62, 1.45), 0xffffff, 0, 0, 0, g, { roughness: 0.45, side: THREE.DoubleSide, map: pinta('banana', 320, 256, (u, v) => { const f = (u * 5 + 0.5) % 1; return v < 0.06 || v > 0.93 ? 0x5a3a1c : v > 0.85 ? 0xb8c24a : Math.min(f, 1 - f) < 0.035 ? 0xd09a1c : 0xffd832; }) });
      } },
    ];

    const ESCURO = 0x2a1630, CREME = 0xf6e7c8;
    pecas.arma = {       // formas dos itens, com o cabo no zero e a ponta em +z
      garfo(pai) {
        const metal = { roughness: 0.25, metalness: 0.55 };
        poe(vareta(0.15, 1.2).rotateX(Math.PI / 2), 0x2c6e70, 0, 0, 0.2, pai); poe(vareta(0.1, 0.7).rotateX(Math.PI / 2), 0xe9edf2, 0, 0, 1.2, pai, metal);
        poe(vareta(0.12, 0.7).rotateZ(Math.PI / 2), 0xe9edf2, 0, 0, 1.75, pai, metal);
        for (let k = 0; k < 4; k++) poe(vareta(0.09, 0.6).rotateX(Math.PI / 2), 0xe9edf2, -0.42 + k * 0.28, 0, 2.1, pai, metal);
      },
      rolo(pai) {
        poe(new THREE.CylinderGeometry(0.34, 0.34, 1.5, 24).rotateX(Math.PI / 2), 0xf0c98c, 0, 0, 1.3, pai);
        for (const z of [0.25, 2.35]) poe(vareta(0.15, 0.4).rotateX(Math.PI / 2), 0xd9502f, 0, 0, z, pai);
      },
      suco(pai) {
        const x = poe(new THREE.CylinderGeometry(0.42, 0.34, 1.05, 24), 0xff8c1f, 0, 0.55, 0, pai, { emissive: 0xff8c1f, emissiveIntensity: 0.2 }); x.castShadow = true;
        poe(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 24), CREME, 0, 1.1, 0, pai); poe(vareta(0.06, 0.9), 0xd9502f, 0.12, 1.5, 0, pai).rotation.z = -0.25;
        const f = poe(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 24).rotateX(Math.PI / 2), 0xffc23a, -0.4, 1.2, 0, pai); f.rotation.y = 0.3;
      },
    };

    pecas.frutas = p.jogadores.map((_, i) => {
      const f = FRUTAS[[1, 3, 2, 0][i % 4]], larga = f === FRUTAS[0], cor = p.modo === 'times' ? c.times[de(i)] : c.cores[i], brilha = { emissive: cor, emissiveIntensity: 0.18, roughness: 0.4 };
      const g = new THREE.Group(), torso = new THREE.Group(), pele = new THREE.Group(), bracos = new THREE.Group(); g.add(torso); torso.add(pele, bracos); torso.rotation.order = 'YXZ'; grupo.add(g);
      const casca = new THREE.Group(); pele.add(casca); f.monta(casca);
      // faixa de lutador na cor do dono, com nó e pontas
      const faixa = poe(new THREE.TorusGeometry(f.raio * 0.9, 0.075, 10, 40).rotateX(Math.PI / 2), cor, 0, f.testa, 0, pele, brilha); faixa.scale.set(larga ? 1.07 : 1, 2.3, larga ? 0.9 : 0.97); faixa.rotation.x = -0.2;
      const pontas = [-1, 1].map(s => { const e = new THREE.Group(); e.position.set(f.raio * 0.75, f.testa, -f.raio * 0.62); const t = poe(vareta(0.12, 0.55), cor, 0.38, -0.12, 0, e, brilha); t.rotation.z = 1.2 + s * 0.35; t.scale.z = 0.4; pele.add(e); return e; });
      // rosto
      const [ry, rz] = f.rosto, largo = f.raio < 0.8 ? 0.28 : 0.36, rosto = new THREE.Group(); rosto.position.set(0, ry, rz); rosto.rotation.x = -0.1; pele.add(rosto);
      const olhos = [-1, 1].map(s => {
        const o = new THREE.Group(); o.position.set(s * largo, 0.12, -0.03); rosto.add(o);
        poe(esfera(0.31), 0xffffff, 0, 0, 0, o, { roughness: 0.2 }).scale.z = 0.6;
        const pup = poe(esfera(0.17), 0x1c1220, -s * 0.05, 0, 0.13, o, { roughness: 0.15 }); pup.scale.z = 0.5;
        poe(esfera(0.05), 0xffffff, 0.05 - s * 0.04, 0.07, 0.19, o, { emissive: 0xffffff, emissiveIntensity: 0.6 });
        return o;
      });
      const testas = [-1, 1].map(s => { const b = poe(vareta(0.065, 0.3).rotateZ(Math.PI / 2), ESCURO, s * largo, 0.42, 0.12, rosto); b.castShadow = false; return b; });
      const sorriso = poe(new THREE.TorusGeometry(0.17, 0.05, 8, 18, Math.PI), ESCURO, 0, -0.22, 0.1, rosto), aberta = poe(esfera(0.2), 0x6a1428, 0, -0.32, 0.06, rosto); aberta.scale.z = 0.5;
      const curativo = new THREE.Group(); curativo.position.set(-largo - 0.24, -0.2, 0.02); curativo.rotation.set(0, -0.5, 0); rosto.add(curativo);
      for (const s of [-1, 1]) poe(vareta(0.075, 0.3), CREME, 0, 0, 0, curativo).rotation.z = s * 0.78;
      const pes = [-1, 1].map(s => { const pe = poe(esfera(0.3), ESCURO, s * 0.42, 0.18, 0.1, torso); pe.scale.set(0.9, 0.62, 1.35); return pe; });
      // luvas de boxe, com punho creme e braço curto
      const luvas = [-1, 1].map(s => {
        const l = new THREE.Group(); bracos.add(l); poe(esfera(0.44), cor, 0, 0, 0, l, brilha).scale.set(0.95, 0.92, 1.1);
        poe(esfera(0.2), cor, -s * 0.32, 0.16, 0.05, l, brilha); poe(new THREE.CylinderGeometry(0.27, 0.31, 0.24, 20).rotateX(Math.PI / 2), CREME, 0, 0, -0.42, l);
        const braco = poe(new THREE.CylinderGeometry(0.11, 0.11, 1, 10).rotateX(Math.PI / 2), ESCURO, 0, 0, 0, bracos);
        return { g: l, braco, s };
      });
      const armas = Object.fromEntries(['garfo', 'rolo'].map(t => { const a = new THREE.Group(); pecas.arma[t](a); a.visible = false; bracos.add(a); return [t, a]; }));
      // anel no chão com 3 gomos: um para cada vida
      const anel = new THREE.Group(), chato = (a, b, i0, len, k, y) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 24, 1, i0, len).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: k, toneMapped: false })); m.position.y = y; anel.add(m); return m; };
      chato(1.12, 1.6, 0, Math.PI * 2, CREME, 0.045);
      const gomos = Array.from({ length: VIDAS }, (_, k) => chato(1.19, 1.53, Math.PI / 6 + k * Math.PI * 2 / 3 + 0.07, Math.PI * 2 / 3 - 0.14, cor, 0.055)); grupo.add(anel);
      const bolha = poe(esfera(1.75), 0xffffff, 0, 1.3, 0, g, { transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.1 }); bolha.castShadow = false;
      return { g, torso, pele, casca, bracos, faixa, pontas, rosto, olhos, testas, sorriso, aberta, curativo, pes, luvas, armas, anel, gomos, bolha, cor, suco: f.suco, s: 1, sv: 0, giro: null, off: new THREE.Vector3(), trava: 0, dor: 0, fase: 0, y: 0, x: 0, z: 0, tomba: 0 };
    });

    const estrela = new THREE.Shape(); for (let k = 0; k < 20; k++) { const a = k * Math.PI / 10, r = k % 2 ? 0.55 : 1; estrela[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    pecas.estrela = new THREE.ShapeGeometry(estrela);
    // gotas de suco: um InstancedMesh só
    const N = 180; pecas.gotas = []; pecas.gota = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.15 }), N);
    pecas.gota.frustumCulled = false; pecas.gota.count = 0; pecas.gota.setColorAt(0, tom); grupo.add(pecas.gota);
    pecas.estalos = []; pecas.visto = p.dados.fx.length;       // a tela remonta a arena quando alguém troca o perfil: não repete o que já passou
  },

  desenha(c, dt, t) {
    const { THREE, malha, pecas, p } = c, d = p.dados, js = p.jogadores, v = pecas.v ??= new THREE.Vector3(), o = pecas.o ??= new THREE.Object3D(), cor = pecas.k ??= new THREE.Color(), cima = pecas.cima ??= new THREE.Vector3(0, 1, 0);
    const curva = (x, pts) => { for (let k = 1; k < pts.length; k++) if (x < pts[k][0]) { const [a, va] = pts[k - 1], [b, vb] = pts[k]; return va + (vb - va) * (x - a) / (b - a); } return pts[pts.length - 1][1]; };
    const espirra = (x, y, z, suco, n, f, dx = 0, dz = 0) => { for (let k = 0; k < n; k++) { const a = Math.random() * 6.3, q = f * (0.3 + Math.random() * 0.7); pecas.gotas.push({ x, y, z, vx: dx * f + Math.cos(a) * q, vy: 2 + Math.random() * f, vz: dz * f + Math.sin(a) * q, r: 0.6 + Math.random() * 0.9, suco, chao: 0 }); } };
    const acabou = p.fase === 'resultado' || p.fase === 'fim', de = dono(p);

    for (; pecas.visto < d.fx.length; pecas.visto++) {
      const e = d.fx[pecas.visto], u = pecas.frutas[e.k];
      if (e.tipo === 'acerto') {
        const a = pecas.frutas[e.i], para = e.forte ? 0.12 : 0.05;
        u.trava = para; u.dor = e.forte ? 0.8 : 0.4; u.sv = e.forte ? -9 : -5; if (e.golpe !== 'caroco') a.trava = para;
        for (const q of [a, u]) q.off.set(q.x, q.y, q.z);
        espirra(e.x, e.y, e.z, u.suco, e.forte ? 24 : 9, e.forte ? 7 : 4.5, e.dx * 0.6, e.dz * 0.6);
        pecas.estalos.push({ x: e.x - e.dx * 0.9, y: e.y + 0.5, z: e.z - e.dz * 0.9 - 0.7, r: e.forte ? 2.7 : 1.8, t: 0, a: Math.random() * 6 });
        c.som(e.forte ? 120 : 210, e.forte ? 0.22 : 0.1, 'sine', e.forte ? 0.22 : 0.12); c.som(e.forte ? 620 : 840, 0.07, 'triangle', 0.08);
      } else if (e.tipo === 'mergulho') {
        pecas.frutas[e.i].sv = -10; pecas.impacto = { x: e.x, z: e.z, t: 0 }; c.som(80, 0.3, 'sine', 0.25); c.particulas(e.x, 0.3, e.z, 0xe2b777, 16, 6);
      } else if (e.tipo === 'pegou') {
        u.sv = 6; c.particulas(js[e.k].x, 1.6, js[e.k].z, e.item === 'suco' ? 0xff8c1f : 0xfff3c4, 14, 5); if (e.item === 'suco') c.som(660, 0.25, 'sine', 0.12);
      } else espirra(js[e.k].x, 0.6, js[e.k].z, u.suco, 14, 5);
    }

    js.forEach((j, i) => {
      const u = pecas.frutas[i], l = acabou ? { ...d.lutas[i], mergulho: false, golpe: null } : d.lutas[i], b = c.bonecos[i], g = l.golpe, vel = Math.hypot(j.vx, j.vz), chao = j.y <= 0.001, alma = l.fantasma, caindo = !j.vivo && !alma;
      if (b.userData.corpo) b.userData.corpo.scale.setScalar(1e-4);       // no lugar do boneco entra a fruta (a tela refaz a escala a cada quadro)
      if (b.userData.anelTime) b.userData.anelTime.visible = false;       // o anel de vidas já tem a cor do time
      // parada no acerto: a fruta fica onde estava, tremendo, e depois alcança a posição de verdade
      u.trava -= dt;
      if (u.trava > 0) v.copy(u.off).setX(u.off.x + Math.sin(t * 90) * 0.09);
      else { const k = Math.exp(-28 * dt); v.set(j.x + (u.x - j.x) * k, j.y + (u.y - j.y) * k, j.z + (u.z - j.z) * k); if (v.distanceTo(j) > 4) v.copy(j); }
      if (alma) v.y = 1;       // depois do apito o motor derruba quem está fora: o fantasma fica
      u.x = v.x; u.y = v.y; u.z = v.z;
      u.queda = acabou && chao && j.vivo && fora(j) ? (u.queda ?? 0) + dt : 0;       // rodada decidida: quem escorregou para fora ainda cai
      u.g.position.set(v.x, v.y - 14 * u.queda ** 2 + (alma ? 0.4 + Math.sin(t * 3 + i) * 0.2 : 0.05), v.z);
      if (alma && !u.alma) { u.alma = true; u.g.traverse(m => { if (m.material && m !== u.bolha) { m.material.transparent = true; m.material.opacity = 0.72; m.material.emissive?.set(0xbfd8ff); m.material.emissiveIntensity = 0.35; m.castShadow = false; } }); u.g.scale.setScalar(0.85); }

      // corpo: vira para onde luta, mas nunca de costas inteiras para a câmera; as luvas apontam de verdade
      const feliz = acabou && p.vencedor === (p.modo === 'times' ? de(i) : p.duelo?.[i] ?? i), triste = acabou && p.vencedor >= 0 && !feliz;
      const alvo = acabou ? 0 : Math.atan2(l.dir[0], l.dir[1]), dif = Math.atan2(Math.sin(alvo - (u.giro ??= alvo)), Math.cos(alvo - u.giro)); u.giro += dif * Math.min(1, dt * 20);
      const cara = prende(Math.atan2(Math.sin(u.giro), Math.cos(u.giro)), 1.9);
      u.pele.rotation.x = -0.24;       // cabeça erguida: a câmera vê a cara
      u.pele.rotation.y += (cara * 0.5 - u.pele.rotation.y) * Math.min(1, dt * 16); u.bracos.rotation.y = u.giro;
      const passo = chao && j.vivo ? Math.min(1, vel / 4) : 0; u.fase += dt * (6 + vel * 1.5);
      const pulaFeliz = feliz ? Math.abs(Math.sin(t * 7)) : 0;
      const alvoS = !chao && !alma ? 1 + Math.min(0.25, Math.abs(j.vy) * 0.018) : 1 + Math.sin(t * 4 + i) * 0.02;
      u.sv += ((alvoS - u.s) * 300 - u.sv * 16) * dt; u.s = Math.min(1.4, Math.max(0.55, u.s + u.sv * dt));
      if (chao && u.antes > 0.1) u.sv = -7; u.antes = j.y;
      const s = u.s * (1 + Math.sin(u.fase * 2) * 0.04 * passo), lado = 1 / Math.sqrt(s); u.torso.scale.set(lado, s, lado);
      u.torso.position.y = pulaFeliz * 0.9;
      // voando, dá cambalhota no sentido do golpe; no soco, o corpo entra junto
      const roda = caindo || (l.preso > 0 && !chao); u.tomba = roda ? u.tomba + dt * 11 : u.tomba * Math.exp(-14 * dt); if (!roda && u.tomba > Math.PI) u.tomba -= Math.PI * 2;
      const [ex, ez] = normal(j.vx, j.vz, [0, 1]), incl = l.mergulho ? 1.1 : g ? 0.28 * curva(g.t, [[0, 0], [0.05, -0.8], [0.12, 1], [GOLPES[g.tipo].dura, 0]]) : passo * 0.16 - (triste ? -0.3 : 0), dir = l.mergulho || g ? l.dir : [ex, ez];
      const rx = u.tomba * ez + incl * dir[1], rz = -u.tomba * ex - incl * dir[0]; u.torso.rotation.set(rx, 0, rz + Math.sin(u.fase) * 0.09 * passo);
      if (roda) u.torso.position.y += (1 - Math.cos(u.tomba)) * 1.1;       // gira em torno da barriga, não do pé
      u.pes.forEach((pe, k) => { const f = u.fase + k * Math.PI; pe.visible = !alma; pe.position.z = 0.1 + Math.sin(f) * 0.35 * passo; pe.position.y = 0.18 + Math.max(0, Math.cos(f)) * 0.25 * passo; pe.rotation.y = cara * 0.7; });
      u.pontas.forEach((e, k) => { e.rotation.z = Math.sin(t * (4 + vel) + k) * 0.2; e.rotation.y = 0.5 + Math.min(1, vel * 0.08); });

      // braços: guarda, soco alternado, cruzado de baixo no terceiro, arma na mão
      const arma = l.item ?? (g && !g.tipo.startsWith('soco') ? g.tipo : null); let varre = 0;
      if (g?.tipo === 'rolo') varre = curva(g.t, [[0, 0], [0.14, -1.7], [0.3, 1.8], [0.55, 0]]);
      u.bracos.rotation.y += varre;
      u.luvas.forEach(({ g: luva, braco, s: s1 }) => {
        let x = s1 * 0.98, y = 1.05 + Math.sin(t * 5 + s1) * 0.05, z = 0.62 + s1 * Math.sin(u.fase) * 0.25 * passo, tam = 1;
        if (feliz) { x = s1 * 1.05; y = 2.5 + Math.sin(t * 12 + s1) * 0.15; z = 0.2; }
        else if (triste) { y = 0.7; z = 0.5; }
        else if (l.mergulho) { x = s1 * 0.45; y = 0.75; z = 1.45; tam = 1.35; }
        else if (l.preso > 0 || caindo) { x = s1 * 1.35; y = 1.5 + Math.sin(t * 25 + s1) * 0.2; z = 0; }
        else if (arma) { if (s1 > 0) { x = 0.75; y = 1.15; z = g ? curva(g.t, [[0, 0.6], [0.14, g.tipo === 'garfo' ? -0.6 : 0.6], [0.2, 1.7], [0.3, 1.7], [0.55, 0.6]]) : 0.75; } }
        else if (g?.tipo === 'soco2' && s1 > 0) { z = curva(g.t, [[0, 0.6], [0.08, -0.7], [0.13, 2], [0.24, 1.8], [0.5, 0.6]]); y = curva(g.t, [[0, 1], [0.08, 0.5], [0.22, 2.1], [0.5, 1.05]]); x = 0.45; tam = curva(g.t, [[0, 1], [0.08, 1.2], [0.13, 1.8], [0.24, 1.8], [0.5, 1]]); }
        else if (g && g.tipo !== 'soco2' && (g.tipo === 'soco0') === (s1 > 0)) { z = curva(g.t, [[0, 0.6], [0.045, 0], [0.09, 2.1], [0.16, 2.1], [0.26, 0.6]]); x = s1 * curva(g.t, [[0, 0.98], [0.09, 0.3], [0.16, 0.3], [0.26, 0.98]]); tam = curva(g.t, [[0, 1], [0.09, 1.45], [0.16, 1.45], [0.26, 1]]); }
        luva.position.set(x, y, z); luva.scale.setScalar(tam);
        const ox = s1 * 0.7, oy = 1.1; braco.position.set((x + ox) / 2, (y + oy) / 2, z / 2); braco.scale.z = Math.hypot(x - ox, y - oy, z) || 0.01; braco.rotation.set(-Math.atan2(y - oy, Math.hypot(x - ox, z)), Math.atan2(x - ox, z), 0, 'YXZ');
        if (s1 > 0) for (const [tipo, m] of Object.entries(u.armas)) { m.visible = arma === tipo; m.position.set(x, y + 0.1, z); m.rotation.x = g ? 0 : -0.95; }
      });

      // cara: dor, esforço, tontura com muito dano, festa e tristeza
      u.dor -= dt; const dor = u.dor > 0 || caindo, forca = !!g || l.mergulho, mal = l.dano > 60;
      const aberto = dor ? 0.28 : feliz ? 1.1 : triste ? 0.55 : (t * 0.7 + i * 0.37) % 2.6 < 0.09 ? 0.1 : mal ? 0.7 : 1;
      u.olhos.forEach((q, k) => { q.scale.y = aberto; q.scale.x = dor ? 1.15 : 1; });
      u.testas.forEach((q, k) => { const s1 = k ? 1 : -1; q.rotation.z = s1 * (dor || triste ? -0.5 : feliz ? -0.15 : forca ? 0.6 : 0.35); q.position.y = feliz ? 0.52 : dor || triste ? 0.4 : 0.36; });
      const grita = dor || forca || feliz; u.aberta.visible = grita; u.sorriso.visible = !grita; u.aberta.scale.set(feliz ? 1.4 : 1, dor ? 1.25 : 1, 0.5);
      const boca = triste || mal; u.sorriso.rotation.z = boca ? 0 : Math.PI; u.sorriso.position.y = boca ? -0.4 : -0.22;
      u.curativo.visible = mal;

      u.anel.visible = j.vivo && !u.queda; u.anel.position.set(v.x, 0, v.z); u.gomos.forEach((q, k) => q.material.color.set(k < l.vidas ? u.cor : 0x4a3a44));
      u.bolha.visible = l.imune > 0.3 && j.vivo; u.bolha.material.opacity = 0.18 + Math.sin(t * 14) * 0.08;
      b.position.set(v.x, RAIO + j.y, v.z);
      if (b.userData.contato && fora(j)) b.userData.contato.visible = false;       // sem sombra no ar, ao lado da tábua
    });

    // itens no chão, com luz em volta, e caroços dos fantasmas
    for (const tipo of ['garfo', 'rolo', 'suco']) {
      const lista = d.itens.filter(q => q.tipo === tipo);
      c.pool('item-' + tipo, lista.length, () => {
        const g = new THREE.Group(), m = new THREE.Group(); pecas.arma[tipo](m); if (tipo !== 'suco') { m.position.z = -1; m.rotation.x = -0.35; const f = new THREE.Group(); f.add(m); g.add(f); } else g.add(m);
        const aro = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.15, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff3c4, toneMapped: false })); g.add(aro); g.userData = { m: g.children[0], aro };
        return g;
      }).forEach((g, k) => { if (!lista[k]) return; const q = lista[k], u = g.userData, cai = Math.max(0, 0.5 - q.t) * 14; g.position.set(q.x, 0.06, q.z); u.m.position.y = 0.55 + cai + Math.sin(t * 3) * 0.12 + (tipo === 'suco' ? -0.3 : 0); u.m.rotation.y = t * 1.6; u.m.scale.setScalar(tipo === 'suco' ? 1.25 : 0.95); u.aro.scale.setScalar(1 + Math.sin(t * 5) * 0.07); });
    }
    c.pool('caroco', d.carocos.length, () => { const m = malha(new THREE.SphereGeometry(0.3, 16, 12), 0xfff1c9, { roughness: 0.35 }); m.scale.set(0.8, 0.8, 1.3); return m; })
      .forEach((m, k) => { const q = d.carocos[k]; if (!q) return; m.position.set(q.x, 1.1, q.z); m.rotation.y = Math.atan2(q.dir[0], q.dir[1]); m.rotation.z = t * 12; });

    // estalo do acerto e onda do mergulho
    pecas.estalos = pecas.estalos.filter(e => (e.t += dt) < 0.2);
    c.pool('estalo', pecas.estalos.length, () => { const g = new THREE.Group(); [[1, 0xffb52e], [0.68, 0xfff6dc]].forEach(([r, k], n) => { const m = new THREE.Mesh(pecas.estrela, new THREE.MeshBasicMaterial({ color: k, toneMapped: false })); m.scale.setScalar(r); m.position.z = n * 0.05; g.add(m); }); return g; })
      .forEach((g, k) => { const e = pecas.estalos[k]; if (!e) return; g.position.set(e.x, e.y, e.z); g.rotation.set(-0.7, 0, e.a); g.scale.setScalar(e.r * curva(e.t, [[0, 0.4], [0.05, 1], [0.12, 0.9], [0.2, 0.05]])); });
    if (pecas.impacto && (pecas.impacto.t += dt) > 0.3) pecas.impacto = null;
    c.pool('onda', pecas.impacto ? 1 : 0, () => new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff3dc, transparent: true, toneMapped: false })))
      .forEach(m => { if (!pecas.impacto) return; m.position.set(pecas.impacto.x, 0.09, pecas.impacto.z); m.scale.setScalar(1 + pecas.impacto.t * 8); m.material.opacity = 1 - pecas.impacto.t / 0.3; });

    // gotas: voam, batem na tábua e viram pinguinho achatado que some
    pecas.gotas = pecas.gotas.filter(q => q.chao < 2.5 && q.y > -9).slice(-180);
    pecas.gotas.forEach((q, k) => {
      if (q.chao) q.chao += dt;
      else { q.vy -= 26 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.06 && q.y > -0.6 && !fora(q)) { q.y = 0.06; q.chao = dt || 0.01; } }
      const m = q.chao ? Math.min(1, (2.5 - q.chao) * 1.5) * 1.5 : 1; o.position.set(q.x, q.y, q.z); o.scale.set(q.r * m, q.chao ? 0.2 : q.r * (1 + Math.min(0.7, Math.hypot(q.vx, q.vy, q.vz) * 0.09)), q.r * m); o.quaternion.identity(); if (!q.chao) o.quaternion.setFromUnitVectors(cima, v.set(q.vx, q.vy, q.vz).normalize()); o.updateMatrix();
      pecas.gota.setMatrixAt(k, o.matrix); pecas.gota.setColorAt(k, cor.set(q.suco));
    });
    pecas.gota.count = pecas.gotas.length; pecas.gota.instanceMatrix.needsUpdate = true; if (pecas.gota.instanceColor) pecas.gota.instanceColor.needsUpdate = true;
  },
};
