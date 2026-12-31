// Batatinha frita 1, 2, 3 (Festa: todos contra todos ou times). Uma batata gigante vigia a horta. De costas, todo mundo corre;
// três luzes acendem em ritmo variável e a terceira é o aviso: ela se encolhe, treme e vira. Depois de uma folga curta, quem ainda
// está com o joystick fora do meio voa um trecho para trás e segue na corrida. Primeiro a cruzar vence; no limite, o mais adiantado.
import { timeDe, quem } from '../logica.mjs';

export const TEMPO = 45, LARGADA = 8.6, CHEGADA = -5.6, AVISO = 0.8, FOLGA = 0.45, VOLTA = 4.5;
const LX = 9, LZ = 10, PASSO = 0.155;            // PASSO multiplica a aceleração do motor: uns 2 m/s
const PISTA = 6.6, MEXE = 0.3, T_VOO = 0.6, T_VIRA = 0.22;
const NOMES_TIMES = ['Time laranja', 'Time roxo'];
const GRAMA = 0x6fb24a, TERRA = 0x8b5a3c, BATATA = 0xe2b46c, TOMATE = 0xe04a36, CREME = 0xfff3dc, FOLHA = 0x2f7d46;

const times = p => p.modo === 'times';
const manche = j => Math.hypot(j.ent.x, j.ent.y);
const TEXTO = { corre: 'Corra! Ela está de costas.', aviso: 'Ela vai virar, solte!', olha: 'Parado! Não mexa no joystick.' };

function celulares(p, fim) {
  p.jogadores.forEach((_, i) => {
    const t = fim?.[i] ?? (p.dados.voo[i] ? 'Ela viu você! Volta um trecho.' : TEXTO[p.dados.fase]);
    if (p.celular[i].texto !== t) p.celular[i] = { ...p.celular[i], texto: t };
  });
}

// O mais adiantado (menor z) vence; empatados de donos diferentes, ninguém.
function resultado(p) {
  const d = p.dados, de = i => (times(p) ? timeDe(p, i) : i), z = p.jogadores.map(j => j.z), menor = Math.min(...z);
  const donos = new Set(z.flatMap((v, i) => (v - menor < 0.01 ? [de(i)] : [])));
  const v = donos.size === 1 ? [...donos][0] : -1, nome = v < 0 ? '' : times(p) ? NOMES_TIMES[v] : quem(p, v);
  d.aviso = v < 0 ? 'Empate!' : nome + ' venceu!';
  celulares(p, p.jogadores.map((_, i) => (v < 0 ? d.aviso : de(i) !== v ? nome + ' venceu' : times(p) ? 'Seu time venceu!' : 'Você venceu!')));
  return v;
}

export default {
  id: 'batatinha-festa', genero: 'reflexo', nome: 'Batatinha frita 1, 2, 3',
  dica: 'Corra até a chegada, mas solte o joystick antes de a batata olhar. Quem se mexer volta um trecho.',
  festa: { min: 2, max: 4, modos: ['vs', 'times'] },
  controle: { modo: 'padrao', a: '', b: '' }, semDash: true, semPulo: true,
  rotulo: 'do caminho', sufixo: '%', duracao: TEMPO, tema: 0,

  inicia(p) {
    p.arena = { tipo: 'ret', lx: LX, lz: LZ, parede: true };
    p.jogadores.forEach((j, i) => { j.x = (i - (p.n - 1) / 2) * 3.6; j.z = LARGADA; });
    p.dados = {
      fase: 'corre', t: 0, dura: 2.2, pegos: Array(p.n).fill(0), pego: Array(p.n).fill(false), voo: Array(p.n).fill(null),
      placar: Array(times(p) ? 2 : p.n).fill(0), fx: [], aviso: 'Corra!',
    };
    celulares(p);
  },

  atualiza(p, dt) {
    const d = p.dados;
    d.aviso = p.t < 1.2 ? 'Corra!' : '';
    d.t += dt;
    if (d.t >= d.dura) {
      d.t = 0;
      d.fase = { corre: 'aviso', aviso: 'olha', olha: 'corre' }[d.fase];
      d.dura = d.fase === 'aviso' ? AVISO : d.fase === 'olha' ? FOLGA + 0.8 + p.rng() * 0.9 : 0.8 + p.rng() * 1.9;
      if (d.fase === 'corre') d.pego.fill(false);
      if (d.fase === 'olha') p.eventos.push('batida');
    }
    p.jogadores.forEach((j, i) => {
      const mexe = manche(j) > MEXE;
      if (Math.abs(j.x) > PISTA) { j.x = Math.sign(j.x) * PISTA; j.vx = 0; }       // os canteiros não são pista
      if (d.fase === 'olha' && d.t >= FOLGA && mexe && !d.pego[i]) {        // só o joystick conta: ser empurrado não é culpa de ninguém
        d.pego[i] = true; d.pegos[i]++;
        d.voo[i] = { t: 0, de: j.z, para: Math.min(LARGADA, j.z + VOLTA) };
        d.fx.push({ x: j.x, z: j.z, i }); p.eventos.push('queda');
        p.celular[i] = { ...p.celular[i], vibra: (p.celular[i].vibra ?? 0) + 1 };
      }
      const v = d.voo[i];
      if (v) {
        v.t = Math.min(1, v.t + dt / T_VOO);
        j.z = v.de + (v.para - v.de) * v.t; j.y = 12 * v.t * (1 - v.t); j.vx = j.vy = j.vz = 0;
        if (v.t >= 1) d.voo[i] = null;
      } else if (!mexe) { const k = Math.exp(-9 * dt); j.vx *= k; j.vz *= k; }      // soltou, freia logo: a inércia do motor escorregaria quase 1 s
      // no gelo o motor quase não freia: corrige pelo atrito em vigor (0.1 comum, 0.55 no item) para a velocidade ser a mesma
      const atrito = Math.max(p.mod?.atrito ?? 0.1, j.liso > 0 ? 0.55 : 0);
      j.turbo = d.pego[i] ? 0 : PASSO * Math.log(atrito) / Math.log(0.1);       // quem foi pego só volta a correr quando ela virar de costas
    });
    const quanto = p.jogadores.map(j => Math.round(100 * Math.max(0, Math.min(1, (LARGADA - j.z) / (LARGADA - CHEGADA)))));
    d.placar = times(p) ? [0, 1].map(k => Math.max(...quanto.filter((_, i) => timeDe(p, i) === k))) : quanto;
    celulares(p);
    if (p.t >= TEMPO || p.jogadores.some(j => j.z <= CHEGADA)) return resultado(p);
  },

  camera: () => ({ x: 0, y: 17.5, z: 18.6, ox: 0, oy: 0, oz: -1.7 }),

  monta(c) {
    const { THREE, malha, grupo, pecas } = c;
    Object.assign(pecas, { visto: 0, fase: '', luz: 0, giro: Math.PI, olhar: 0 });
    const poe = (geo, cor, x, y, z, pai = grupo, extra = {}) => { const m = malha(geo, cor, { roughness: 0.85, ...extra }); m.position.set(x, y, z); m.receiveShadow = true; pai.add(m); return m; };
    const chato = (...a) => { const m = poe(...a); m.castShadow = false; return m; };
    const bola = (r, cor, x, y, z, pai, extra) => poe(new THREE.SphereGeometry(r, 20, 14), cor, x, y, z, pai, extra);

    // chão: faixas de grama, canteiros dos lados, largada de cal e chegada quadriculada
    pecas.grama = Array.from({ length: 10 }, (_, k) => {
      const cor = k % 2 ? GRAMA : 0x62a340, m = chato(new THREE.BoxGeometry(LX * 2, 0.06, 2), cor, 0, 0.02, -LZ + 1 + k * 2);
      return { m, cores: { corre: new THREE.Color(cor), aviso: new THREE.Color(k % 2 ? 0xd9c465 : 0xcdb757), olha: new THREE.Color(k % 2 ? 0xe58a62 : 0xdb7d57) } };
    });
    for (const s of [-1, 1]) chato(new THREE.CapsuleGeometry(0.75, LZ * 2 - 3.4, 6, 14).rotateX(Math.PI / 2), TERRA, s * (LX - 0.75), -0.45, 0.6);
    chato(new THREE.BoxGeometry(14.6, 0.05, 0.28), CREME, 0, 0.06, LARGADA - 1);
    for (let k = 0; k < 24; k++) for (const f of [0, 1]) chato(new THREE.BoxGeometry(0.61, 0.05, 0.55), (k + f) % 2 ? CREME : TOMATE, -7.02 + k * 0.61, 0.06, CHEGADA - 0.55 + f * 0.55);

    // cerca de ripas por cima do muro do motor
    const ripa = new THREE.CapsuleGeometry(0.27, 0.9, 4, 10), cerca = (x, z) => poe(ripa, CREME, x, 0.72, z), trave = 0xe3c79b;
    for (const s of [-1, 1]) { poe(new THREE.BoxGeometry(LX * 2 + 0.6, 0.9, 0.36), trave, 0, 0.45, s * (LZ + 0.15)); poe(new THREE.BoxGeometry(0.36, 0.9, LZ * 2 + 0.6), trave, s * (LX + 0.15), 0.45, 0); }
    for (let k = 0; k <= 26; k++) cerca(-LX - 0.15 + k * (LX * 2 + 0.3) / 26, -LZ - 0.15);
    for (let k = 1; k <= 28; k++) for (const s of [-1, 1]) cerca(s * (LX + 0.15), -LZ - 0.15 + k * (LZ * 2 + 0.3) / 28);
    for (let k = 1; k < 26; k++) poe(ripa, CREME, -LX - 0.15 + k * (LX * 2 + 0.3) / 26, 0.4, LZ + 0.15);
    for (const s of [-1, 1]) for (const f of [-1, 1]) { poe(new THREE.CylinderGeometry(0.42, 0.46, 1.6, 14), TERRA, s * (LX + 0.15), 0.8, f * (LZ + 0.15)); bola(0.46, TOMATE, s * (LX + 0.15), 1.75, f * (LZ + 0.15)); }

    // verduras nos canteiros: repolho, tomateiro e cenoura, alternados
    const repolho = (x, z) => { bola(0.42, 0x9ccf62, x, 0.5, z); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, f = bola(0.36, FOLHA, x + Math.cos(a) * 0.34, 0.42, z + Math.sin(a) * 0.34); f.scale.set(1, 0.75, 1); } };
    const tomateiro = (x, z) => { const f = bola(0.55, FOLHA, x, 0.75, z); f.scale.y = 1.15; for (const [a, b, q] of [[0.3, 0.75, 0.45], [-0.35, 1, 0.35], [0.1, 1.25, 0.3]]) bola(0.2, TOMATE, x + a, b, z + q); };
    const cenoura = (x, z) => { for (const q of [-0.36, 0.36]) { poe(new THREE.CylinderGeometry(0.22, 0.17, 0.3, 14), 0xf08a2c, x, 0.4, z + q); for (let k = 0; k < 5; k++) { const a = k * 1.257, f = poe(new THREE.CapsuleGeometry(0.06, 0.45, 3, 6), FOLHA, x + Math.cos(a) * 0.13, 0.78, z + q + Math.sin(a) * 0.13); f.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45); } } };
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) [repolho, tomateiro, cenoura][k % 3](s * (LX - 0.75), -6.6 + k * 1.8);

    // três luzes de cada lado da chegada: contam o 1, 2, 3
    pecas.luzes = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * 5.4, 0, -8.3); grupo.add(g);
      poe(new THREE.CylinderGeometry(0.18, 0.24, 1.2, 12), TERRA, 0, 0.6, 0, g);
      const placa = poe(new THREE.CapsuleGeometry(0.72, 2.5, 6, 18).rotateZ(Math.PI / 2), TERRA, 0, 1.75, 0, g); placa.scale.z = 0.45;
      for (let k = 0; k < 3; k++) {
        const l = bola(0.5, CREME, -1.22 + k * 1.22, 1.8, 0.28, g, { emissive: 0x000000 }); l.scale.z = 0.6; pecas.luzes.push([l, k]);
      }
    }

    // a vigia: batata torta num toco, com rosto na frente e, atrás, só o nó do lenço e um remendo
    poe(new THREE.CylinderGeometry(2, 2.2, 0.5, 28), TERRA, 0, 0.25, -8.2); chato(new THREE.CylinderGeometry(1.75, 1.75, 0.06, 28), 0xc99a68, 0, 0.52, -8.2);
    const v = pecas.vigia = new THREE.Group(); v.position.set(0, 0.55, -8.2); grupo.add(v);
    const geo = new THREE.SphereGeometry(1, 36, 28), q = geo.attributes.position;
    const pele = (x, y, z) => 1 + 0.05 * Math.sin(x * 3 + y * 2) + 0.04 * Math.cos(z * 4 - y * 3) - 0.1 * y;       // mais gorda embaixo
    for (let k = 0; k < q.count; k++) { const x = q.getX(k), y = q.getY(k), z = q.getZ(k), f = pele(x, y, z); q.setXYZ(k, x * f * 1.65, y * 1.9 + 1.95, z * f * 1.4); }
    geo.computeVertexNormals(); poe(geo, BATATA, 0, 0, 0, v);
    for (const [x, y, z] of [[1.25, 1.1, 0.85], [-1.3, 2.9, 0.4], [1, 3.1, -0.75], [-0.9, 1.6, -1.2]]) { const m = bola(0.13, 0xb98444, x, y, z, v); m.scale.y = 0.6; m.castShadow = false; }
    const lenco = poe(new THREE.TorusGeometry(1.5, 0.24, 12, 36).rotateX(Math.PI / 2), TOMATE, 0, 1.25, 0, v); lenco.scale.set(1.12, 1, 0.97);
    bola(0.3, TOMATE, 0, 1.3, -1.65, v); for (const s of [-1, 1]) { const p1 = poe(new THREE.ConeGeometry(0.36, 1, 14), TOMATE, s * 0.4, 0.85, -1.7, v); p1.rotation.z = s * 0.6; }
    const remendo = poe(new THREE.CapsuleGeometry(0.42, 0.35, 4, 14), CREME, 0.35, 2.7, -1.15, v); remendo.scale.z = 0.3; remendo.rotation.x = 0.35;
    for (const s of [-1, 1]) { const m = poe(new THREE.CapsuleGeometry(0.2, 0.8, 4, 10), BATATA, s * 1.75, 1.65, 0.25, v); m.rotation.z = s * 0.6; poe(new THREE.CapsuleGeometry(0.34, 0.3, 4, 12).rotateX(Math.PI / 2), TERRA, s * 0.6, 0.12, 0.6, v); }
    for (const [r, a] of [[0.5, 0], [-0.55, 2.1], [0.6, 4.2]]) { const f = bola(0.4, FOLHA, Math.cos(a) * 0.32, 4.2, Math.sin(a) * 0.32, v); f.scale.set(0.6, 1.5, 0.3); f.rotation.set(Math.sin(a) * 0.5, a, r); }
    pecas.olhos = [-1, 1].map(s => {
      const o = new THREE.Group(); o.position.set(s * 0.62, 2.65, 1.12); v.add(o);
      const b = bola(0.52, 0xffffff, 0, 0, 0, o); b.scale.z = 0.6; const pu = bola(0.25, 0x23160f, 0, 0, 0.27, o); pu.scale.z = 0.5; bola(0.08, 0xffffff, 0.08, 0.1, 0.4, o);
      const so = poe(new THREE.CapsuleGeometry(0.13, 0.75, 4, 10).rotateZ(Math.PI / 2), 0x5e3a20, 0, 0.6, 0.25, o); so.rotation.z = s * 0.35;
      return { o, pu };
    });
    const boca = poe(new THREE.TorusGeometry(0.32, 0.09, 8, 18, Math.PI), 0x5e3a20, 0, 1.68, 1.5, v); boca.castShadow = false;
  },

  desenha(c, dt, t) {
    const { pecas, p } = c, d = p.dados, v = pecas.vigia, olha = d.fase === 'olha', k = d.t / d.dura;
    if (p.fase === 'jogando' && pecas.fase !== d.fase) {
      if (olha) { c.som(160, 0.35, 'sawtooth', 0.1); c.som(110, 0.4, 'square', 0.06); } else if (d.fase === 'corre') pecas.luz = 0;
      pecas.fase = d.fase;
    }
    // luzes: a 1ª e a 2ª no meio da corrida, a 3ª abre o aviso
    const acesas = olha ? 3 : d.fase === 'aviso' ? 3 : k > 0.66 ? 2 : k > 0.3 ? 1 : 0;
    if (p.fase === 'jogando' && !olha && acesas > pecas.luz) { pecas.luz = acesas; c.som([392, 494, 740][acesas - 1], acesas === 3 ? 0.3 : 0.14, 'triangle', 0.16); }
    for (const [l, n] of pecas.luzes) {
      const cor = n >= acesas ? 0x5b4636 : olha ? 0xff2a1a : 0xffc22e;
      l.material.color.setHex(cor); l.material.emissive.setHex(n >= acesas ? 0 : cor); l.material.emissiveIntensity = 0.45; l.scale.setScalar(n === acesas - 1 && !olha ? 1.15 : 1); l.scale.z = 0.6;
    }
    // antecipação: encolhe e treme; na virada estica e gira para a frente
    const alvo = olha ? 0 : Math.PI, vira = olha ? Math.min(1, d.t / T_VIRA) : 0;
    if (olha) pecas.giro = Math.PI * (1 - vira) ** 2; else pecas.giro += (alvo - pecas.giro) * Math.min(1, dt * 9);
    const enc = d.fase === 'aviso' ? Math.min(1, k * 4) : 0, mola = olha ? Math.exp(-6 * d.t) * Math.cos(d.t * 22) * 0.16 : Math.sin(t * 5) * 0.02;
    const alto = 1 - enc * 0.22 + mola;
    v.scale.set(1 / Math.sqrt(alto), alto, 1 / Math.sqrt(alto)).multiplyScalar(1.15);
    v.rotation.set(0, pecas.giro + enc * Math.sin(t * 38) * 0.09 + enc * 0.35, olha ? 0 : d.fase === 'corre' ? Math.sin(t * 5) * 0.06 : 0);
    // olhos arregalados varrem a pista e grudam em quem foi pego
    const visto = d.fx.at(-1), preso = visto && d.pego[visto.i], mira = preso ? p.jogadores[visto.i].x / LX : Math.sin(t * 3.2);
    pecas.olhar += (mira - pecas.olhar) * Math.min(1, dt * 10);
    for (const { o, pu } of pecas.olhos) { pu.position.x = pecas.olhar * 0.2; pu.position.y = -0.1; o.scale.setScalar(olha ? 1.12 + mola : 1); }
    // a grama inteira amarela no aviso e esquenta enquanto ela olha: dá para ler do sofá sem olhar para a batata
    for (const { m, cores } of pecas.grama) m.material.color.lerp(cores[p.fase !== 'jogando' ? 'corre' : d.fase], Math.min(1, dt * 24));

    for (; pecas.visto < d.fx.length; pecas.visto++) { const e = d.fx[pecas.visto]; c.particulas(e.x, 0.6, e.z, TERRA, 16, 7); c.particulas(e.x, 1.4, e.z, 0xffffff, 6, 5); }
  },
};
