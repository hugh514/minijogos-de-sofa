// Torre de sorvete (Festa: todos contra todos ou times). Cada um leva uma casquinha e anda para pegar as bolas que caem. A pilha é uma
// mola: inclina contra a aceleração, tanto mais quanto mais alta, e se passar do limite perde as bolas de cima. Bola estragada derruba 2.
// O empurrão (A) balança a torre do rival, mas também a de quem empurra. Aos 40 s vence a torre mais alta (em times, a soma da dupla).
import { RAIO, timeDe, quem } from '../logica.mjs';

export const TEMPO = 40, MAXIMO = 12, LX = 10, LZ = 5.4, INCLINA = 0.55;
const MOLA = 16, FREIO = 1.8, PASSO = 0.62, BASE = 3.15, R_PEGA = 1.35, QUEDA = 4.6, ALTO = 5.4, CHANCE_RUIM = 0.2;
const NOMES_TIMES = ['Time laranja', 'Time roxo'];

export const topoDe = h => BASE + h * PASSO;                 // altura em que a próxima bola encosta
const sensivel = h => 0.05 + 0.05 * h;                        // quanto a pilha sente de cada mudança de velocidade
const dono = (p, i) => (p.modo === 'times' ? timeDe(p, i) : i);
const limita = (v, m) => Math.max(-m, Math.min(m, v));

function perde(p, i, quantas) {
  const d = p.dados, t = d.torres[i], h = t.length, l = d.inclina[i];
  if (!h) return;
  t.splice(-quantas).forEach((tipo, k, fora) => d.fx.push({ tipo: 'caiu', i, sabor: tipo, nivel: h - fora.length + k, h, lx: l.x, lz: l.z }));
  p.eventos.push('queda');
  p.celular[i] = { ...p.celular[i], vibra: (p.celular[i].vibra ?? 0) + 1 };
}

function balanca(p, i, dt) {
  const d = p.dados, j = p.jogadores[i], l = d.inclina[i], g = sensivel(d.torres[i].length);
  l.vx += -g * (j.vx - l.ax) - (MOLA * l.x + FREIO * l.vx) * dt; l.vz += -g * (j.vz - l.az) - (MOLA * l.z + FREIO * l.vz) * dt;
  l.ax = j.vx; l.az = j.vz; l.x += l.vx * dt; l.z += l.vz * dt;
  const m = Math.hypot(l.x, l.z);
  if (m <= INCLINA) return;
  l.x *= INCLINA / m * 0.99; l.z *= INCLINA / m * 0.99;
  if (d.torres[i].length > 2) { perde(p, i, Math.min(d.torres[i].length - 2, Math.max(2, Math.ceil(d.torres[i].length / 3)))); l.x *= 0.4; l.z *= 0.4; }       // a casquinha segura as 2 de baixo
  l.vx = l.vz = 0;
}

function caiBolas(p, d, dt) {
  d.bolas = d.bolas.filter(b => {
    b.y -= QUEDA * dt;
    let i = -1, perto = R_PEGA;
    p.jogadores.forEach((j, k) => { const r = Math.hypot(j.x - b.x, j.z - b.z); if (r < perto && b.y <= topoDe(d.torres[k].length)) { i = k; perto = r; } });
    if (i < 0) { if (b.y < 0.3) d.fx.push({ tipo: 'chao', x: b.x, z: b.z, sabor: b.tipo }); return b.y >= 0.3; }
    if (b.tipo < 0) { d.fx.push({ tipo: 'ruim', i }); perde(p, i, 2); }
    else if (d.torres[i].length < MAXIMO) { d.torres[i].push(b.tipo); d.fx.push({ tipo: 'pegou', i, sabor: b.tipo }); p.eventos.push('moeda'); }
    return false;
  });
}

function placar(p) {
  const d = p.dados;
  d.placar = Array(p.modo === 'times' ? 2 : p.jogadores.length).fill(0);
  d.torres.forEach((t, i) => { d.placar[dono(p, i)] += t.length; });
}

function textos(p, v) {
  const d = p.dados, times = p.modo === 'times';
  p.jogadores.forEach((_, i) => {
    const h = d.torres[i].length, bolas = `${h} ${h === 1 ? 'bola' : 'bolas'}`;
    const texto = v === undefined ? (times ? `Sua torre: ${bolas}. Dupla: ${d.placar[timeDe(p, i)]}` : `Sua torre: ${bolas}`) + (h > 5 ? '. Ande com calma!' : '')
      : v < 0 ? 'Empate!' : dono(p, i) === v ? 'Você venceu!' : times ? 'O outro time venceu' : quem(p, v) + ' venceu';
    if (p.celular[i].texto !== texto) p.celular[i] = { ...p.celular[i], texto };
  });
}

export default {
  id: 'sorvete-festa', genero: 'equilibrio', nome: 'Torre de sorvete', dica: 'Pegue as bolas que caem e ande com calma: se a torre inclinar demais, ela desaba!',
  festa: { min: 2, max: 4, modos: ['vs', 'times'] },
  controle: { modo: 'padrao', a: 'Empurra', b: '' }, semPulo: true, semNome: true,
  empurrao: 1.9, rotulo: 'bolas', duracao: TEMPO, tema: 4,
  // câmera baixa, porque a disputa é de altura; recua um pouco quando a torre mais alta cresce
  // e, no fim, desce a cena para a faixa do vencedor não tapar o topo da torre
  camera(p) {
    const h = Math.max(0, ...(p.dados.torres ?? []).map(t => t.length)), fim = p.fase === 'jogando' || p.fase === 'intro' ? 0 : 1;
    return { x: 0, y: 11.5 + h * 0.2, z: 17 + h * 0.5 + fim * 3, ox: 0, oy: 2.9 + h * 0.2 + fim * 1.9, oz: 0 };
  },

  inicia(p) {
    const n = p.jogadores.length;
    p.arena = { tipo: 'ret', lx: 11, lz: 6.5, parede: false };         // sem o muro do motor; atualiza segura todos na praça
    p.jogadores.forEach((j, i) => { j.x = (i - (n - 1) / 2) * 4.6; j.z = i % 2 ? 2 : -1; });
    p.dados = {
      torres: Array.from({ length: n }, () => []), inclina: Array.from({ length: n }, () => ({ x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0 })),
      bolas: [], proxima: 0.3, fx: [], placar: [], aviso: '', avisoCor: '#ffffff',
    };
    placar(p); textos(p);
  },

  atualiza(p, dt) {
    const d = p.dados;
    d.proxima -= dt;
    if (d.proxima <= 0) {
      d.proxima = 1 / (0.05 + 0.33 * p.jogadores.length);
      const y = Math.max(11, topoDe(Math.max(...d.torres.map(t => t.length))) + ALTO);       // nasce sempre acima da torre mais alta: mais de 1 s para fugir da estragada
      const ruim = p.t > 4 && p.rng() < CHANCE_RUIM;
      d.bolas.push({ x: (p.rng() * 2 - 1) * (LX - 0.5), z: (p.rng() * 2 - 1) * (LZ - 0.5), y, tipo: ruim ? -1 : Math.floor(p.rng() * 4) });
    }
    p.jogadores.forEach((j, i) => {
      j.turbo = 0.6;
      const x = limita(j.x, LX), z = limita(j.z, LZ);
      if (x !== j.x) { j.x = x; j.vx = 0; }
      if (z !== j.z) { j.z = z; j.vz = 0; }
      balanca(p, i, dt);
    });
    caiBolas(p, d, dt);
    placar(p);
    if (p.t < TEMPO) return textos(p);
    const maior = Math.max(...d.placar), lideres = d.placar.flatMap((v, k) => (v === maior ? [k] : [])), v = lideres.length === 1 ? lideres[0] : -1;
    d.aviso = v < 0 ? 'Empate!' : (p.modo === 'times' ? NOMES_TIMES[v] : quem(p, v)) + ' venceu!';
    textos(p, v);
    p.jogadores.forEach(j => { j.vx = j.vz = 0; });       // depois do fim só o motor move: ninguém escorrega para fora da praça
    return v;
  },

  monta(c) {
    const { THREE, malha, grupo, pecas, p } = c;
    const CREME = 0xfff2cf, MORANGO = 0xf2788f, MENTA = 0x7fd6b4, CHOCOLATE = 0x7a4528, BISCOITO = 0xe0a253;
    pecas.sabores = [MORANGO, MENTA, CREME, CHOCOLATE];
    pecas.visto = p.dados.fx.length; pecas.soltas = []; pecas.manchas = []; pecas.quica = p.jogadores.map(() => 0);
    const poe = (pai, geo, cor, x, y, z, extra) => { const m = malha(geo, cor, extra); m.position.set(x, y, z); pai.add(m); return m; };
    const bola = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b), cil = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);

    // praça de ladrilhos
    const lad = new THREE.InstancedMesh(new THREE.BoxGeometry(1.92, 0.08, 1.78), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), 77), M = new THREE.Matrix4(), C = new THREE.Color();
    for (let k = 0; k < 77; k++) { const a = k % 11, b = Math.floor(k / 11); lad.setMatrixAt(k, M.makeTranslation(-10 + a * 2, -0.02, -5.57 + b * 1.857)); lad.setColorAt(k, C.set((a + b) % 2 ? 0x8fb7cc : 0xa9cbdb)); }
    lad.receiveShadow = true; grupo.add(lad);
    // carrinho de sorvete no fundo: caixa arredondada, toldo listrado, rodas e casquinha gigante
    const car = new THREE.Group(); car.position.set(0, 0, -7.6); grupo.add(car);
    poe(car, new THREE.CapsuleGeometry(1.1, 4.6, 6, 20), CREME, 0, 1.6, 0).rotation.z = Math.PI / 2;
    poe(car, cil(1.13, 1.13, 4.7, 28), MORANGO, 0, 1.6, 0).rotation.z = Math.PI / 2; poe(car, cil(1.16, 1.16, 3.4, 28), CREME, 0, 1.6, 0).rotation.z = Math.PI / 2;
    for (const x of [-2, 2]) { const r = poe(car, new THREE.TorusGeometry(0.75, 0.14, 10, 28), CHOCOLATE, x, 0.8, 1.15); for (let k = 0; k < 4; k++) poe(r, cil(0.05, 0.05, 1.4, 6), CREME, 0, 0, 0).rotation.z = k * Math.PI / 4; poe(r, bola(0.18), MORANGO, 0, 0, 0.05); }
    for (const x of [-2.5, 2.5]) poe(car, cil(0.08, 0.08, 3, 10), CREME, x, 3.4, 0.4);
    for (let k = 0; k < 8; k++) { const f = poe(car, new THREE.BoxGeometry(0.8, 0.12, 2.4), k % 2 ? CREME : MORANGO, -2.8 + k * 0.8, 4.8, 0.4); f.rotation.x = 0.32; const aba = poe(car, cil(0.4, 0.4, 0.12, 20), k % 2 ? CREME : MORANGO, -2.8 + k * 0.8, 4.42, 1.55); aba.rotation.x = Math.PI / 2; }
    for (const s of [-1, 1]) {       // canteiros redondos dos dois lados, baixos para não parecer torre de ninguém
      const g = new THREE.Group(); g.position.set(s * 7, 0, -7.6); grupo.add(g);
      poe(g, new THREE.CapsuleGeometry(0.6, 3.6, 6, 18), CREME, 0, 0.45, 0).rotation.z = Math.PI / 2;
      for (let k = -2; k <= 2; k++) { poe(g, bola(0.72), 0x3f9f86, k * 0.85, 1.15 + (k % 2 ? 0.12 : 0), 0); poe(g, bola(0.17, 10, 8), k % 2 ? CREME : MORANGO, k * 0.85 + 0.2, 1.75, 0.45); }
    }

    // casquinha de cada um, com guardanapo na cor do dono
    pecas.torres = p.jogadores.map((_, i) => {
      const g = new THREE.Group(), cor = p.modo === 'times' ? c.times[timeDe(p, i)] : c.cores[i]; grupo.add(g);
      poe(g, new THREE.ConeGeometry(0.6, 1.5, 24), BISCOITO, 0, 2.25, 0).rotation.x = Math.PI;
      for (let k = 0; k < 10; k++) for (const s of [-1, 1]) {       // riscos do biscoito
        const a = k * Math.PI / 5, r = poe(g, cil(0.018, 0.018, 1.02, 5), 0xb5732c, Math.cos(a) * 0.36, 2.42, Math.sin(a) * 0.36); r.rotation.order = 'YXZ'; r.rotation.set(0, -a, -0.38); r.rotateX(s * 0.35); r.castShadow = false;
      }
      poe(g, new THREE.CylinderGeometry(0.5, 0.3, 0.55, 24, 1, true), cor, 0, 2.12, 0, { side: THREE.DoubleSide, emissive: cor, emissiveIntensity: 0.25 });
      poe(g, new THREE.TorusGeometry(0.58, 0.09, 10, 28), 0xc98438, 0, 3, 0).rotation.x = Math.PI / 2;
      return g;
    });
    // bola de sorvete com a saia derretida; a estragada tem cara de enjoo, manchas e moscas
    const massa = bola(0.56, 40, 22), q = massa.attributes.position;       // uma malha só: esfera com a saia ondulada embaixo
    for (let k = 0; k < q.count; k++) {
      const y = q.getY(k) / 0.56, a = Math.atan2(q.getZ(k), q.getX(k)), saia = Math.exp(-(((y + 0.42) / 0.2) ** 2)), f = 1 + saia * (0.2 + 0.09 * Math.cos(a * 8));
      q.setXYZ(k, q.getX(k) * f, Math.max(-0.3, y * 0.56) - saia * 0.05 * Math.cos(a * 8), q.getZ(k) * f);
    }
    massa.computeVertexNormals();
    pecas.criaBola = () => {
      const g = new THREE.Group(), corpo = poe(g, massa, CREME, 0, 0, 0, { roughness: 0.55 });
      g.userData = { corpo }; return g;
    };
    pecas.criaRuim = () => {
      const g = pecas.criaBola(), ruim = new THREE.Group(); g.add(ruim);
      for (const s of [-1, 1]) for (const r of [-0.8, 0.8]) { const x = poe(ruim, new THREE.CapsuleGeometry(0.045, 0.24, 3, 6), 0x2b1a38, s * 0.22, 0.14, 0.53); x.rotation.z = r; }
      const boca = poe(ruim, new THREE.TorusGeometry(0.14, 0.045, 6, 14, Math.PI), 0x2b1a38, 0, -0.2, 0.53); boca.castShadow = false;
      for (const [x, y, z] of [[0.4, 0.35, 0.15], [-0.45, 0.1, 0.25], [-0.1, 0.52, 0.1], [0.5, -0.1, 0.15]]) poe(ruim, bola(0.13, 10, 8), 0x5b3a78, x, y, z);
      const moscas = [0, 1, 2].map(() => poe(ruim, bola(0.09, 8, 6), 0x1c1426, 0, 0, 0));
      g.userData.corpo.material.color.set(0x8a9a2e); g.userData.moscas = moscas; return g;
    };
  },

  desenha(c, dt, t) {
    const { THREE, p, pecas } = c, d = p.dados;
    if (!pecas.torres) return;
    const cor = s => (s < 0 ? 0x8a9a2e : pecas.sabores[s]);
    // onde fica a bola k de uma torre de h bolas: a inclinação cresce para o topo
    const lugar = (j, l, k, h) => { const f = ((k + 1) / Math.max(4, h)) ** 1.5 * Math.min(1, h / 4) * (1 + h * 0.22) * 1.6; return [j.x + l.x * f, BASE + 0.28 + k * PASSO - Math.hypot(l.x, l.z) * f * 0.25 + j.y, j.z + l.z * f]; };
    for (; pecas.visto < d.fx.length; pecas.visto++) {
      const e = d.fx[pecas.visto], j = p.jogadores[e.i];
      if (e.tipo === 'pegou') { pecas.quica[e.i] = 0.35; c.particulas(j.x, topoDe(d.torres[e.i].length), j.z, cor(e.sabor), 10, 4); }
      else if (e.tipo === 'ruim') c.particulas(j.x, topoDe(d.torres[e.i].length), j.z, 0x8a9a2e, 24, 7);
      else if (e.tipo === 'chao') { pecas.manchas.push({ x: e.x, z: e.z, sabor: e.sabor, t: 0 }); c.particulas(e.x, 0.3, e.z, cor(e.sabor), 8, 4); }
      else { const [x, y, z] = lugar(j, { x: e.lx, z: e.lz }, e.nivel, e.h); pecas.soltas.push({ x, y, z, vx: e.lx * 9 + (e.nivel % 3 - 1), vy: 3 + e.nivel * 0.25, vz: e.lz * 9 + 1, sabor: e.sabor }); }
    }
    pecas.soltas = pecas.soltas.filter(s => {
      s.vy -= 22 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.y > 0.3) return true;
      if (Math.abs(s.x) < 11 && Math.abs(s.z) < 6.5) pecas.manchas.push({ x: s.x, z: s.z, sabor: s.sabor, t: 0 });
      return false;
    });
    pecas.manchas = pecas.manchas.filter(m => (m.t += dt) < 2.2);

    const visiveis = [];       // [x, y, z, sabor, giro, achata]
    p.jogadores.forEach((j, i) => {
      const g = pecas.torres[i], l = d.inclina[i], h = d.torres[i].length, m = Math.hypot(l.x, l.z), perigo = m > INCLINA * 0.6 ? Math.sin(t * 45) * 0.05 : 0;
      pecas.quica[i] = Math.max(0, pecas.quica[i] - dt);
      g.position.set(j.x + l.x * 0.12, j.y, j.z + l.z * 0.12); g.rotation.set(l.z * 0.1, 0, -l.x * 0.1);
      d.torres[i].forEach((s, k) => { const [x, y, z] = lugar(j, l, k, h); visiveis.push([x + perigo, y, z, s, k * 1.1, 1 - Math.sin(pecas.quica[i] / 0.35 * Math.PI * 2) * 0.22 * (k + 1) / h]); });
    });
    pecas.soltas.forEach(s => visiveis.push([s.x, s.y, s.z, s.sabor, t * 6, 1]));
    const caindo = p.fase === 'jogando' ? d.bolas : [];       // no fim as bolas do ar somem, em vez de ficarem paradas
    caindo.forEach(b => visiveis.push([b.x, b.y, b.z, b.tipo, b.tipo < 0 ? 0 : b.x, 1.06]));
    const ruins = visiveis.filter(v => v[3] < 0).length, boas = c.pool('bolas', visiveis.length - ruins, pecas.criaBola), podres = c.pool('ruins', ruins, pecas.criaRuim);
    let nb = 0, nr = 0;
    visiveis.forEach(([x, y, z, s, giro, achata]) => {
      const g = s < 0 ? podres[nr++] : boas[nb++], u = g.userData; g.position.set(x, y, z); g.rotation.y = giro; g.scale.set(2 - achata, achata, 2 - achata);
      if (s >= 0) u.corpo.material.color.set(cor(s));
      else u.moscas.forEach((m, q) => m.position.set(Math.cos(t * 7 + q * 2.1) * 0.95, 0.35 + Math.sin(t * 9 + q) * 0.3, Math.sin(t * 7 + q * 2.1) * 0.95));
    });
    // alvo no chão embaixo de cada bola que cai: fecha conforme ela chega (branco pega, roxo com X evita)
    const alvos = c.pool('alvos', caindo.length, () => {
      const g = new THREE.Group(), chato = (geo, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; g.add(m); return m; };
      const sombra = chato(new THREE.CircleGeometry(0.6, 24), 0.1), aro = chato(new THREE.RingGeometry(0.86, 1.05, 32), 0.11);
      sombra.material.color.set(0x2b3a4a); sombra.material.opacity = 0.45;
      const xis = [-1, 1].map(s => { const m = chato(new THREE.PlaneGeometry(1.5, 0.22), 0.12); m.rotation.z = s * Math.PI / 4; m.material.color.set(0x6a2a8a); return m; });
      g.userData = { aro, xis }; return g;
    });
    caindo.forEach((b, k) => {
      const u = alvos[k].userData; alvos[k].position.set(b.x, 0, b.z); u.aro.scale.setScalar(0.9 + b.y / 11); u.aro.material.color.set(b.tipo < 0 ? 0x6a2a8a : 0xffffff);
      u.xis.forEach(m => { m.visible = b.tipo < 0; });
    });
    const pocas = c.pool('pocas', pecas.manchas.length, () => { const g = new THREE.Group(); for (const [x, z, r] of [[0, 0, 0.6], [0.5, 0.2, 0.3], [-0.45, 0.3, 0.26], [-0.2, -0.5, 0.3]]) { const m = c.malha(new THREE.SphereGeometry(r, 16, 10), 0xffffff, { roughness: 0.4 }); m.position.set(x, 0, z); m.castShadow = false; g.add(m); } return g; });
    pecas.manchas.forEach((m, k) => { const f = Math.min(1, m.t * 8) * Math.min(1, (2.2 - m.t) * 2); pocas[k].position.set(m.x, 0.08, m.z); pocas[k].scale.set(f, 0.16, f); pocas[k].children.forEach(o => o.material.color.set(cor(m.sabor))); });
  },
};
