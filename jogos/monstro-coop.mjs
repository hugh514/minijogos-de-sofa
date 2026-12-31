// Monstro do sofá (Festa: cooperativo, 2 a 4). Um monstro de almofadas e cobertas ocupa o fundo da sala. Todos pegam almofadas no chão
// (é só passar por cima) e arremessam com A quando ele abre a boca. Antes de cada golpe a sombra aparece no chão e o braço levanta: quem
// fica na sombra solta a almofada e fica tonto, sem sair do jogo. Zerar a vida antes do tempo é a vitória; o tempo acabar é a derrota.
import { RAIO } from '../logica.mjs';

export const TEMPO = 45, LX = 9.4, Z_FUNDO = -1.4, Z_FRENTE = 5.4;      // por onde os jogadores andam
export const R_GOLPE = 2, T_TONTO = 1.5, T_VOO = 0.5;
const T_ROSNA = 0.7, T_BOCA = 3, T_GOLPE = 0.5, T_VOLTA = 0.8, T_DESCE = 0.2, R_PEGA = RAIO + 0.6;
const BOCA = { x: 0, y: 2.7, z: -3 };

export const vidaDoMonstro = (n, noite) => Math.round((10 * n - 3) * (1 + 0.06 * noite));
export const tempoAviso = noite => 1.7 - 0.1 * noite;
export const quantosGolpes = (n, noite) => (n > 2 || noite > 2 ? 2 : 1);

const limita = (v, a, b) => Math.max(a, Math.min(b, v));
const vibra = (p, i) => { p.celular[i] = { ...p.celular[i], vibra: (p.celular[i].vibra ?? 0) + 1 }; };
const noChao = p => ({ x: (p.rng() * 2 - 1) * (LX - 1), z: Z_FUNDO + 0.8 + p.rng() * (Z_FRENTE - Z_FUNDO - 1.6) });

// A almofada sai de onde está, em arco, e cai num ponto sorteado do chão.
function volta(p, a, y) { const c = noChao(p); Object.assign(a, { estado: 'volta', t: 0, x0: a.x, y0: y, z0: a.z, x1: c.x, z1: c.z }); }

function proximoEstado(p, d) {
  const noite = p.noites?.jogadas ?? 0;
  if (d.estado === 'rosna') { d.estado = 'boca'; d.te = T_BOCA; p.eventos.push('troca'); }
  else if (d.estado === 'boca') {       // escolhe quem mira e deixa a sombra parada no lugar
    const alvos = p.jogadores.map(j => ({ x: j.x, z: j.z, s: p.rng() })).sort((a, b) => a.s - b.s);
    d.golpes = alvos.slice(0, quantosGolpes(p.jogadores.length, noite)).sort((a, b) => a.x - b.x);
    d.estado = 'aviso'; d.te = d.tAviso = tempoAviso(noite);
  } else if (d.estado === 'aviso') { d.estado = 'golpe'; d.te = T_GOLPE; golpeia(p, d); }
  else { d.estado = 'rosna'; d.te = T_ROSNA; d.golpes = []; }
}

function golpeia(p, d) {
  p.eventos.push('explosao');
  for (const g of d.golpes) d.fx.push({ tipo: 'golpe', x: g.x, z: g.z });
  p.jogadores.forEach((j, i) => {
    if (!d.golpes.some(g => Math.hypot(g.x - j.x, g.z - j.z) < R_GOLPE)) return;
    j.tonto = T_TONTO; j.entGuardada = j.ent; j.ent = { x: 0, y: 0, d: false, b: false }; j.vx = j.vz = 0;      // o motor já prende e desenha as estrelas de quem está tonto
    if (d.com[i] >= 0) { volta(p, Object.assign(d.almofadas[d.com[i]], { x: j.x, z: j.z }), 2); d.com[i] = -1; }
    vibra(p, i);
  });
}

function moveAlmofadas(p, d, dt) {
  for (const a of d.almofadas) {
    if (a.estado === 'voo') {
      a.t += dt;
      if (a.t < T_VOO) continue;
      Object.assign(a, { x: BOCA.x, z: BOCA.z });
      const acertou = a.certa || d.estado === 'boca';
      if (acertou && d.vida > 0) { d.vida--; d.acertos[a.dono]++; p.eventos.push('moeda'); }
      d.fx.push({ tipo: acertou ? 'comeu' : 'bateu' }); p.eventos.push('batida');
      volta(p, a, BOCA.y);
    } else if (a.estado === 'volta') {
      a.t += dt;
      if (a.t >= T_VOLTA) Object.assign(a, { estado: 'chao', x: a.x1, z: a.z1 });
    }
  }
}

function textos(p, d, fim) {
  p.jogadores.forEach((j, i) => {
    const texto = fim ?? (j.tonto > 0 ? 'Tonto! Já passa...' : d.com[i] < 0 ? 'Pegue uma almofada no chão' : d.estado === 'boca' ? 'Boca aberta: arremesse!' : 'Espere ele abrir a boca');
    if (p.celular[i].texto !== texto) p.celular[i] = { ...p.celular[i], texto };
  });
}

export default {
  id: 'monstro-coop', genero: 'mira', nome: 'Monstro do sofá', dica: 'Pegue almofadas e arremesse com A quando o monstro abrir a boca. Fuja da sombra!',
  festa: { min: 2, max: 4, modos: ['coop'] },
  controle: { modo: 'padrao', a: 'Arremessa', b: '' }, semPulo: true, semDash: true, semNome: true,
  rotulo: 'de vida do monstro', duracao: TEMPO, tema: 2,
  camera: () => ({ x: 0, y: 14.4, z: 17.4, ox: 0, oy: 2.5, oz: -0.9 }),

  inicia(p) {
    const n = p.jogadores.length, vida = vidaDoMonstro(n, p.noites?.jogadas ?? 0);
    p.arena = { tipo: 'ret', lx: 11, lz: 7, parede: false };       // sem o muro do motor: quem segura é o sofá e a beirada do piso, em atualiza
    p.jogadores.forEach((j, i) => { j.x = (i - (n - 1) / 2) * 4; j.z = 3; });
    p.dados = {
      vida, vidaMax: vida, placar: [vida], estado: 'rosna', te: 2, tAviso: 1, golpes: [], fx: [], fim: '',
      com: Array(n).fill(-1), acertos: Array(n).fill(0), aviso: '', avisoCor: '#ffe9c2',
      almofadas: Array.from({ length: n + 2 }, () => ({ estado: 'chao', ...noChao(p) })),
    };
    textos(p, p.dados);
  },

  atualiza(p, dt) {
    const d = p.dados;
    d.te -= dt;
    if (d.te <= 0) proximoEstado(p, d);

    p.jogadores.forEach((j, i) => {
      j.turbo = 0.62;
      const x = limita(j.x, -LX, LX), z = limita(j.z, Z_FUNDO, Z_FRENTE);
      if (x !== j.x) { j.x = x; j.vx = 0; }
      if (z !== j.z) { j.z = z; j.vz = 0; }
      if (j.tonto > 0) return;
      if (d.com[i] >= 0 && j.apertouA) {
        Object.assign(d.almofadas[d.com[i]], { estado: 'voo', t: 0, dono: i, x0: j.x, z0: j.z, certa: d.estado === 'boca' });
        d.com[i] = -1; p.eventos.push('dash');
      } else if (d.com[i] < 0) {
        const k = d.almofadas.findIndex(a => a.estado === 'chao' && Math.hypot(a.x - j.x, a.z - j.z) < R_PEGA);
        if (k >= 0) { d.com[i] = k; d.almofadas[k].estado = 'mao'; p.eventos.push('troca'); }
      }
    });
    moveAlmofadas(p, d, dt);

    d.placar = [d.vida];
    d.inventario = d.acertos.map(a => ['Acertos ' + a]);
    d.aviso = d.estado === 'boca' && p.t < 6 && d.te > T_BOCA - 1.4 ? 'Boca aberta: arremesse!' : '';
    if (d.vida <= 0 || p.t >= TEMPO) p.jogadores.forEach(j => { j.vx = j.vz = 0; });       // depois do fim só o motor move: ninguém escorrega para dentro do sofá
    if (d.vida <= 0) { d.fim = 'dormiu'; d.aviso = 'O monstro dormiu!'; d.avisoCor = '#8ff0b0'; textos(p, d, 'O monstro dormiu! Vitória da equipe'); return 2; }
    if (p.t >= TEMPO) { d.fim = 'ganhou'; d.aviso = 'O sofá é do monstro!'; d.avisoCor = '#ff8a6a'; textos(p, d, 'O tempo acabou e o monstro ficou com o sofá'); return -1; }
    textos(p, d);
  },

  monta(c) {
    const { THREE, malha, grupo, pecas, p } = c;
    const ROXO = 0x7b4fa6, ROXO_ESC = 0x53307a, CORAL = 0xe8583c, CREME = 0xfff0d2, MOSTARDA = 0xc98a2c, PETROLEO = 0x2f7f80, MADEIRA = 0x9a6038;
    const pano = { roughness: 0.95 };
    const poe = (pai, geo, cor, x, y, z, extra = pano) => { const m = malha(geo, cor, extra); m.position.set(x, y, z); pai.add(m); return m; };
    const bola = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
    // almofadão: cubo bem arredondado (norma 4); fina = bordas beliscadas, como almofada de verdade ('z': só nas pontas, para a faixa)
    const fofo = (w, h, f, fina = false) => {
      const g = bola(1, 32, 22), q = g.attributes.position;
      for (let k = 0; k < q.count; k++) {
        const x = q.getX(k), y = q.getY(k), z = q.getZ(k), m = (x ** 4 + y ** 4 + z ** 4) ** 0.25, belisca = fina ? 1 - 0.75 * Math.max(fina === 'z' ? 0 : Math.abs(x / m), Math.abs(z / m)) ** 5 : 1;
        q.setXYZ(k, x / m * w / 2, y / m * h / 2 * belisca, z / m * f / 2);
      }
      g.computeVertexNormals(); return g;
    };
    pecas.visto = p.dados.fx.length; pecas.abre = 0; pecas.treme = 0; pecas.dorme = 0; pecas.vida = p.dados.vida;

    // sala: tábuas, tapete redondo de listras, parede com rodapé, quadro, janela com lua e abajur
    for (let k = 0; k < 7; k++) { const t = poe(grupo, new THREE.BoxGeometry(22, 0.06, 1.94), k % 2 ? MADEIRA : 0xa86b40, 0, 0.03, -6 + k * 2); t.castShadow = false; }
    [[1.06, CREME], [1, PETROLEO], [0.72, 0x3a9490], [0.4, PETROLEO]].forEach(([r, cor], k) => {
      const t = poe(grupo, new THREE.CylinderGeometry(r, r, 0.03, 56), cor, 0, 0.075 + k * 0.012, 2); t.scale.set(9, 1, 4.1); t.castShadow = false;
    });
    poe(grupo, new THREE.BoxGeometry(22, 9, 0.3), 0x3d4f7a, 0, 4.5, -7.1);
    for (let k = -5; k <= 5; k++) poe(grupo, new THREE.BoxGeometry(0.5, 7.4, 0.06), 0x485c8c, k * 2, 5.2, -6.93).castShadow = false;
    poe(grupo, new THREE.BoxGeometry(22, 1.5, 0.14), CREME, 0, 0.75, -6.9);
    const janela = new THREE.Group(); janela.position.set(-7.9, 5, -6.85); grupo.add(janela);
    poe(janela, new THREE.BoxGeometry(3.2, 3.2, 0.2), CREME, 0, 0, 0);
    poe(janela, new THREE.BoxGeometry(2.8, 2.8, 0.1), 0x141c45, 0, 0, 0.1, { roughness: 0.3 });
    poe(janela, bola(0.55), 0xfff3c4, 0.5, 0.5, 0.1, { emissive: 0xfff3c4, emissiveIntensity: 0.8 }).scale.z = 0.2;
    poe(janela, new THREE.BoxGeometry(0.12, 2.8, 0.1), CREME, 0, 0, 0.18); poe(janela, new THREE.BoxGeometry(2.8, 0.12, 0.1), CREME, 0, 0, 0.18);
    const abajur = new THREE.Group(); abajur.position.set(8.9, 0, -5.2); grupo.add(abajur);
    poe(abajur, new THREE.CylinderGeometry(0.7, 0.8, 0.2, 24), 0x5a3520, 0, 0.15, 0); poe(abajur, new THREE.CylinderGeometry(0.09, 0.09, 4.2, 10), 0x5a3520, 0, 2.2, 0);
    poe(abajur, new THREE.CylinderGeometry(0.7, 1.2, 1.4, 28), 0xffd58a, 0, 4.6, 0, { emissive: 0xffb84a, emissiveIntensity: 0.7 });

    // sofá
    poe(grupo, fofo(13.4, 1.7, 3.4), MOSTARDA, 0, 0.85, -4.9); poe(grupo, fofo(13, 4.2, 1.5), MOSTARDA, 0, 2.5, -6.1);
    for (const s of [-1, 1]) { poe(grupo, fofo(1.7, 2.8, 3.8), 0xb0761f, s * 6.8, 1.4, -4.8); poe(grupo, bola(0.35), 0x5a3520, s * 6.8, 1.9, -2.85).scale.z = 0.4; }

    // monstro: mandíbula (almofadão de baixo) e cabeça que abre para trás, como boneco de feira
    const mon = pecas.mon = new THREE.Group(); mon.position.set(0, 0.9, -4.3); grupo.add(mon);
    poe(mon, fofo(5.8, 2.3, 3.2), ROXO, 0, 0.7, 0);
    poe(mon, fofo(4.5, 0.5, 2.4), 0x4a1026, 0, 1.75, 0.3);                         // fundo da boca
    const lingua = pecas.lingua = poe(mon, fofo(2.2, 0.4, 2), CORAL, 0, 2, 0.75);
    poe(lingua, new THREE.BoxGeometry(0.08, 0.05, 1.5), 0xb83c28, 0, 0.19, 0);
    for (const x of [-1.7, 1.7]) poe(mon, fofo(0.62, 0.8, 0.45), CREME, x, 2, 1.4);     // dentes de baixo
    // barriga de retalhos, com costura
    [[-1.7, 0.75, CORAL, 0.12], [0.1, 0.5, MOSTARDA, -0.08], [1.8, 0.85, PETROLEO, 0.1]].forEach(([x, y, cor, giro]) => {
      const r = poe(mon, fofo(1.25, 1.2, 0.3), cor, x, y, 1.52); r.rotation.z = giro;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.39, q = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); poe(r, bola(0.055, 6, 5), CREME, Math.cos(a) / q * 0.47, Math.sin(a) / q * 0.45, 0.13).castShadow = false; }
    });
    for (let k = 0; k < 13; k++) poe(mon, new THREE.CapsuleGeometry(0.13, 0.35, 4, 8), k % 2 ? CREME : CORAL, -2.7 + k * 0.45, -0.45, 1.35 - Math.abs(k - 6) * 0.05);       // franja da coberta
    const cab = pecas.cab = new THREE.Group(); cab.position.set(0, 1.7, -1.3); mon.add(cab);       // dobradiça atrás
    poe(cab, fofo(5.5, 2.4, 3.3), ROXO, 0, 1.15, 1.35);
    poe(cab, fofo(4.6, 0.4, 2.6), 0x4a1026, 0, 0.08, 1.55);
    for (const x of [-1.9, -0.65, 0.65, 1.9]) { const d = poe(cab, new THREE.ConeGeometry(0.36, 0.75, 14), CREME, x, -0.12, 2.65); d.rotation.x = Math.PI; }
    const manta = poe(cab, fofo(4.2, 0.8, 3.2), CORAL, 0, 2.25, 1.05); manta.rotation.x = -0.1;       // manta xadrez na cabeça
    for (const x of [-1.2, 0, 1.2]) poe(manta, fofo(0.3, 0.84, 3.24), CREME, x, 0.01, 0);
    for (const s of [-1, 1]) {
      const ch = poe(cab, new THREE.ConeGeometry(0.5, 1.5, 18), MOSTARDA, s * 2.2, 2.75, 0.9); ch.rotation.z = -s * 0.5;
      poe(ch, new THREE.TorusGeometry(0.36, 0.09, 8, 18), CREME, 0, -0.25, 0).rotation.x = Math.PI / 2;
    }
    // olhos de botão, um maior que o outro, com pálpebra que fecha
    pecas.olhos = [[-1.15, 0.85], [1.2, 0.66]].map(([x, r]) => {
      const o = new THREE.Group(); o.position.set(x, 1.95, 2.55); cab.add(o);
      poe(o, bola(r), 0xffffff, 0, 0, 0, { roughness: 0.25 });
      const gira = new THREE.Group(); o.add(gira);
      poe(gira, bola(r * 0.45), 0x1b1226, 0, 0, r * 0.6, { roughness: 0.2 }); poe(gira, bola(r * 0.13, 10, 8), 0xffffff, r * 0.17, r * 0.2, r * 0.93, { emissive: 0xffffff });
      const palp = poe(o, new THREE.SphereGeometry(r * 1.1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), ROXO_ESC, 0, 0, 0, { ...pano, side: THREE.DoubleSide });
      const sob = poe(o, new THREE.CapsuleGeometry(0.14, r * 1.3, 4, 10), ROXO_ESC, 0, r * 1.12, r * 0.45); sob.rotation.z = Math.PI / 2;
      return { gira, palp, sob, s: Math.sign(x) };
    });
    // braços: rolos de coberta e uma almofada gorda na mão
    pecas.bracos = [-1, 1].map(s => {
      const elos = Array.from({ length: 12 }, (_, k) => poe(grupo, bola(0.6 - k * 0.012, 16, 12), k % 3 === 2 ? CORAL : ROXO, 0, 0, 0));
      const mao = new THREE.Group(); grupo.add(mao);
      poe(mao, fofo(2.3, 1.2, 2.1), ROXO, 0, 0, 0);
      for (const x of [-0.75, 0, 0.75]) poe(mao, bola(0.42, 16, 12), CORAL, x, -0.1, 1);
      return { s, elos, mao, em: new THREE.Vector3(s * 4.6, 1.6, -2.7) };
    });

    // sombra de cada golpe: aro fixo do tamanho certo e mancha que cresce até ele
    pecas.sombras = [0, 1].map(() => {
      const g = new THREE.Group(); g.visible = false; grupo.add(g);
      const chato = (geo, cor, op, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: op, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; g.add(m); return m; };
      chato(new THREE.CircleGeometry(R_GOLPE, 40), 0x14101f, 0.35, 0.14); const mancha = chato(new THREE.CircleGeometry(R_GOLPE, 40), 0x14101f, 0.6, 0.15); const aro = chato(new THREE.RingGeometry(R_GOLPE - 0.22, R_GOLPE + 0.04, 44), 0xff5a36, 1, 0.16);
      return { g, mancha, aro };
    });
    // almofadas de arremessar: creme com faixa coral, botão e borlas
    pecas.almofadas = p.dados.almofadas.map(() => {
      const g = new THREE.Group(); grupo.add(g);
      poe(g, fofo(1.5, 0.75, 1.5, true), CREME, 0, 0, 0); poe(g, fofo(0.42, 0.84, 1.5, 'z'), CORAL, 0, 0, 0);
      poe(g, bola(0.13, 10, 8), MOSTARDA, 0, 0.42, 0);
      for (const x of [-1, 1]) for (const z of [-1, 1]) poe(g, bola(0.13, 10, 8), CORAL, x * 0.66, 0, z * 0.66);
      return g;
    });
    // barra de vida, de frente para a câmera, em cima do monstro
    const barra = pecas.barra = new THREE.Group(); barra.position.set(0, 7.5, -5.6); barra.rotation.x = -0.6; grupo.add(barra);
    poe(barra, fofo(9.6, 0.95, 0.4), 0x2a1a3a, 0, 0, 0);
    pecas.perda = poe(barra, new THREE.BoxGeometry(9, 0.56, 0.2), CREME, 0, 0, 0.2, { emissive: CREME, emissiveIntensity: 0.5 });
    pecas.cheia = poe(barra, new THREE.BoxGeometry(9, 0.56, 0.24), CORAL, 0, 0, 0.21, { emissive: CORAL, emissiveIntensity: 0.55 });
    for (let k = 1; k < 10; k++) poe(barra, new THREE.BoxGeometry(0.07, 0.56, 0.05), 0x2a1a3a, -4.5 + 0.9 * k, 0, 0.35).castShadow = false;
  },

  desenha(c, dt, t) {
    const { p, pecas, THREE } = c, d = p.dados;
    if (!pecas.mon) return;
    const suave = k => 1 - Math.exp(-k * dt), dormiu = d.fim === 'dormiu', riu = d.fim === 'ganhou';
    for (; pecas.visto < d.fx.length; pecas.visto++) {
      const e = d.fx[pecas.visto];
      if (e.tipo === 'golpe') c.particulas(e.x, 0.3, e.z, 0xfff0d2, 22, 7);
      else { pecas.treme = e.tipo === 'comeu' ? 0.45 : 0.15; c.particulas(BOCA.x, BOCA.y, BOCA.z + 0.6, e.tipo === 'comeu' ? 0xfff0d2 : 0x7b4fa6, e.tipo === 'comeu' ? 26 : 8, 6); }
    }
    // corpo: respira, encolhe ao engolir, desmancha ao dormir e pula de rir ao ganhar
    pecas.treme = Math.max(0, pecas.treme - dt); pecas.dorme += ((dormiu ? 1 : 0) - pecas.dorme) * suave(4);
    const respira = Math.sin(t * 2.2) * 0.02, soco = Math.sin(pecas.treme * 28) * pecas.treme * 0.35;
    pecas.mon.scale.set(1 - respira + soco + pecas.dorme * 0.16, 1 + respira - soco - pecas.dorme * 0.38, 1 + pecas.dorme * 0.1);
    pecas.mon.position.y = 0.9 + (riu ? Math.abs(Math.sin(t * 9)) * 0.5 : 0);
    pecas.mon.rotation.z = Math.sin(t * 1.3) * 0.025 + (d.estado === 'aviso' && d.golpes.length === 1 ? (d.golpes[0].x < 0 ? 0.07 : -0.07) : 0);
    const abre = dormiu ? 0.08 : riu ? 0.45 + 0.25 * Math.sin(t * 18) : d.estado === 'boca' ? 0.85 + Math.sin(t * 5) * 0.05 : d.estado === 'golpe' ? 0.12 : 0.02;
    pecas.abre += (abre - pecas.abre) * suave(12);
    pecas.cab.rotation.x = -pecas.abre * 0.85 + pecas.dorme * 0.22;
    pecas.lingua.position.z = 0.75 + pecas.abre * 0.5; pecas.lingua.rotation.x = 0.1 + Math.sin(t * 6) * 0.06 * pecas.abre;
    // olhos seguem o alvo do golpe ou quem está mais perto
    const alvo = d.golpes[0] ?? p.jogadores.reduce((a, j) => (j.z < a.z ? j : a)), bravo = d.estado === 'aviso' || d.estado === 'golpe';
    for (const o of pecas.olhos) {
      o.gira.rotation.y = limita(alvo.x * 0.09, -0.6, 0.6); o.gira.rotation.x = 0.25 + pecas.cab.rotation.x * -0.8;
      const fecha = dormiu ? 1.5 : pecas.treme > 0.1 ? 0.9 : bravo ? 0.12 : t % 3.7 < 0.14 ? 1.5 : -0.1;
      o.palp.rotation.x += (fecha - o.palp.rotation.x) * suave(16);
      o.sob.rotation.z = Math.PI / 2 + (bravo ? o.s * 0.45 : -o.s * 0.15);
    }
    // braços: sobe devagar no aviso, desce de uma vez no fim dele e esmaga
    const S = new THREE.Vector3(), M = new THREE.Vector3(), V = new THREE.Vector3();
    pecas.bracos.forEach((b, k) => {
      const g = d.fim ? null : d.golpes.length === 2 ? d.golpes[k] : d.golpes[0] && (d.golpes[0].x < 0 ? 0 : 1) === k ? d.golpes[0] : null;
      const desce = g && (d.estado === 'golpe' || d.te < T_DESCE);
      if (desce) V.set(g.x, 0.75, g.z);
      else if (g) V.set(b.s * 5.2 + Math.sin(t * 30) * 0.06, 6.1, -3);
      else if (riu) V.set(b.s * 5, 4 + Math.sin(t * 12 + k) * 1.2, -2.6);
      else V.set(b.s * (4.7 + pecas.dorme), 1.5 - pecas.dorme * 0.7 + Math.sin(t * 2.2 + k) * 0.12, -2.5);
      b.em.lerp(V, suave(desce ? 24 : 7)); b.mao.position.copy(b.em);
      const esmaga = d.estado === 'golpe' && g ? Math.max(0, Math.sin(limita((T_GOLPE - d.te) / 0.25, 0, 1) * Math.PI)) * 0.35 : 0;
      b.mao.scale.set(1.15 + esmaga, 1.15 - esmaga, 1.15 + esmaga);
      S.set(b.s * 2.7, 2.2 - pecas.dorme * 0.7, -4); M.copy(S).lerp(b.em, 0.5); M.y += 1.1; M.x += b.s * 0.9;
      b.elos.forEach((e, q) => { const u = q / 11, w = 1 - u; e.position.set(0, 0, 0).addScaledVector(S, w * w).addScaledVector(M, 2 * u * w).addScaledVector(b.em, u * u); });
    });
    pecas.sombras.forEach((s, k) => {
      const g = d.golpes[k]; s.g.visible = !!g && !d.fim;
      if (!g) return;
      s.g.position.set(g.x, 0, g.z); s.mancha.scale.setScalar(d.estado === 'aviso' ? Math.max(0.05, 1 - d.te / d.tAviso) : 1);
      s.aro.material.color.set(Math.sin(t * 22) > 0 ? 0xff5a36 : 0xfff0d2);
    });
    // almofadas: no chão, na cabeça de quem carrega, no ar girando
    d.almofadas.forEach((a, k) => {
      const g = pecas.almofadas[k], dono = d.com.indexOf(k);
      g.visible = true; g.scale.setScalar(1);
      if (dono >= 0) { const j = p.jogadores[dono]; g.position.set(j.x, RAIO * 2 + 0.55 + Math.sin(t * 8 + k) * 0.05, j.z); g.rotation.set(0, 0.3, Math.sin(t * 7 + k) * 0.08); }
      else if (a.estado === 'voo') { const u = a.t / T_VOO; g.position.set(a.x0 + (BOCA.x - a.x0) * u, 2.1 + (BOCA.y - 2.1) * u + Math.sin(u * Math.PI) * 1.6, a.z0 + (BOCA.z - a.z0) * u); g.rotation.set(u * 9, u * 4, 0); }
      else if (a.estado === 'volta') { const u = a.t / T_VOLTA; g.position.set(a.x0 + (a.x1 - a.x0) * u, a.y0 * (1 - u) + 0.45 * u + Math.sin(u * Math.PI) * 2.4, a.z0 + (a.z1 - a.z0) * u); g.rotation.set(u * 6.28, u * 5 + k, 0); }
      else { g.position.set(a.x, 0.45, a.z); g.rotation.set(0, k * 1.3, 0); g.scale.setScalar(1 + Math.max(0, Math.sin(t * 4 + k)) * 0.07); }
    });
    // quem apanhou vira panqueca por um instante
    p.jogadores.forEach((j, i) => {
      const chato = d.estado === 'golpe' && j.tonto > 0, b = c.bonecos[i];
      b.scale.y += ((chato ? 0.28 : 1) - b.scale.y) * suave(chato ? 40 : 9); b.scale.x = b.scale.z = 1 + (1 - b.scale.y) * 0.5;
      b.position.y = RAIO * b.scale.y + j.y;
    });
    // barra: a parte coral cai na hora e a creme vem atrás
    pecas.vida += (d.vida - pecas.vida) * suave(4);
    const enche = (m, v) => { const f = Math.max(0.001, v / d.vidaMax); m.scale.x = f; m.position.x = -4.5 * (1 - f); };
    enche(pecas.cheia, d.vida); enche(pecas.perda, pecas.vida);
    pecas.barra.scale.setScalar(1 + pecas.treme * 0.2);
  },
};
