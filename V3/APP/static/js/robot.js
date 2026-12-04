/* =====================================================================
   DL-poker — robot style A (industriel), assemblage + poses
   Repère local du robot : y = 0 sur le tapis, +z vers l'avant (centre de
   la table), x latéral. Le robot est ensuite placé dans le monde par une
   position et un lacet (yaw).
   ===================================================================== */
import {
  CAM, Xf, IDENT, boxFaces, makeFace, makeLimb, makeJoint, makeHand, makeCard,
  makePile, bloom, rivet, rr, shade, edge, gPlate, gCyl, gSphere, g, el, norm,
} from './rig.js';

export const PAL = {
  sad: { base: '#8a7766', dark: '#2c2a28', glow: '#d99a4a', rust: '#b4592b' },
  cool: { base: '#b4bcc6', dark: '#23272d', glow: '#9fe3ff', rust: null },
};

const K = 0.88;            // échelle du robot dans le monde

/** Jetons : tout le monde autour de la table a exactement le même jeu. */
export const CHIP_COLORS = ['#b3263a', '#2f5d9e', '#2f7d4f', '#d9b46c'];
export const CHIPS_PER_PILE = 5;
/** Décalage local qui vaut un jeton d'épaisseur à l'écran (pour empiler deux piles). */
export const CHIP_DY = 7.79;

/* ----------------------------------------------------- contenus de faces */
function headFront(P, sad) {
  const { base, dark, glow: acc } = P;
  let o = `<path d="M-52,50 L52,50" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>`;
  o += `<path d="M-60,72 L60,72" stroke="${edge(base)}" stroke-width="1.4" opacity=".6"/>`;
  [[-50, 55], [50, 55], [-50, 142], [50, 142]].forEach(([x, y]) => o += rivet(x, y, base));
  o += `<rect x="-48" y="78" width="96" height="36" rx="10" fill="#0c0e11" stroke="${edge(base)}" stroke-width="1.4"/>`;
  o += `<rect x="-30" y="124" width="60" height="18" rx="5" fill="#13151a" stroke="${edge(base)}" stroke-width="1.2"/>`;
  for (let i = 0; i < 7; i++) o += `<line x1="${-24 + i * 8}" y1="127" x2="${-24 + i * 8}" y2="139" stroke="${shade(base, -.05)}" stroke-width="2"/>`;
  if (sad) {
    [-1, 1].forEach(sx => {
      const x = sx * 26;
      o += bloom(x, 98, 17, acc, .45);
      o += `<circle cx="${x}" cy="98" r="11" fill="${acc}" opacity=".55"/><circle cx="${x}" cy="99" r="5" fill="#2a1a0a"/>`;
    });
    o += `<polygon points="-42,79 -12,79 -12,90 -42,100" fill="${gPlate(base)}" stroke="${edge(base)}" stroke-width="1.2"/>`;
    o += `<polygon points="12,79 42,79 42,100 12,90" fill="${gPlate(base)}" stroke="${edge(base)}" stroke-width="1.2"/>`;
    o += `<path d="M-34,94 L-26,100 L-30,108 M-26,100 L-16,104" stroke="#e8e0d0" stroke-width="1.2" fill="none" opacity=".8"/>`;
    o += `<path d="M-28,141 Q0,123 28,141" stroke="#0a0a0c" stroke-width="3" fill="none"/>`;
    o += `<path d="M26,112 C28,122 24,132 28,146" stroke="#0e0d0b" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".7"/>`;
    o += `<ellipse cx="34" cy="56" rx="22" ry="12" fill="${P.rust}" opacity=".6" filter="url(#b6)"/>`;
    o += `<ellipse cx="-44" cy="136" rx="14" ry="16" fill="${P.rust}" opacity=".55" filter="url(#b6)"/>`;
    o += `<ellipse cx="-30" cy="62" rx="14" ry="8" fill="#000" opacity=".25" filter="url(#b4)"/>`;
    o += `<path d="M-42,58 Q-30,52 -18,58" stroke="#fff" stroke-opacity=".25" stroke-width="1.4" fill="none"/>`;
    o += `<path d="M46,70 L52,92 M40,74 L44,90" stroke="${edge(base)}" stroke-width="1" opacity=".7"/>`;
  } else {
    [-1, 1].forEach(sx => {
      const x = sx * 26;
      o += bloom(x, 98, 26, acc, .8);
      o += `<rect x="${x - 17}" y="94" width="34" height="8" rx="4" fill="${acc}"/><rect x="${x - 12}" y="96" width="24" height="3" rx="1.5" fill="#fff"/>`;
    });
    o += `<polygon points="-52,72 -6,83 -6,89 -52,79" fill="${gPlate(dark)}" stroke="#000" stroke-width="1"/>`;
    o += `<polygon points="52,72 6,83 6,89 52,79" fill="${gPlate(dark)}" stroke="#000" stroke-width="1"/>`;
    o += `<polygon points="-58,50 -14,50 -40,150 -58,150" fill="#fff" opacity=".13"/>`;
  }
  return o;
}

function headSide(P, sad, w, h) {
  const { base, dark } = P;
  let o = `<rect x="${w / 2 - 8}" y="${h / 2 - 22}" width="16" height="44" rx="6" fill="${gCyl(dark)}" stroke="${edge(dark)}" stroke-width="1.4"/>`;
  o += `<circle cx="${w / 2}" cy="${h / 2}" r="5" fill="${shade(dark, .1)}" stroke="${edge(dark)}"/>`;
  [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]].forEach(([x, y]) => o += rivet(x, y, base, 2.8));
  if (sad) {
    o += `<ellipse cx="${w * .65}" cy="${h * .3}" rx="26" ry="16" fill="${P.rust}" opacity=".6" filter="url(#b6)"/>`;
    o += `<path d="M20,20 L40,34 M26,18 L44,28" stroke="${edge(base)}" stroke-width="1.2" opacity=".7"/>`;
  }
  return o;
}

function torsoFront(P, sad) {
  const { base, dark, glow: acc } = P;
  let o = `<rect x="-120" y="0" width="240" height="24" fill="${shade(base, -.1)}" opacity=".55"/>`;
  o += rr(-62, 34, 124, 104, 8, shade(base, -.06));
  for (let i = 0; i < 6; i++) o += `<rect x="-48" y="${76 + i * 10}" width="96" height="5" rx="2" fill="${shade(dark, .02)}"/>`;
  [[-54, 42], [54, 42], [-54, 130], [54, 130]].forEach(([x, y]) => o += rivet(x, y, base));
  o += `<circle cx="0" cy="56" r="12" fill="#0c0e11" stroke="${edge(base)}"/>`;
  o += bloom(0, 56, sad ? 14 : 20, acc, sad ? .35 : .9);
  o += `<circle cx="0" cy="56" r="7" fill="${acc}" opacity="${sad ? .55 : 1}"/>`;
  if (sad) {
    o += `<ellipse cx="34" cy="112" rx="28" ry="18" fill="${P.rust}" opacity=".6" filter="url(#b6)"/>`;
    o += `<path d="M-40,140 C-44,166 -30,186 -36,216" stroke="#16171a" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    o += `<path d="M-36,216 l5,-8 l-2,10 l6,-6" stroke="#ffd36b" stroke-width="1.6" fill="none"/>`;
  }
  return o;
}

function torsoSide(P, sad, w) {
  const { base, dark } = P;
  let o = rr(w * .18, 40, w * .64, 86, 8, shade(base, -.08));
  for (let i = 0; i < 5; i++) o += `<rect x="${w * .26}" y="${56 + i * 14}" width="${w * .48}" height="5" rx="2" fill="${dark}" opacity=".8"/>`;
  if (sad) o += `<ellipse cx="${w * .5}" cy="150" rx="26" ry="20" fill="${P.rust}" opacity=".5" filter="url(#b6)"/>`;
  return o;
}

/* ----------------------------------------------------- composition de repères */
class Comp {
  constructor(a, b) { this.a = a; this.b = b; }
  v(v) { return this.a.v(this.b.v(v)); }
  pt(p) { return this.a.pt(this.b.pt(p)); }
}

/* ----------------------------------------------------- le robot */
export class Robot {
  /** @param layers {back, chips, front} groupes SVG */
  constructor(mood, pos, yawDeg, layers) {
    this.mood = mood;
    this.sad = mood === 'sad';
    this.P = PAL[mood];
    this.pos = pos;
    this.psi = yawDeg * Math.PI / 180;
    this.near = yawDeg > 0 ? -1 : 1;          // côté local le plus proche de la caméra
    this.far = -this.near;
    /* main du personnage : sa droite est le côté local -1, sa gauche le côté +1.
       Le triste coche de la main gauche, le confiant de la main droite. */
    this.tapSide = this.sad ? 1 : -1;
    this.tapPoint = [this.tapSide * 46, 2, 202];
    /* point fixe où ce robot pose sa mise, dans son propre repère */
    this.betLocal = [0, 0, 268];
    this.layers = layers;

    const sag = this.sad ? 16 : 0;
    this.zt = -58;
    this.Ys = 182 - sag;
    this.T = this.Ys + 12;
    this.BOT = -70;
    this.hw = 120; this.hh = 108; this.hd = 104;
    this.hb = this.T + 34;
    this.build();
  }

  /* repère local -> monde */
  W(p) {
    const c = Math.cos(this.psi), s = Math.sin(this.psi);
    const x = p[0] * K, y = p[1] * K, z = p[2] * K;
    return [this.pos[0] + x * c + z * s, this.pos[1] + y, this.pos[2] - x * s + z * c];
  }
  V(v) {
    const c = Math.cos(this.psi), s = Math.sin(this.psi);
    return [(v[0] * c + v[2] * s) * K, v[1] * K, (-v[0] * s + v[2] * c) * K];
  }
  N(v) { return norm(this.V(v)); }
  worldFace(f) {
    return { O: this.W(f.O), U: this.V(f.U), V: this.V(f.V), w: f.w, h: f.h, n: this.N(f.n), mid: this.W(f.mid) };
  }
  /** repère pour les cartes tenues/posées par ce robot */
  frame() { const R = this; return { pt: p => R.W(p), v: v => R.V(v) }; }
  /** monde -> local */
  L(w) {
    const c = Math.cos(this.psi), s = Math.sin(this.psi);
    const d = [(w[0] - this.pos[0]) / K, (w[1] - this.pos[1]) / K, (w[2] - this.pos[2]) / K];
    return [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c];
  }
  /** place les deux cibles de poussée sur la droite qui mène au pot */
  setPushTarget(worldPot, dist = 92) {
    const P = this.L(worldPot);
    const mk = gp => {
      const dx = P[0] - gp[0], dz = P[2] - gp[2], n = Math.hypot(dx, dz) || 1;
      return [gp[0] + dx / n * dist, 0, gp[2] + dz / n * dist];
    };
    this.pushPos = mk(this.gatherPos);
    this.pushPos2 = mk(this.gatherPos2);
  }

  build() {
    const { P, sad } = this;
    const tw = 204, td = 92, th = this.T - this.BOT;

    /* --- torse (derrière la table) */
    this.torso = {};
    ['back', 'left', 'right', 'top', 'front'].forEach(nm => {
      const base = nm === 'front' ? P.base : nm === 'top' ? shade(P.base, -.02) : shade(P.base, -.04);
      const content = nm === 'front' ? torsoFront(P, sad) : (nm === 'left' || nm === 'right') ? torsoSide(P, sad, td) : '';
      this.torso[nm] = makeFace(this.layers.back, nm === 'front' ? tw : nm === 'top' ? tw : td, nm === 'top' ? td : th, nm === 'front' ? 14 : 12, base, content, nm === 'front' ? tw / 2 : 0, 0);
    });

    /* --- couche avant : bras lointain, tête, bras proche, cartes, mains */
    const F = this.layers.front;
    this.shadow = [];
    this.arm = {};
    const mk = (sx, order) => {
      const a = {};
      a.shadow = el('ellipse', { rx: 36 * K, ry: 10 * K, fill: '#050f0b', opacity: .5, filter: 'url(#b4)' }, F);
      a.upper = makeLimb(F, 23 * K, 19 * K, P.base, [.3, .64], sx === this.near);
      a.shoulder = makeJoint(F, 31 * K, P.dark, P.base);
      if (order === 0) this.headLayer = g(F);
      a.elbow = makeJoint(F, 25 * K, P.dark, P.base);
      a.fore = makeLimb(F, 19 * K, 15 * K, P.base, [.42], sx === this.near);
      a.wrist = makeJoint(F, 13 * K, P.dark, P.base);
      return a;
    };
    this.arm[this.far] = mk(this.far, 0);
    this.arm[this.near] = mk(this.near, 1);

    /* --- tête + cou dans leur propre groupe (entre les deux bras) */
    const H = this.headLayer;
    this.neck = makeLimb(H, 21 * K, 21 * K, P.dark, [.35, .62]);
    this.head = {};
    ['left', 'right', 'top', 'front'].forEach(nm => {
      const base = nm === 'front' ? P.base : nm === 'top' ? shade(P.base, .02) : shade(P.base, -.05);
      const content = nm === 'front' ? headFront(P, sad) : (nm === 'left' || nm === 'right') ? headSide(P, sad, this.hd, this.hh) : '';
      this.head[nm] = makeFace(H, nm === 'front' ? this.hw : nm === 'top' ? this.hw : this.hd, nm === 'top' ? this.hd : this.hh, nm === 'front' ? 18 : 14, base, content, nm === 'front' ? this.hw / 2 : 0, nm === 'front' ? -44 : 0);
    });
    this.antenna = el('path', { fill: 'none', stroke: shade(P.base, -.1), 'stroke-width': 4.5 * K, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, H);
    this.antTip = g(H);
    this.antTip.innerHTML = sad
      ? `<circle r="${5.5 * K}" fill="${gSphere(P.dark)}" stroke="${edge(P.dark)}"/>`
      : bloom(0, 0, 13 * K, P.glow, .8) + `<circle r="${5 * K}" fill="${P.glow}"/>`;
    if (sad) this.cable = el('path', { fill: 'none', stroke: '#16171a', 'stroke-width': 4.5 * K, 'stroke-linecap': 'round' }, H);

    /* --- cartes puis mains, au-dessus de tout le reste */
    this.cardSlot = g(F);
    this.cards = [makeCard(this.cardSlot, 'A', 's'), makeCard(this.cardSlot, 'K', 'h')];
    this.carried = makePile(F);
    this.carriedColors = [];
    this.hand = {};
    [this.far, this.near].forEach(sx => { this.hand[sx] = makeHand(F, sx, P.dark, P.base); });

    /* --- jetons du robot : 4 piles identiques pour tous les joueurs */
    const N = this.near;
    const HX = [148, 112, 140, 104], HZ = [148, 158, 190, 200];
    this.stacks = CHIP_COLORS.map((c, i) => ({
      home: [N * HX[i], 0, HZ[i]],
      colors: new Array(CHIPS_PER_PILE).fill(c),
      node: makePile(this.layers.chips),
    }));
    this.gatherPos = [N * 100, 0, 196];
    this.gatherPos2 = [N * 60, 0, 224];
    this.pushPos = this.gatherPos; this.pushPos2 = this.gatherPos2;   // ajusté par setPushTarget
  }

  /* ------------------------------------------------- rendu d'une pose */
  render(p) {
    const { P } = this;
    const leanXf = new Xf([0, -40, this.zt], 0, p.lean);
    const tw = 204, td = 92, th = this.T - this.BOT;

    const tf = boxFaces([0, (this.T + this.BOT) / 2, this.zt], [tw, th, td], leanXf);
    for (const nm in this.torso) this.torso[nm].update(this.worldFace(tf[nm]));

    /* cou */
    this.neck.update(this.W(leanXf.pt([0, this.T - 6, this.zt + 2])), this.W(leanXf.pt([0, this.T + 40, this.zt + 2])));

    /* tête */
    const pivot = [0, this.T + 36, this.zt + 2];
    const headXf = new Comp(leanXf, new Xf(pivot, p.headRoll, p.headPitch));
    const hc = [0, this.hb + this.hh / 2, this.zt + 8];
    const hf = boxFaces(hc, [this.hw, this.hh, this.hd], headXf);
    for (const nm in this.head) this.head[nm].update(this.worldFace(hf[nm]));

    /* antenne */
    const top = this.hb + this.hh, az = this.zt + 8 - 28;
    const apts = this.sad
      ? [[24, top, az], [27, top + 22, az], [10, top + 32, az], [2, top + 18, az]]
      : [[24, top, az], [24, top + 30, az]];
    const sp = apts.map(q => CAM.pt(this.W(headXf.pt(q))));
    this.antenna.setAttribute('d', 'M' + sp.map(q => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' L'));
    const tip = sp[sp.length - 1];
    this.antTip.setAttribute('transform', `translate(${tip[0].toFixed(1)} ${(tip[1] + (this.sad ? 4 : 0)).toFixed(1)})`);

    if (this.cable) {
      const a = CAM.pt(this.W(leanXf.pt([12, this.T + 10, this.zt + 40])));
      const b = CAM.pt(this.W(leanXf.pt([30, this.T - 70, this.zt + 52])));
      this.cable.setAttribute('d', `M${a[0].toFixed(1)},${a[1].toFixed(1)} C${(a[0] + 26).toFixed(1)},${(a[1] + 30).toFixed(1)} ${(b[0] - 22).toFixed(1)},${(b[1] - 30).toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`);
    }

    /* bras */
    [this.far, this.near].forEach(sx => {
      const a = this.arm[sx], q = p.arms[sx];
      const S = this.W(leanXf.pt([sx * 114, this.Ys - 4, this.zt]));
      const E = this.W([q.ex, q.ey, q.ez]);
      const Wp = this.W([q.wx, q.wy, q.wz]);
      const sh = CAM.pt([E[0] + 4, 0, E[2] + 4]);
      a.shadow.setAttribute('cx', sh[0].toFixed(1)); a.shadow.setAttribute('cy', (sh[1] + 3).toFixed(1));
      a.shadow.setAttribute('opacity', (0.5 * Math.max(0, 1 - Math.max(0, q.ey - 10) / 90)).toFixed(2));
      a.upper.update(S, E);
      a.shoulder.update(S);
      a.elbow.update(E);
      a.fore.update(E, Wp);
      a.wrist.update(Wp);
      /* la main suit la direction de l'avant-bras */
      const pe = CAM.pt(E), pw = CAM.pt(Wp);
      const rot = Math.atan2(pw[0] - pe[0], -(pw[1] - pe[1])) * 180 / Math.PI + (q.handRot || 0);
      this.hand[sx].update(Wp, rot, q.grip, K);
    });

    /* cartes : posées à plat -> calque du tapis (triées) ; tenues -> calque avant */
    this.tableItems = [];
    const TL = this.layers.chips;
    p.cards.forEach((c, i) => {
      const flat = c.y < 26;
      const node = this.cards[i].node;
      const want = flat ? TL : this.cardSlot;
      if (node.parentNode !== want) want.appendChild(node);
      const d = this.cards[i].update([c.x, c.y, c.z], c.spin, c.tilt, c.face, this.frame());
      if (flat) this.tableItems.push({ node, d });
    });

    /* jetons : regroupement puis poussée */
    const gt = p.gatherT || 0, pt = p.pushT || 0;
    const mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
    const tg = [mix(this.gatherPos, this.pushPos, pt), mix(this.gatherPos2, this.pushPos2, pt)];
    const cum = [0, 0];
    this.stacks.forEach((s, i) => {
      const k = i < 2 ? 0 : 1;
      const gp = [tg[k][0], CHIP_DY * cum[k], tg[k][2]];
      cum[k] += s.colors.length;
      const q = [0, 1, 2].map(j => s.home[j] + (gp[j] - s.home[j]) * gt);
      this.tableItems.push({ node: s.node.node, d: s.node.update(this.W(q), s.colors) });
    });
    if (this.carriedColors.length && p.carry) {
      this.carried.node.style.display = '';
      this.carried.update(this.W(p.carry), this.carriedColors);
    } else this.carried.node.style.display = 'none';
  }
}

/* ----------------------------------------------------- poses ------------- */
const arm = (sx, e, w, handRot = 0, grip = 1) => ({
  ex: sx * e[0], ey: e[1], ez: e[2], wx: sx * w[0], wy: w[1], wz: w[2], handRot, grip,
});
/** Même chose mais avec des coordonnées déjà signées (bras qui croise le corps). */
const armAbs = (e, w, handRot = 0, grip = 1) => ({
  ex: e[0], ey: e[1], ez: e[2], wx: w[0], wy: w[1], wz: w[2], handRot, grip,
});

/** Cartes jetées devant soi (muck) — position de fin du couché. */
export function muckCards(R) {
  const N = R.near;
  return [
    { x: -N * 16, y: 3, z: 206, spin: -N * 40, tilt: 0, face: false },
    { x: -N * 52, y: 3, z: 224, spin: -N * 10, tilt: 0, face: false }];
}

/** Construit une pose complète pour un robot donné. */
export function pose(R, name, opt = {}) {
  const sad = R.sad, N = R.near, Fa = R.far;
  const flat = [
    { x: -30, y: 3, z: 182, spin: -6, tilt: 0, face: false },
    { x: 16, y: 3, z: 186, spin: 7, tilt: 0, face: false }];
  const base = {
    lean: sad ? 7 : 0,
    headRoll: sad ? -6 : 0,
    headPitch: sad ? 12 : -2,
    gatherT: 0, pushT: 0,
    arms: {}, cards: flat, carry: null,
  };
  const two = (e, w, handRot = 0, grip = 1) => {
    base.arms[-1] = arm(-1, e, w, handRot, grip); base.arms[1] = arm(1, e, w, handRot, grip);
  };
  const restE = [106, 16, 44], restW = [76, 13, 116];
  const restFar = () => { base.arms[Fa] = arm(Fa, restE, restW, 0, .25); };

  switch (name) {
    case 'hold':                      // cartes en main, deux coudes sur la table
      two([100, 16, 26], [46, 92, 80], 0, 1);
      base.cards = [
        { x: -12, y: 112, z: 96, spin: 8, tilt: 80, face: false },
        { x: 12, y: 110, z: 98, spin: -8, tilt: 80, face: false }];
      break;

    case 'peek':                      // il regarde ses cartes
      base.lean += 4; base.headPitch += 11;
      two([96, 14, 34], [38, 124, 58], 0, 1);
      base.cards = [
        { x: -12, y: 142, z: 62, spin: 10, tilt: 72, face: false },
        { x: 12, y: 140, z: 64, spin: -10, tilt: 72, face: false }];
      break;

    case 'placing':                   // bras tendus, cartes au ras du tapis
      base.lean += 2;
      two([104, 16, 78], [54, 26, 156], 0, 1);
      base.cards = [
        { x: -30, y: 18, z: 172, spin: -4, tilt: 24, face: false },
        { x: 16, y: 18, z: 176, spin: 6, tilt: 24, face: false }];
      break;

    case 'rest':                      // cartes posées, mains au repos sur le tapis
      two(restE, restW, 0, .25);
      break;

    case 'think': {                   // menton dans la main
      base.lean = 10; base.headPitch = sad ? 15 : 9; base.headRoll = N * 15;
      const lx = new Xf([0, -40, R.zt], 0, base.lean);
      const hx = new Comp(lx, new Xf([0, R.T + 36, R.zt + 2], base.headRoll, base.headPitch));
      const chin = hx.pt([N * 30, R.hb + 2, R.zt + 8 + 44]);
      restFar();
      base.arms[N] = { ex: N * 98, ey: 16, ez: 44, wx: chin[0] + N * 14, wy: chin[1] - 20, wz: chin[2] + 16, handRot: -14, grip: .5 };
      break;
    }

    /* ---- mise : il prend quelques jetons dans ses piles ---- */
    case 'reach':
      base.lean += 3; restFar();
      base.arms[N] = arm(N, [116, 16, 96], [100, 34, 176], 10, 0);
      break;
    case 'lift':
      base.lean += 5; restFar();
      base.arms[N] = arm(N, [114, 16, 94], [96, 62, 182], 10, 1);
      base.carry = [N * 90, 38, 198];
      break;
    case 'carry': {                   // la main amène les jetons jusqu'au point de mise
      base.lean += 7; restFar();
      const dy = opt.carryY || 0;
      base.arms[N] = arm(N, [78, 16, 156], [N > 0 ? 18 : 18, 30 + dy, 226], 12, 1);
      base.arms[N].wx = N * 18;
      base.carry = [0, 3 + dy, R.betLocal[2]];
      break;
    }

    /* ---- tapis : il regroupe d'abord, puis il pousse ---- */
    case 'gatherOpen':                // les deux mains encadrent les piles
      base.lean += 5;
      base.arms[N] = arm(N, [130, 16, 96], [146, 28, 152], 22, .1);
      base.arms[Fa] = armAbs([Fa * 96, 16, 118], [N * 18, 28, 228], -26, .1);
      break;
    case 'gather':                    // elles les rassemblent en une seule pile
      base.lean += 7; base.gatherT = 1;
      base.arms[N] = arm(N, [120, 16, 126], [108, 28, 190], 16, .1);
      base.arms[Fa] = armAbs([Fa * 84, 16, 142], [N * 44, 28, 232], -18, .1);
      break;
    case 'push': {                    // il pousse les deux tas vers le pot
      base.lean += 9; base.gatherT = 1; base.pushT = 1;
      const A = R.pushPos, B = R.pushPos2;
      base.arms[N] = armAbs([N * 118, 16, 150], [A[0] + N * 30, 28, A[2] - 30], 10, .15);
      base.arms[Fa] = armAbs([Fa * 72, 16, 176], [B[0] - N * 26, 28, B[2] - 26], -12, .15);
      break;
    }

    /* ---- check : il cogne la table du doigt ---- */
    case 'tapUp': case 'tapDown': {
      const Tp = R.tapSide, Ot = -Tp;
      base.arms[Ot] = arm(Ot, restE, restW, 0, .25);
      const down = name === 'tapDown';
      base.arms[Tp] = arm(Tp, [102, 16, 92 - (down ? 2 : 0)], [52, down ? 15 : 58, down ? 178 : 174], 4, 0);
      break;
    }

    /* ---- couché : il jette ses cartes devant lui ---- */
    case 'foldGrab':
      base.lean += 3; restFar();
      base.arms[N] = arm(N, [100, 16, 86], [44, 24, 170], 2, .9);
      break;
    case 'foldThrow':
      base.lean += 6; restFar();
      base.arms[N] = arm(N, [96, 16, 134], [-6, 28, 240], 10, .15);
      base.cards = muckCards(R);
      break;
    case 'folded':
      base.headPitch += sad ? 6 : 2;
      two(restE, restW, 0, .25);
      base.cards = muckCards(R);
      break;

    default:
      two(restE, restW, 0, .25);
  }
  if (opt.cards) base.cards = opt.cards;
  if (opt.gatherT !== undefined) base.gatherT = opt.gatherT;
  return base;
}
