// Carrinho bate-bate (Festa: todos contra todos ou times). O joystick diz para onde o carrinho vira e ele acelera deslizando;
// A arma e solta um arranque com recarga. Acertar de frente a lateral ou a traseira de um rival vale 1, 2 ou 3 pontos pela força.
// Frente com frente só quica. Cada par conta uma vez por intervalo. No fim do tempo vence quem (ou o time que) tiver mais pontos.
import { posicionaCantos, timeDe, quem, colide } from '../logica.mjs';

export const TEMPO = 40, LX = 10.5, LZ = 6.6, R_CARRO = 1.25, T_PAR = 1.2, RECARGA = 2;
const CANTO = 3, ACEL = 11, TURBO_ITEM = 1.5, GIRO = 4.5, DESLIZE = 0.3, ARRANQUE = 10, T_ARMA = 0.12;
const FORCAS = [4, 8, 12], FRENTE = 0.6;        // velocidades mínimas de 1, 2 e 3 pontos; cosseno do bico (uns 53 graus para cada lado)
const NOME_TIME = ['laranja', 'roxo'];

const times = p => p.modo === 'times';
const dono = p => i => (times(p) ? timeDe(p, i) : i);
const corDe = (c, i) => (times(c.p) ? c.times[timeDe(c.p, i)] : c.cores[i]);
const limita = (v, m) => Math.max(-m, Math.min(m, v));
const volta = a => Math.atan2(Math.sin(a), Math.cos(a));

function textos(p, r) {
  const d = p.dados, de = dono(p);
  if (r !== undefined) d.aviso = r < 0 ? 'Empate!' : times(p) ? `Time ${NOME_TIME[r]} venceu!` : `${quem(p, r)} venceu!`;
  p.jogadores.forEach((_, i) => {
    const t = r === undefined ? `${times(p) ? 'Pontos do time' : 'Seus pontos'}: ${d.placar[de(i)]}. Bata de frente no lado ou atrás do rival!`
      : r < 0 ? 'Empate!' : de(i) === r ? 'Você venceu!' : 'Não foi desta vez. Boa batida!';
    if (p.celular[i].texto !== t) p.celular[i] = { ...p.celular[i], texto: t };
  });
}

// Borracha em volta da pista de cantos redondos: segura o carrinho e devolve boa parte da velocidade.
function borda(p, j) {
  const dx = j.x - limita(j.x, LX - CANTO), dz = j.z - limita(j.z, LZ - CANTO), dist = Math.hypot(dx, dz), sobra = dist - (CANTO - R_CARRO);
  if (sobra <= 0) return;
  const nx = dx / dist, nz = dz / dist, v = j.vx * nx + j.vz * nz;
  j.x -= nx * sobra; j.z -= nz * sobra;
  if (v <= 0) return;
  j.vx -= 1.7 * v * nx; j.vz -= 1.7 * v * nz;
  if (v > 3) { p.eventos.push('batida'); p.dados.fx.push({ tipo: 'borda', x: j.x + nx * R_CARRO, z: j.z + nz * R_CARRO }); }
}

function batida(p, a, b) {
  const d = p.dados, js = p.jogadores, dx = js[b].x - js[a].x, dz = js[b].z - js[a].z, dist = Math.hypot(dx, dz);
  if (dist >= R_CARRO * 2 || dist === 0) return;
  const nx = dx / dist, nz = dz / dist, va = js[a].vx * nx + js[a].vz * nz, vb = -(js[b].vx * nx + js[b].vz * nz), chega = va + vb;
  const bico = (i, s) => s * (Math.sin(d.ang[i]) * nx + Math.cos(d.ang[i]) * nz) > FRENTE;       // o ponto do choque está no bico deste carrinho?
  const bicoA = bico(a, 1), bicoB = bico(b, -1);
  colide(js[a], js[b], R_CARRO, R_CARRO, 1, 1, 1.7);
  if (chega < FORCAS[0]) return;
  p.eventos.push('batida');
  d.fx.push({ tipo: 'choque', x: js[a].x + nx * R_CARRO, z: js[a].z + nz * R_CARRO, i: a, k: b });
  const par = a + '-' + b, livre = !(d.pares[par] > 0), de = dono(p);
  const [i, k, v] = bicoA ? [a, b, va] : [b, a, vb];
  if (bicoA === bicoB || !livre || v < FORCAS[0] / 2 || de(i) === de(k)) return;
  const pontos = FORCAS.filter(f => chega >= f).length;
  d.pares[par] = T_PAR;
  d.placar[de(i)] += pontos;
  const lado = (Math.sin(d.ang[k]) * nz - Math.cos(d.ang[k]) * nx) * (i === a ? 1 : -1);       // visto do atacante, seja qual for o índice dele
  d.giro[k] = (lado > 0 ? 1 : -1) * (3 + pontos * 3);       // o atingido roda
  d.fx.push({ tipo: 'ponto', x: js[i].x, z: js[i].z, i, pontos });
  p.eventos.push('moeda');
  p.celular[k] = { ...p.celular[k], vibra: (p.celular[k].vibra ?? 0) + 1 };
}

export default {
  id: 'bate-bate-festa', genero: 'empurra', nome: 'Carrinho bate-bate',
  dica: 'Bata com a frente do carrinho no lado ou atrás dos rivais: quanto mais forte, mais pontos.',
  festa: { min: 2, max: 4, modos: ['vs', 'times'] },
  controle: { modo: 'padrao', a: 'Arranca', b: '' }, semCarta: ['turbo'], semDash: true, semPulo: true, semNome: true,
  rotulo: 'pontos', duracao: TEMPO, tema: 2,

  inicia(p) {
    const n = p.jogadores.length;
    p.arena = { tipo: 'ret', lx: LX - 1, lz: LZ - 1, parede: false };       // menor que a pista: o palco e a borda de cantos redondos são daqui
    posicionaCantos(p, 7.2, n === 2 ? 0 : 3.6);
    if (n === 3) p.jogadores[2].x = 0;
    p.dados = {
      ang: p.jogadores.map(j => Math.atan2(-j.x, -j.z)), giro: Array(n).fill(0), cd: Array(n).fill(0), arma: Array(n).fill(0),
      pares: {}, placar: Array(times(p) ? 2 : n).fill(0), fx: [], aviso: 'Bata de lado ou por trás!', avisoCor: '#ffd23f',
    };
    p.jogadores.forEach(j => { j.turbo = 0; });       // quem acelera é o carrinho, não o motor (semMovimento apagaria o joystick na explicação)
    textos(p);
  },

  atualiza(p, dt) {
    const d = p.dados, js = p.jogadores, mod = p.mod ?? {}, sinal = mod.inverte ? -1 : 1;
    if (p.t > 2.2) d.aviso = '';
    js.forEach((j, i) => {
      const x = j.ent.x * sinal, y = j.ent.y * sinal, mag = Math.hypot(x, y), gelo = j.liso > 0 || !!mod.atrito;
      d.cd[i] -= dt;
      d.ang[i] = volta(d.ang[i] + d.giro[i] * dt); d.giro[i] *= Math.pow(0.03, dt);
      if (!gelo) { const k = Math.pow(DESLIZE / 0.1, dt); j.vx *= k; j.vz *= k; }       // o atrito do motor é forte para um carrinho: desfaz uma parte
      if (mag > 0.15) {
        const falta = volta(Math.atan2(x, y) - d.ang[i]);
        d.ang[i] = volta(d.ang[i] + limita(falta, GIRO * dt));
        const a = ACEL * (gelo ? 0.5 : 1) * (mod.acel ?? 1) * (j.turboItem > 0 ? TURBO_ITEM : 1) * mag * Math.max(0.2, Math.cos(falta)) * dt;
        j.vx += Math.sin(d.ang[i]) * a; j.vz += Math.cos(d.ang[i]) * a;
      }
      if (d.arma[i] > 0) {
        d.arma[i] -= dt;
        if (d.arma[i] <= 0) { j.vx += Math.sin(d.ang[i]) * ARRANQUE; j.vz += Math.cos(d.ang[i]) * ARRANQUE; p.eventos.push('dash'); d.fx.push({ tipo: 'arranque', x: j.x, z: j.z, i }); }
      } else if (j.apertouA > 0 && d.cd[i] <= 0) { d.arma[i] = T_ARMA; d.cd[i] = RECARGA; }
    });
    for (const k in d.pares) d.pares[k] -= dt;
    for (let a = 0; a < js.length; a++) for (let b = a + 1; b < js.length; b++) batida(p, a, b);
    js.forEach(j => borda(p, j));

    let r;
    if (p.t >= TEMPO) {
      const maior = Math.max(...d.placar);
      r = d.placar.filter(v => v === maior).length > 1 ? -1 : d.placar.indexOf(maior);
      js.forEach(j => { j.vx = j.vz = 0; });        // no resultado a borda não é mais conferida: ninguém pode seguir deslizando
    }
    textos(p, r);
    return r;
  },

  camera: () => ({ x: 0, y: 17.5, z: 12.2, ox: 0, oy: 0, oz: -0.6 }),

  monta(c) {
    const { THREE, malha, grupo, pecas } = c, CREME = 0xfff0d2, VERMELHO = 0xd63c34, LUZ = 0xffcb45, METAL = 0x2a2740;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // contorno de cantos redondos, afastado "f" da pista
    const contorno = f => {
      const s = new THREE.Shape(), r = CANTO + f;
      [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sz, q]) => s.absarc(sx * (LX - CANTO), sz * (LZ - CANTO), r, q * Math.PI / 2, (q + 1) * Math.PI / 2));
      s.closePath(); return s;
    };
    const plano = (forma, y, cor) => {
      const m = malha(new THREE.ShapeGeometry(forma, 20), cor, { roughness: 0.85, side: THREE.DoubleSide });
      m.rotation.x = Math.PI / 2; m.position.y = y; m.castShadow = false; grupo.add(m); return m;
    };
    // piso de circo: raios em dois tons, da estrela do meio até a borda
    const palco = malha(new THREE.ExtrudeGeometry(contorno(1.25), { depth: 0.7, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.15, bevelSegments: 3, curveSegments: 20 }), METAL, { roughness: 0.6 });
    palco.rotation.x = Math.PI / 2; palco.position.y = -0.15; grupo.add(palco);
    plano(contorno(0.6), 0.02, 0x51458a);
    const pts = contorno(0.3).getSpacedPoints(480), raios = [];
    pts.forEach((a, k) => {
      const b = pts[(k + 1) % pts.length];
      if (Math.floor((Math.atan2((a.y + b.y) / 2, (a.x + b.x) / 2) + Math.PI) / (Math.PI / 10)) % 2) raios.push(0, 0, 0, b.x, 0, b.y, a.x, 0, a.y);
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(raios, 3)); geo.computeVertexNormals();
    const leque = malha(geo, 0x62559f, { roughness: 0.85, side: THREE.DoubleSide }); leque.position.y = 0.035; leque.castShadow = false; grupo.add(leque);
    const estrela = (r, bico = 0.48) => {
      const s = new THREE.Shape();
      for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * bico : r; s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
      s.closePath(); return s;
    };
    const roda = new THREE.Shape().absarc(0, 0, 2.3, 0, Math.PI * 2); plano(roda, 0.05, CREME);
    plano(new THREE.Shape().absarc(0, 0, 2.05, 0, Math.PI * 2), 0.06, VERMELHO); plano(estrela(1.85), 0.07, CREME).rotation.z = Math.PI;

    // borda: rolo de borracha vermelha, friso creme e lâmpadas que correm em volta
    const tubo = (f, y, raio, cor) => {
      const pontos = contorno(f).getSpacedPoints(120).slice(0, -1).map(q => V(q.x, y, q.y));
      const m = malha(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pontos, true), 240, raio, 10, true), cor, { roughness: 0.5 }); grupo.add(m);
    };
    tubo(0.5, 0.42, 0.46, VERMELHO); tubo(0.62, 0.92, 0.2, CREME);
    pecas.luzes = [0, 1, 2].map(() => []);
    const acesa = { emissive: LUZ, emissiveIntensity: 1, roughness: 0.3 };
    contorno(0.62).getSpacedPoints(54).slice(0, -1).forEach((q, k) => {
      const m = malha(new THREE.SphereGeometry(0.2, 12, 8), LUZ, acesa); m.castShadow = false; m.position.set(q.x, 1.16, q.y); grupo.add(m); pecas.luzes[k % 3].push(m);
    });
    // varal de luzes só atrás e nos lados do fundo, para não ficar entre a câmera e os carrinhos
    const postes = [-1, -0.34, 0.34, 1].map(s => V(s * (LX + 0.9), 3.3, -LZ - 1.1));
    postes.forEach(q => {
      const m = malha(new THREE.CylinderGeometry(0.13, 0.2, 3.3, 10), CREME); m.position.set(q.x, 1.65, q.z);
      const b = malha(new THREE.SphereGeometry(0.34, 14, 10), VERMELHO); b.position.copy(q); grupo.add(m, b);
    });
    for (let k = 0; k < 3; k++) grupo.add(malha(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(postes[k], postes[k].clone().lerp(postes[k + 1], 0.5).setY(1.6), postes[k + 1]), 20, 0.045, 6), METAL));
    for (let k = 0; k < 3; k++) for (let e = 1; e < 7; e++) {
      const f = e / 7, m = malha(new THREE.SphereGeometry(0.17, 10, 8), e % 2 ? LUZ : CREME, { ...acesa, emissive: e % 2 ? LUZ : CREME, emissiveIntensity: 0.8 });
      m.position.lerpVectors(postes[k], postes[k + 1], f); m.position.y -= 2 * f * (1 - f) * 1.7 + 0.12; m.castShadow = false; grupo.add(m);
    }

    // carrinhos, olhando para +z
    const elipse = (r, sx, sy, sz, cor, x, y, z, extra) => { const m = malha(new THREE.SphereGeometry(r, 24, 16), cor, extra); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; };
    pecas.carros = c.bonecos.map((_, i) => {
      const g = new THREE.Group(), lata = new THREE.Group(), cor = corDe(c, i), pintura = { roughness: 0.25, metalness: 0.15 };
      const saia = malha(new THREE.TorusGeometry(1, 0.27, 12, 36), METAL, { roughness: 0.9 }); saia.rotation.x = Math.PI / 2; saia.scale.set(0.95, 1.2, 1.15); saia.position.y = 0.38;
      const friso = malha(new THREE.TorusGeometry(1.1, 0.12, 8, 36), CREME, { roughness: 0.6 }); friso.rotation.x = Math.PI / 2; friso.scale.set(0.95, 1.18, 1); friso.position.y = 0.6;
      const corpo = elipse(1, 0.95, 0.62, 1.2, cor, 0, 0.55, 0, pintura);
      const capo = elipse(0.66, 1.3, 0.5, 1.15, cor, 0, 0.88, 0.68, pintura);
      const faixa = elipse(0.67, 0.45, 0.53, 1.17, CREME, 0, 0.88, 0.69);
      const banco = malha(new THREE.TorusGeometry(0.78, 0.24, 10, 24, Math.PI), METAL, { roughness: 0.8 }); banco.rotation.x = Math.PI / 2; banco.rotation.z = Math.PI; banco.position.set(0, 1.12, -0.28);
      const cabine = malha(new THREE.TorusGeometry(0.72, 0.1, 8, 28), CREME); cabine.rotation.x = Math.PI / 2; cabine.position.set(0, 1.08, -0.32);
      const farois = [-1, 1].map(s => elipse(0.2, 1, 1, 0.7, 0xfff6c8, s * 0.56, 0.84, 1.16, { emissive: 0xffe58a, emissiveIntensity: 1.1 }));
      const lanternas = [-1, 1].map(s => elipse(0.15, 1.2, 0.8, 0.7, VERMELHO, s * 0.5, 0.82, -1.08, { emissive: VERMELHO, emissiveIntensity: 0.9 }));
      const haste = malha(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 8), CREME); haste.position.set(0, 1.9, -1.12);
      const pronta = malha(new THREE.SphereGeometry(0.24, 14, 10), LUZ, acesa); pronta.position.set(0, 3.05, -1.12);
      lata.add(saia, friso, corpo, capo, faixa, banco, cabine, ...farois, ...lanternas, haste, pronta);
      g.add(lata); g.userData = { lata, pronta, amassa: 0 }; grupo.add(g); return g;
    });
    pecas.formaEstrela = new THREE.ExtrudeGeometry(estrela(0.55), { depth: 0.14, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.06, bevelSegments: 2 });
    pecas.saltos = []; pecas.visto = c.p.dados.fx.length;       // a tela pode refazer tudo no meio da rodada: não repete o que já passou
  },

  desenha(c, dt, t) {
    const { p, pecas, malha } = c, d = p.dados;
    pecas.luzes.forEach((l, k) => l.forEach(m => { const acesa = Math.floor(t * 4) % 3 === k; m.material.color.setHex(acesa ? 0xfff0b8 : 0xb8701f); m.material.emissiveIntensity = acesa ? 0.9 : 0.1; }));
    for (; pecas.visto < d.fx.length; pecas.visto++) {
      const e = d.fx[pecas.visto];
      if (e.tipo === 'choque') { c.particulas(e.x, 0.9, e.z, 0xfff0d2, 12, 6); pecas.carros[e.i].userData.amassa = pecas.carros[e.k].userData.amassa = 1; }
      else if (e.tipo === 'borda') c.particulas(e.x, 0.8, e.z, 0xd63c34, 5, 3);
      else if (e.tipo === 'arranque') c.particulas(e.x, 0.4, e.z, 0xffcb45, 8, 4);
      else for (let k = 0; k < e.pontos; k++) pecas.saltos.push({ i: e.i, lado: k - (e.pontos - 1) / 2, t: -k * 0.08 });
    }
    pecas.carros.forEach((g, i) => {
      const j = p.jogadores[i], u = g.userData, b = c.bonecos[i], a = d.ang[i], arma = d.arma[i] > 0 ? 1 : 0;
      u.amassa = Math.max(0, u.amassa - dt * 3.5);
      const mola = Math.sin(u.amassa * 12) * u.amassa * 0.16, vel = Math.hypot(j.vx, j.vz);
      g.position.set(j.x, 0.04, j.z); g.rotation.y = a;
      // armando: encolhe para trás; na pancada: amassa e volta; andando: treme de leve
      u.lata.scale.set(1 + mola, 1 - mola + (arma ? 0.12 : 0), arma ? 0.82 : 1 - mola); u.lata.position.z = arma ? -0.3 : 0;
      u.lata.rotation.x = arma ? -0.12 : 0; u.lata.position.y = Math.abs(Math.sin(t * 22 + i)) * Math.min(0.05, vel * 0.006);
      u.pronta.material.emissiveIntensity = d.cd[i] <= 0 ? 1.1 + Math.sin(t * 9) * 0.5 : 0; u.pronta.scale.setScalar(d.cd[i] <= 0 ? 1.15 : 0.7);
      // o piloto senta no banco e olha para onde o carrinho aponta
      b.scale.setScalar(0.82);
      b.position.set(j.x - Math.sin(a) * 0.36, 1.45 + u.lata.position.y, j.z - Math.cos(a) * 0.36);
      if (b.userData.corpo && p.fase === 'jogando') { b.userData.corpo.rotation.y = a; b.userData.alvoY = a; }
    });
    // uma estrela por ponto, saltando do carrinho que acertou
    pecas.saltos.forEach(s => { s.t += dt * 1.1; });
    pecas.saltos = pecas.saltos.filter(s => s.t < 1);
    c.pool('estrelas', pecas.saltos.length, () => malha(pecas.formaEstrela, 0xffcb45, { emissive: 0xff9000, emissiveIntensity: 0.18, roughness: 0.35 })).forEach((m, k) => {
      const s = pecas.saltos[k]; if (!s) return;
      const q = Math.max(0, s.t), j = p.jogadores[s.i];
      m.position.set(j.x + s.lado * 1.05, 3.5 + Math.sin(Math.min(1, q * 1.6) * Math.PI / 2) * 1.5, j.z);
      m.rotation.set(-0.8, 0, Math.sin(q * 9) * 0.25); m.scale.setScalar(Math.min(1, q * 7) * Math.min(1, (1 - q) * 5) * 0.9 + 0.001);
    });
  },
};
