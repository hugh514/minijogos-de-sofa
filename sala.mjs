// Direcao de arte: tudo acontece na sala de casa. A espera e o podio mostram a sala; os minijogos sao brinquedos no tapete,
// cercados de objetos gigantes. So geometria e textura (nada de regra). Paleta: vinho, petroleo, mostarda, creme e madeira.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const COR = { vinho: 0x8a2942, petroleo: 0x2c6e70, mostarda: 0xe0a02e, creme: 0xf6e7c8, madeira: 0x9c6238, escuro: 0x2a1630, tomate: 0xd9502f };
export const Y_CHAO = -9;       // o chao da sala fica embaixo da arena (que e a tampa de um pufe ou de uma caixa de brinquedos)

// ---------- texturas ----------
function textura(w, h, pinta, cor = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  pinta(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (cor) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.userData.fixo = true;
  return t;
}
function sorte(s = 7) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const tabuas = textura(1024, 1024, (x, w, h) => {       // assoalho claro: a cor vem do material
  const r = sorte(31), n = 8, l = w / n;
  for (let k = 0; k < n; k++) {
    let y = -r() * h * 0.5;
    while (y < h) {
      const comp = h * (0.35 + r() * 0.35), tom = 205 + r() * 45;
      x.fillStyle = `rgb(${tom},${tom - 6},${tom - 14})`; x.fillRect(k * l, y, l, comp);
      x.strokeStyle = 'rgba(70,35,20,.13)'; x.lineWidth = 2;
      for (let v = 0; v < 5; v++) { const vx = k * l + (v + 0.5) * l / 5 + (r() - 0.5) * 9; x.beginPath(); x.moveTo(vx, y); x.bezierCurveTo(vx + r() * 12 - 6, y + comp * 0.3, vx + r() * 12 - 6, y + comp * 0.7, vx, y + comp); x.stroke(); }
      x.strokeStyle = 'rgba(45,20,15,.5)'; x.lineWidth = 4; x.strokeRect(k * l, y, l, comp);
      y += comp;
    }
  }
});
const trama = textura(128, 128, (x, w) => {       // relevo de tecido: fios cruzados
  x.fillStyle = '#808080'; x.fillRect(0, 0, w, w);
  for (let i = 0; i < 16; i++) for (let k = 0; k < 16; k++) {
    x.fillStyle = (i + k) % 2 ? '#b4b4b4' : '#5c5c5c';
    (i + k) % 2 ? x.fillRect(i * 8 + 1, k * 8 + 2, 7, 4) : x.fillRect(i * 8 + 2, k * 8 + 1, 4, 7);
  }
}, false);
const papel = textura(256, 256, (x, w) => {       // papel de parede: folhas em fileiras desencontradas
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, w);
  x.fillStyle = 'rgba(8,40,48,.17)';
  const folha = (px, py, a) => { x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(13, -18, 0, -42); x.quadraticCurveTo(-13, -18, 0, 0); x.fill(); x.restore(); };
  for (const [px, py] of [[64, 104], [192, 232]]) for (const a of [-0.95, 0, 0.95]) folha(px, py, a);
});
const redondo = textura(1024, 1024, (x, w) => {       // tapete redondo: faixas, losangos e pesponto (cinza, a cor vem do material)
  const m = w / 2; x.translate(m, m);
  for (const [r, c] of [[1, '#b9b9b9'], [0.93, '#ffffff'], [0.9, '#9c9c9c'], [0.72, '#ffffff'], [0.69, '#c9c9c9'], [0.42, '#a8a8a8'], [0.39, '#dcdcdc']]) { x.fillStyle = c; x.beginPath(); x.arc(0, 0, m * r, 0, 7); x.fill(); }
  x.fillStyle = '#e9e9e9';
  for (let k = 0; k < 28; k++) { x.save(); x.rotate(k * Math.PI / 14); x.translate(0, -m * 0.81); x.beginPath(); x.moveTo(0, -30); x.lineTo(20, 0); x.lineTo(0, 30); x.lineTo(-20, 0); x.fill(); x.restore(); }
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 5; x.setLineDash([18, 14]);
  for (const r of [0.965, 0.55]) { x.beginPath(); x.arc(0, 0, m * r, 0, 7); x.stroke(); }
});
const listrado = textura(256, 8, (x, w, h) => { for (let k = 0; k < 16; k++) { x.fillStyle = k % 2 ? '#fff3dc' : '#d4382c'; x.fillRect(k * w / 16, 0, w / 16, h); } });
const mancha = textura(128, 128, (x, w) => {
  const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.62)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
});

// ---------- materiais e formas ----------
export function malha(geo, cor, extra = {}) {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cor, roughness: 0.62, ...extra }));
  m.castShadow = m.receiveShadow = true;
  return m;
}
const tecido = (x = 3, y = x) => { const t = trama.clone(); t.userData = {}; t.repeat.set(x, y); return { roughness: 0.95, bumpMap: t, bumpScale: 0.5 }; };
const macio = (w, h, d, cor, r = 0.35, extra) => malha(new RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2, h / 2, d / 2)), cor, extra);
const em = (m, x, y, z, pai) => { m.position.set(x, y, z); pai?.add(m); return m; };

// Contorno da almofada: superelipse (redonda nos lados, cheia nos cantos, sem reentrancia). 1 nos eixos, ~1,13 na diagonal.
const contorno = (x, y) => { const c = Math.hypot(x, y); return c < 1e-6 ? 1 : c / (Math.abs(x) ** 2.6 + Math.abs(y) ** 2.6) ** (1 / 2.6); };
// Esfera puxada para os cantos: a silhueta de almofada. O topo, os lados e a frente ficam onde a esfera tinha (olhos, chapeu e maos encaixam).
export function geoAlmofada(raio, seg = 40) {
  const g = new THREE.SphereGeometry(raio, seg, Math.round(seg * 0.75)), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const beira = Math.hypot(v.x, v.y) / raio, k = 1 + (contorno(v.x, v.y) - 1) * beira;
    p.setXYZ(i, v.x * k, v.y * k, v.z);
  }
  g.computeVertexNormals();
  // a esfera repete a primeira coluna de vertices no fim: iguala as normais para nao aparecer a emenda
  const n = g.attributes.normal, col = seg + 1;
  for (let y = 0; y * col < p.count; y++) {
    const a = y * col, b = a + seg;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}
// Vivo (o cordao costurado) que contorna a almofada no plano da frente.
export function geoVivo(raio, grossura = 0.035) {
  const pts = [];
  for (let k = 0; k < 64; k++) {
    const a = k * Math.PI / 32, e = raio * contorno(Math.cos(a), Math.sin(a)) + grossura * 0.2;
    pts.push(new THREE.Vector3(Math.cos(a) * e, Math.sin(a) * e, 0));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 72, grossura, 7, true);
}
export const texturaTecido = trama;

// Sombra de contato: uma mancha escura no chao, barata, que prende o objeto no lugar.
export function sombraContato(raio, forca = 0.5) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(raio * 2, raio * 2), new THREE.MeshBasicMaterial({ map: mancha, color: 0x140a18, transparent: true, opacity: forca, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
  return m;
}

// Luz de estudio que envolve tudo: sem ela o lado da sombra fica chapado.
export function luzAmbiente(renderer, cena, forca = 0.38) {
  const gera = new THREE.PMREMGenerator(renderer), quarto = new RoomEnvironment();
  cena.environment = gera.fromScene(quarto, 0.04).texture; cena.environmentIntensity = forca;
  quarto.dispose(); gera.dispose();
}

// ---------- objetos gigantes em volta do tapete (pe no y = 0) ----------
const OBJETOS = {
  pipoca(r) {
    const g = new THREE.Group();
    em(malha(new THREE.CylinderGeometry(3, 2.2, 6.4, 40, 1, true), 0xffffff, { map: listrado, side: THREE.DoubleSide }), 0, 3.2, 0, g);
    const aro = em(malha(new THREE.TorusGeometry(3, 0.13, 8, 48), COR.creme), 0, 6.4, 0, g); aro.rotation.x = Math.PI / 2;
    const n = 90, graos = new THREE.InstancedMesh(new THREE.SphereGeometry(0.52, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n), o = new THREE.Object3D(), c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * 2.7;
      o.position.set(Math.cos(a) * d, 6.2 + (1 - (d / 2.8) ** 2) * 1.5 + r() * 0.3, Math.sin(a) * d); o.scale.setScalar(0.7 + r() * 0.6); o.updateMatrix();
      graos.setMatrixAt(k, o.matrix); graos.setColorAt(k, c.set(k % 4 ? 0xfff6df : 0xf7cf6b));
    }
    graos.castShadow = graos.receiveShadow = true; g.add(graos);
    for (let k = 0; k < 5; k++) em(malha(new THREE.SphereGeometry(0.5, 10, 8), 0xfff6df, { roughness: 0.9 }), 3.2 + r() * 2, 0.4, (r() - 0.5) * 5, g);
    return [g, 3.6];
  },
  caneca(r, cor) {
    const g = new THREE.Group(), perfil = [[0, 0], [2, 0], [2.3, 0.3], [2.4, 1.2], [2.4, 4.6], [2.3, 4.8], [2.1, 4.6], [2.1, 0.8], [0, 0.6]].map(q => new THREE.Vector2(...q));
    g.add(malha(new THREE.LatheGeometry(perfil, 44), cor, { roughness: 0.28, side: THREE.DoubleSide }));
    em(malha(new THREE.TorusGeometry(1.25, 0.34, 14, 32), cor, { roughness: 0.28 }), 2.6, 2.6, 0, g);
    const cafe = em(malha(new THREE.CircleGeometry(2.1, 36), 0x5a2f1a, { roughness: 0.2 }), 0, 4.2, 0, g); cafe.rotation.x = -Math.PI / 2;
    for (const [x, z, s] of [[-0.6, 0.4, 0.55], [0.5, -0.3, 0.45], [0.2, 0.8, 0.35]]) { const m = em(macio(s * 2, s * 1.4, s * 2, 0xfff3e6, 0.25), x, 4.35, z, g); m.rotation.y = r() * 3; }
    return [g, 3.2];
  },
  livros(r) {
    const g = new THREE.Group(), cores = [COR.petroleo, COR.tomate, COR.mostarda];
    let y = 0;
    cores.forEach((c, k) => {
      const w = 7.4 - k * 0.7, d = 5.4 - k * 0.5, h = 1.15, l = new THREE.Group();
      em(macio(w, 0.16, d, c, 0.08), 0, 0.08, 0, l); em(macio(w, 0.16, d, c, 0.08), 0, h - 0.08, 0, l);
      em(macio(0.2, h, d, c, 0.1), -w / 2 + 0.1, h / 2, 0, l);
      em(malha(new THREE.BoxGeometry(w - 0.4, h - 0.3, d - 0.35), COR.creme, { roughness: 1 }), 0, h / 2, 0, l);
      for (const s of [-1, 1]) em(malha(new THREE.BoxGeometry(0.03, h - 0.3, 0.22), COR.creme), -w / 2 - 0.005, h / 2, s * d * 0.32, l);
      l.position.y = y; l.rotation.y = (r() - 0.5) * 0.7; g.add(l); y += h;
    });
    return [g, 4.4];
  },
  controle(r, cor) {
    const g = new THREE.Group(), claro = COR.creme;
    em(macio(6.2, 1.3, 3.2, claro, 0.6), 0, 1, 0, g);
    for (const s of [-1, 1]) {
      const cabo = em(malha(new THREE.SphereGeometry(1.35, 24, 18), claro), s * 2.7, 1.02, 1.2, g); cabo.scale.set(0.95, 0.62, 1.75); cabo.rotation.y = s * 0.42;
      const haste = em(malha(new THREE.CylinderGeometry(0.62, 0.5, 0.75, 24), COR.escuro), s * 1.15, 1.85, 0.75, g); haste.rotation.z = s * 0.08;
      em(malha(new THREE.TorusGeometry(0.5, 0.12, 8, 24), COR.escuro), s * 1.15, 2.22, 0.75, g).rotation.x = Math.PI / 2;
      em(macio(1.7, 0.6, 0.8, cor, 0.25), s * 2.1, 1.3, -1.45, g);
    }
    [[0, -0.5, 0x3f8fd6], [0.5, 0, COR.tomate], [0, 0.5, 0x3faa62], [-0.5, 0, COR.mostarda]].forEach(([x, z, c]) => em(malha(new THREE.CylinderGeometry(0.27, 0.27, 0.3, 20), c, { roughness: 0.3 }), 2.25 + x, 1.75, -0.25 + z, g));
    em(macio(1.4, 0.3, 0.42, COR.escuro, 0.1), -2.25, 1.7, -0.25, g); em(macio(0.42, 0.3, 1.4, COR.escuro, 0.1), -2.25, 1.7, -0.25, g);
    return [g, 4.6];
  },
  almofada(r, cor) {
    const g = new THREE.Group(), corpo = malha(geoAlmofada(3, 48), cor, tecido(10, 6)), vivo = malha(geoVivo(3, 0.13), COR.creme, { roughness: 0.9 });
    g.add(corpo, vivo); em(malha(new THREE.SphereGeometry(0.34, 14, 10), COR.creme), 0, 0, 2.95, g).scale.z = 0.5;
    g.scale.z = 0.5; g.rotation.x = -Math.PI / 2 + 0.12; g.position.y = 1.5;
    const fora = new THREE.Group(); fora.add(g); return [fora, 4];
  },
  blocos(r) {
    const g = new THREE.Group(), cs = [COR.tomate, 0x3f8fb0, COR.mostarda];
    [[-1.5, 1.4, 0], [1.6, 1.4, 0.5], [0, 4.2, 0.2]].forEach(([x, y, z], k) => {
      const b = new THREE.Group(); em(b, x, y, z, g); b.rotation.y = (r() - 0.5) * 0.9;
      b.add(macio(2.75, 2.75, 2.75, 0xe9c794, 0.28));
      for (const [ry, rx] of [[0, 0], [Math.PI / 2, 0], [Math.PI, 0], [-Math.PI / 2, 0], [0, -Math.PI / 2]]) {
        const face = new THREE.Group(); face.rotation.set(rx, ry, 0); b.add(face);
        const forma = [new THREE.CylinderGeometry(0.8, 0.8, 0.12, 32), new RoundedBoxGeometry(1.4, 0.12, 1.4, 3, 0.05), new THREE.CylinderGeometry(0.95, 0.95, 0.12, 3)][k];
        em(malha(forma, cs[k]), 0, 0, 1.37, face).rotation.x = Math.PI / 2;
      }
    });
    return [g, 3.6];
  },
  novelo(r, cor) {
    const g = new THREE.Group(); em(malha(new THREE.SphereGeometry(2.3, 32, 24), cor, { roughness: 1 }), 0, 2.4, 0, g);
    for (let k = 0; k < 16; k++) { const f = em(malha(new THREE.TorusGeometry(2.3, 0.13, 6, 44), cor, { roughness: 1 }), 0, 2.4, 0, g); f.rotation.set(Math.floor(k / 4) * 0.9 + (k % 4) * 0.11, Math.floor(k / 4) * 1.3, 0); }
    const pts = [[2, 0.3, 1], [3.4, 0.15, 2], [4.4, 0.15, 0.8], [5.6, 0.15, 1.9], [7, 0.15, 1]].map(q => new THREE.Vector3(...q));
    g.add(malha(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.14, 6), cor, { roughness: 1 }));
    return [g, 2.8];
  },
  pato() {
    const g = new THREE.Group(), am = 0xf4c02f, bola = (rr, x, y, z, sx, sy, sz, c = am) => em(malha(new THREE.SphereGeometry(rr, 32, 22), c, { roughness: 0.25 }), x, y, z, g).scale.set(sx, sy, sz);
    bola(2.3, 0, 1.9, 0, 1, 0.85, 1.25); bola(1.45, 0, 4.3, 1.2, 1, 1, 1); bola(0.75, 0, 4.1, 2.7, 1.2, 0.4, 1, COR.tomate); bola(0.9, 0, 2.7, -2.5, 0.9, 0.7, 1);
    for (const s of [-1, 1]) { bola(0.24, s * 0.62, 4.75, 2.42, 1, 1.2, 0.6, 0x1c1220); bola(1.2, s * 2.05, 2.2, -0.2, 0.35, 0.7, 1.2); }
    return [g, 3.2];
  },
  giz(r) {
    const g = new THREE.Group();
    [COR.tomate, 0x3f8fb0, 0x4fa35e].forEach((c, k) => {
      const l = new THREE.Group(); l.position.set(k * 0.4 - 0.5, 0.55, (k - 1) * 1.9); l.rotation.y = (r() - 0.5) * 0.8; g.add(l);
      const t = malha(new THREE.CylinderGeometry(0.55, 0.55, 5.4, 24), c); t.rotation.z = Math.PI / 2; l.add(t);
      for (const x of [-1.9, 1.9]) { const f = malha(new THREE.CylinderGeometry(0.57, 0.57, 0.3, 24), COR.escuro); f.rotation.z = Math.PI / 2; f.position.x = x; l.add(f); }
      const p = malha(new THREE.CylinderGeometry(0.2, 0.46, 0.9, 24), c); p.rotation.z = -Math.PI / 2; p.position.x = 3.1; l.add(p);
    });
    return [g, 3.6];
  },
};
const LUGARES = [[-21, -9], [22, -8], [-27, 5], [28, 4], [-12, -25], [12, -26], [-31, -20], [32, -20], [-22, 18], [23, 18]];
// Enche o grupo com os objetos do lugar. r: gerador fixo por minijogo; T.objetos (opcional) escolhe quais.
export function objetosDoTapete(grupo, r) {
  const nomes = Object.keys(OBJETOS), cores = [COR.petroleo, COR.vinho, COR.mostarda, COR.tomate, 0x5a8f5c];
  for (let k = nomes.length - 1; k > 0; k--) { const i = Math.floor(r() * (k + 1)); [nomes[k], nomes[i]] = [nomes[i], nomes[k]]; }
  LUGARES.forEach(([x, z], k) => {
    const [g, raio] = OBJETOS[nomes[k % nomes.length]](r, cores[Math.floor(r() * cores.length)]), fora = new THREE.Group();
    g.rotation.y += (r() - 0.5) * 1.6; fora.add(g);
    em(sombraContato(raio * 1.5, 0.55), 0, 0.09, 0, fora);
    fora.position.set(x + (r() - 0.5) * 3, Y_CHAO, z + (r() - 0.5) * 3); grupo.add(fora);
  });
}
// Chao da sala com o tapete no meio. Devolve quem pinta de acordo com o tema.
export function chaoDaSala(cena) {
  const t = tabuas.clone(); t.userData = { fixo: true }; t.repeat.set(26, 26);
  const chao = new THREE.Mesh(new THREE.CircleGeometry(420, 48), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
  chao.rotation.x = -Math.PI / 2; chao.position.y = Y_CHAO; chao.receiveShadow = true;
  const tapete = new THREE.Mesh(new THREE.CylinderGeometry(36, 36.3, 0.16, 96), new THREE.MeshStandardMaterial({ map: redondo, roughness: 1 }));
  tapete.position.y = Y_CHAO; tapete.receiveShadow = true;
  // la longe, a parede da sala com rodape, a janela e o sofa: so aparecem nos minijogos vistos de lado
  const mp = papel.clone(); mp.userData = { fixo: true }; mp.repeat.set(34, 5);
  const parede = new THREE.Mesh(new THREE.CylinderGeometry(128, 128, 130, 64, 1, true), new THREE.MeshStandardMaterial({ map: mp, roughness: 1, side: THREE.BackSide })); parede.position.y = Y_CHAO + 65;
  const rodape = new THREE.Mesh(new THREE.CylinderGeometry(127, 127, 9, 64, 1, true), new THREE.MeshStandardMaterial({ color: COR.creme, roughness: 0.7, side: THREE.BackSide })); rodape.position.y = Y_CHAO + 4.5;
  const movel = sofa(); movel.scale.setScalar(5.2); movel.position.set(-14, Y_CHAO, -96); movel.rotation.y = 0.12;
  const janela = janelaDaSala(); janela.scale.setScalar(9); janela.position.set(44, Y_CHAO + 58, -117); janela.rotation.y = -0.36;
  for (const o of [movel, janela]) o.traverse(m => { m.castShadow = m.receiveShadow = false; });
  const g = new THREE.Group(), base = new THREE.Color(); g.add(chao, tapete, parede, rodape, movel, janela); cena.add(g);
  return { grupo: g, pinta(madeira, cor, muro) {
    chao.material.color.set(madeira); parede.material.color.set(muro);
    tapete.material.color.set(cor).lerp(base.set(madeira), 0.22);       // quem joga e sempre o mais saturado da tela
  } };
}

// ---------- a sala da espera e do podio ----------
export const ASSENTOS = [-5.3, -2.65, 0, 2.65, 5.3];
export function sofa() {       // tres lugares largos, com vivo nas almofadas e pes de madeira. Assento em y = 2,05
  const g = new THREE.Group(), pano = tecido(4, 2), claro = 0xa0344e, vivo = 0x5e1a30;
  em(macio(15.4, 1.3, 4.6, COR.vinho, 0.35, pano), 0, 1, -0.7, g);
  em(macio(15.4, 4.6, 1.5, COR.vinho, 0.7, pano), 0, 3.1, -2.7, g);
  for (const s of [-1, 1]) {
    em(macio(1.7, 3.1, 5, COR.vinho, 0.75, pano), s * 8, 1.95, -0.6, g);
    for (const z of [1, -2.6]) em(malha(new THREE.CylinderGeometry(0.22, 0.13, 0.5, 14), 0x7a4a2a), s * 7.6, 0.25, z, g);
  }
  for (const x of [-4.85, 0, 4.85]) {
    em(macio(4.75, 0.85, 3.9, claro, 0.36, pano), x, 1.75, -0.3, g);
    const costas = em(macio(4.7, 2.9, 1.1, claro, 0.5, pano), x, 3.65, -1.75, g); costas.rotation.x = -0.13;
    for (const [bx, by] of [[-1, 0.35], [1, 0.35]]) em(malha(new THREE.SphereGeometry(0.13, 12, 8), vivo), x + bx, 3.65 + by, -1.12, g).scale.z = 0.5;
  }
  return g;
}
function janelaDaSala() {       // caixilho creme e a noite da cidade la fora
  const j = new THREE.Group();
  const noite = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.9), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 u; void main(){ vec3 c = mix(vec3(.93,.42,.27), vec3(.13,.13,.33), smoothstep(.0,.75,u.y)); float l = smoothstep(.092,.085,distance((u-vec2(.74,.68))*vec2(1.28,1.),vec2(0.)));
      float p = smoothstep(.0,.01,.16+.05*step(.5,fract(u.x*4.3))+.07*step(.6,fract(u.x*2.7+.2))-u.y); c = mix(c, vec3(1.,.93,.74), l); c = mix(c, vec3(.1,.07,.17), p); gl_FragColor = vec4(c,1.); }` })); em(noite, 0, 0, 0.02, j);
  for (const [w, h, x, y] of [[5.7, 0.35, 0, 2.05], [5.7, 0.35, 0, -2.05], [0.35, 4.4, -2.65, 0], [0.35, 4.4, 2.65, 0], [0.2, 4, 0, 0], [5, 0.2, 0, 0.1]]) em(macio(w, h, 0.4, COR.creme, 0.08), x, y, 0.12, j);
  em(macio(6.4, 0.25, 1, COR.creme, 0.1), 0, -2.3, 0.4, j);
  return j;
}
export function sala() {       // parede, rodape, janela, quadros, luzinhas, abajur, planta, tapete e o que ficou no chao
  const g = new THREE.Group(), zp = -5.6, r = sorte(99);
  const mp = papel.clone(); mp.userData = { fixo: true }; mp.repeat.set(26, 9);
  const parede = new THREE.Mesh(new THREE.PlaneGeometry(90, 30), new THREE.MeshStandardMaterial({ color: COR.petroleo, map: mp, roughness: 0.95 })); parede.position.set(0, 15, zp); parede.receiveShadow = true; g.add(parede);
  em(macio(90, 1.1, 0.3, COR.creme, 0.1), 0, 0.55, zp + 0.15, g);
  const mt = tabuas.clone(); mt.userData = { fixo: true }; mt.repeat.set(7, 4);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(90, 46), new THREE.MeshStandardMaterial({ color: 0xb87948, map: mt, roughness: 0.55 })); chao.rotation.x = -Math.PI / 2; chao.position.z = zp + 23; chao.receiveShadow = true; g.add(chao);
  const tapete = malha(new THREE.CylinderGeometry(10.4, 10.5, 0.12, 80), COR.mostarda, { map: redondo, roughness: 1 }); tapete.scale.z = 0.62; tapete.position.set(0, 0.06, 3.6); tapete.castShadow = false; g.add(tapete);
  // quadros tortos de familia: formas simples, uma piada interna do jogo
  const quadro = (x, y, w, h, fundo, pinta, gira) => {
    const q = new THREE.Group(); em(q, x, y, zp + 0.18, g); q.rotation.z = gira;
    q.add(macio(w + 0.5, h + 0.5, 0.3, 0xc98f4a, 0.12)); em(malha(new THREE.PlaneGeometry(w, h), fundo, { roughness: 0.9 }), 0, 0, 0.16, q); pinta(q);
  };
  const cara = (q, x, y, s, cor) => {
    const a = em(malha(geoAlmofada(0.8, 24), cor), x, y, 0.2, q); a.scale.set(s, s, s * 0.15);
    for (const k of [-1, 1]) em(new THREE.Mesh(new THREE.CircleGeometry(0.1 * s, 12), new THREE.MeshBasicMaterial({ color: 0x1c1220 })), x + k * 0.26 * s, y + 0.1 * s, 0.2 + 0.13 * s, q);
  };
  quadro(-5.4, 7.7, 2.5, 2, COR.creme, q => { cara(q, -0.55, -0.1, 0.62, 0x2f7df6); cara(q, 0.55, -0.1, 0.62, 0xf0458f); }, 0.035);
  quadro(-1.9, 8.1, 1.7, 2.3, COR.mostarda, q => cara(q, 0, 0, 0.8, 0x35c26b), -0.05);
  em(janelaDaSala(), 4, 7.9, zp + 0.1, g);
  // varal de luzinhas
  const fio = [], cores = [0xffc766, 0xff8a5c, 0xffe3a0], lamp = [];
  for (let k = 0; k <= 56; k++) { const x = -13 + k * 0.5, s = ((x + 13) % 7) / 7; fio.push(new THREE.Vector3(x, 10.9 - Math.sin(s * Math.PI) * 1, zp + 0.5)); }
  g.add(malha(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fio), 160, 0.035, 5), COR.escuro));
  for (let k = 2; k < 56; k += 3) { const b = em(malha(new THREE.SphereGeometry(0.17, 12, 10), 0x5a2a10, { emissive: cores[k % 3], emissiveIntensity: 1.3 }), fio[k].x, fio[k].y - 0.25, fio[k].z, g); b.scale.y = 1.3; b.castShadow = false; lamp.push(b); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: mancha, color: cores[k % 3], transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(1.5); em(h, b.position.x, b.position.y, b.position.z + 0.1, g); }
  // abajur de pe
  const a = new THREE.Group(); em(a, -10.4, 0, -2.6, g);
  a.add(em(malha(new THREE.CylinderGeometry(0.9, 1, 0.2, 28), 0x7a4a2a), 0, 0.1, 0)); a.add(em(malha(new THREE.CylinderGeometry(0.09, 0.09, 6.4, 10), 0xc98f4a, { metalness: 0.5, roughness: 0.35 }), 0, 3.3, 0));
  const cupula = em(malha(new THREE.CylinderGeometry(0.95, 1.6, 1.8, 32, 1, true), 0xffdf9e, { side: THREE.DoubleSide, emissive: 0xffa63d, emissiveIntensity: 0.85 }), 0, 7, 0, a); cupula.castShadow = false;
  const luz = new THREE.PointLight(0xffb060, 95, 26, 2); luz.position.set(-10, 6.7, -1.4); g.add(luz);
  const tv = new THREE.PointLight(0x7fb4ff, 55, 34, 2); tv.position.set(2, 4.2, 13); g.add(tv);       // a TV fica do lado de ca: pisca de leve no rosto de quem joga
  // planta
  const v = new THREE.Group(); em(v, 10.4, 0, -2.4, g);
  v.add(em(malha(new THREE.CylinderGeometry(1.05, 0.75, 1.7, 28), COR.tomate), 0, 0.85, 0));
  for (let k = 0; k < 13; k++) { const f = em(malha(new THREE.SphereGeometry(1, 16, 10), k % 3 ? 0x4b8b57 : 0x69a765, { roughness: 0.75 }), 0, 1.7, 0), h = new THREE.Group(); f.scale.set(0.34, 1.35, 0.08); f.position.y = 1.35; h.add(f); h.position.y = 1.55; h.rotation.set(0, k * 2.4, 0.25 + (k % 4) * 0.24, 'YXZ'); v.add(h); }
  // no chao: pipoca, controle e almofada jogada
  const trecos = g.userData.trecos = new THREE.Group(); g.add(trecos);       // o que ficou jogado no tapete: sai da frente quando o tabuleiro entra
  const chaoCom = (nome, esc, x, z, ry, cor) => { const [o, raio] = OBJETOS[nome](r, cor); o.scale.multiplyScalar(esc); o.position.y *= esc; o.rotation.y += ry; const f = new THREE.Group(); f.add(o); em(sombraContato(raio * esc * 1.5, 0.45), 0, 0.02, 0, f); em(f, x, 0.12, z, trecos); };
  chaoCom('pipoca', 0.3, 7.7, 4, 0.4); chaoCom('controle', 0.36, -0.6, 5.4, 0.35, COR.petroleo); chaoCom('almofada', 0.45, -6.6, 4.6, 0.5, COR.petroleo); chaoCom('livros', 0.3, 3.4, 5.6, -0.4);
  em(sombraContato(10, 0.6), 0, 0.14, -0.4, g).scale.y = 0.42;
  g.userData.anima = t => {
    tv.intensity = 48 + Math.sin(t * 2.3) * 8 + Math.sin(t * 7.1 + 1) * 5; tv.color.setHSL(0.6 + Math.sin(t * 0.45) * 0.05, 0.75, 0.72);
    lamp.forEach((b, k) => { b.material.emissiveIntensity = 1.15 + Math.sin(t * 1.4 + k * 2.1) * 0.35; });
  };
  return g;
}

// ---------- tabuleiro: um caminho de almofadas costurado no tapete, da ponta da sala ate o sofa ----------
const FILA = 8, TOPO_CASA = 0.62;
// Onde fica cada casa: vai e volta em filas de 8 ate a frente do sofa; a ultima e o proprio assento.
export function posCasa(k, total) {
  if (k >= total) return { x: 5.3, y: 2.12, z: 0.5 };
  const fila = Math.floor(k / FILA), col = k % FILA;
  return { x: (fila % 2 ? FILA - 1 - col : col) * 2.5 - 8.75, y: TOPO_CASA, z: 10.6 - fila * 3 };
}
// Desenhos das casas especiais, num quadro de 128: mola, furo na costura, carta e ima.
const ESTAMPA = {
  mola: [0x4f9a5c, x => { x.beginPath(); for (let k = 0; k <= 4; k++) { const y = 98 - k * 15; x.moveTo(38, y); x.lineTo(90, y - 8); } x.stroke(); x.beginPath(); x.moveTo(44, 30); x.lineTo(64, 12); x.lineTo(84, 30); x.stroke(); }],
  furo: [0x4a2436, x => { x.beginPath(); x.moveTo(26, 42); x.lineTo(48, 62); x.lineTo(40, 78); x.lineTo(70, 74); x.lineTo(66, 96); x.lineTo(102, 84); x.stroke(); for (const [a, b] of [[34, 62], [54, 84], [84, 96]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(a + 12, b - 20); x.stroke(); } }],
  carta: [0xe0a02e, x => { x.save(); x.translate(64, 64); x.rotate(-0.16); x.beginPath(); x.roundRect(-26, -38, 52, 76, 8); x.stroke(); x.beginPath(); x.moveTo(0, -18); x.lineTo(14, 0); x.lineTo(0, 18); x.lineTo(-14, 0); x.closePath(); x.fill(); x.restore(); }],
  ima: [0xc2412f, x => { x.lineWidth = 20; x.lineCap = 'butt'; x.beginPath(); x.moveTo(38, 28); x.lineTo(38, 66); x.arc(64, 66, 26, Math.PI, 0, true); x.lineTo(90, 28); x.stroke(); x.lineWidth = 6; x.strokeStyle = '#c2412f'; x.beginPath(); x.moveTo(24, 46); x.lineTo(104, 46); x.stroke(); }],
};
export function tabuleiro(total, efeitos) {
  const g = new THREE.Group(), pano = tecido(2);
  em(macio(24, 0.14, 11.6, COR.creme, 0.07, tecido(9, 4)), 0, 0.09, 7.6, g).castShadow = false;
  em(macio(23.2, 0.14, 10.8, COR.petroleo, 0.07, tecido(9, 4)), 0, 0.12, 7.6, g).castShadow = false;
  const linha = Array.from({ length: total }, (_, k) => { const c = posCasa(k, total); return new THREE.Vector3(c.x, 0.22, c.z); });
  linha.push(new THREE.Vector3(5.3, 0.22, 2.2));
  for (let k = 1; k < linha.length; k++) for (let q = 1; q < 6; q++) {       // pesponto entre uma casa e a outra
    const m = em(macio(0.3, 0.05, 0.12, COR.creme, 0.02), 0, 0, 0, g); m.castShadow = false;
    m.position.lerpVectors(linha[k - 1], linha[k], q / 6); m.rotation.y = -Math.atan2(linha[k].z - linha[k - 1].z, linha[k].x - linha[k - 1].x);
  }
  const corpo = geoAlmofada(1.06, 32), vivo = geoVivo(1.06, 0.06), plano = new THREE.CircleGeometry(0.72, 28);
  for (let k = 0; k < total; k++) {
    const { x, z } = posCasa(k, total), tipo = efeitos[k], [cor, pinta] = ESTAMPA[tipo] ?? [k % 2 ? 0xead7b0 : 0xd9b98a], casa = em(new THREE.Group(), x, 0.36, z, g);
    casa.rotation.set(-Math.PI / 2, 0, k % 2 ? 0.05 : -0.05);
    const a = malha(corpo, cor, pano); a.scale.z = 0.27; const v = malha(vivo, new THREE.Color(cor).multiplyScalar(0.6), { roughness: 0.9 });
    const t = textura(128, 128, q => {
      q.strokeStyle = q.fillStyle = tipo ? '#fff6e0' : '#7a4a2ab0'; q.lineWidth = 9; q.lineCap = q.lineJoin = 'round';
      if (tipo) return pinta(q);
      q.font = '800 72px "Baloo 2",system-ui,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(k || 'ir', 64, 70);
    });
    const e = em(new THREE.Mesh(plano, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.95, depthWrite: false })), 0, 0, 0.3, casa); e.receiveShadow = true;
    casa.add(a, v);
  }
  return g;
}
// Dado de espuma. valor vira a face para a frente do grupo; as faces somam 7, como num dado de verdade.
const PONTOS_DADO = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]], 6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]] };
export const FACE_DADO = { 1: [0, 0], 6: [0, Math.PI], 2: [0, -Math.PI / 2], 5: [0, Math.PI / 2], 3: [Math.PI / 2, 0], 4: [-Math.PI / 2, 0] };       // giro (x, y) que traz a face para a frente
export function dado(cor, tinta) {
  const g = new THREE.Group(), bola = new THREE.CircleGeometry(0.1, 16), mt = new THREE.MeshStandardMaterial({ color: tinta, roughness: 0.8 });
  g.add(macio(1, 1, 1, cor, 0.17, tecido(1)));
  for (const [v, lista] of Object.entries(PONTOS_DADO)) {
    const face = new THREE.Group(), [rx, ry] = FACE_DADO[v]; face.rotation.set(-rx, -ry, 0);
    for (const [x, y] of lista) em(new THREE.Mesh(bola, mt), x * 0.24, y * 0.24, 0.505, face);
    g.add(face);
  }
  return g;
}
