/* =====================================================================
   DL-poker — rig des robots en perspective 3/4
   Moteur 3D minimal projeté en SVG. Une seule scène monde :
     - y = 0  : surface du tapis
     - +x     : vers la droite de l'écran
     - +z     : vers le spectateur (bord bas de la table)
     - caméra : orthographique, élévation 38° (même inclinaison que .rail du site)
   Chaque pièce du robot est créée une fois dans le DOM ; l'animation ne met
   à jour que des attributs (matrix, d, cx/cy), jamais la structure.
   ===================================================================== */

export const ELEV = 38 * Math.PI / 180;
export const CE = Math.cos(ELEV), SE = Math.sin(ELEV);

/* ------------------------------------------------------------ couleurs */
function hx(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
function hex(r, g, b) { const f = v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0'); return '#' + f(r) + f(g) + f(b); }
function rgb2hls(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, l, 0];
  const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
  return [h / 6, l, s];
}
function hls2rgb(h, l, s) {
  if (!s) return [l, l, l];
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = t => { t = (t + 1) % 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < .5) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}
export function shade(c, dl = 0, ds = 0) {
  const [r, g, b] = hx(c); let [h, l, s] = rgb2hls(r, g, b);
  l = Math.max(0, Math.min(1, l + dl)); s = Math.max(0, Math.min(1, s + ds));
  const [R, G, B] = hls2rgb(h, l, s); return hex(R, G, B);
}
export const edge = c => shade(c, -.34);

/* ------------------------------------------------------------ vecteurs */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function norm(a) { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; }

/* ------------------------------------------------------------ caméra */
export const CAM = {
  ox: 500, oy: 430,
  vec2(v) { return [v[0], -v[1] * CE + v[2] * SE]; },
  pt(p) { return [this.ox + p[0], this.oy - p[1] * CE + p[2] * SE]; },
  depth(p) { return p[2] * CE + p[1] * SE; },
  facing(n) { return n[1] * SE + n[2] * CE > 0.02; },
};
const LIGHT = norm([-0.22, 0.74, 0.64]);     // lampe au-dessus, légèrement à gauche
const bright = n => Math.max(0, dot(n, LIGHT));

/* ------------------------------------------------------------ defs SVG */
let DEFS = null, cache = {}, uid = 0;
export function initDefs(el) {
  DEFS = el; cache = {}; uid = 0;
  DEFS.insertAdjacentHTML('beforeend',
    '<filter id="b4" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4"/></filter>' +
    '<filter id="b6" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>' +
    '<filter id="b12" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="12"/></filter>');
}
const nid = p => p + (++uid);
function def(s) { DEFS.insertAdjacentHTML('beforeend', s); }

export function gPlate(base) {
  const k = 'p' + base; if (cache[k]) return cache[k];
  const i = nid('g');
  def(`<linearGradient id="${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(base, .14)}"/><stop offset=".45" stop-color="${base}"/><stop offset="1" stop-color="${shade(base, -.2)}"/></linearGradient>`);
  return cache[k] = `url(#${i})`;
}
export function gCyl(base, flip) {
  const k = 'c' + base + (flip ? 'f' : ''); if (cache[k]) return cache[k];
  const i = nid('g');
  let st = [[0, -.28], [.2, .02], [.38, .24], [.65, 0], [1, -.32]];
  if (flip) st = st.map(([o, d]) => [1 - o, d]).reverse();
  def(`<linearGradient id="${i}" x1="0" y1="0" x2="1" y2="0">${st.map(([o, d]) => `<stop offset="${o}" stop-color="${shade(base, d)}"/>`).join('')}</linearGradient>`);
  return cache[k] = `url(#${i})`;
}
export function gSphere(base) {
  const k = 's' + base; if (cache[k]) return cache[k];
  const i = nid('g');
  def(`<radialGradient id="${i}" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="${shade(base, .22)}"/><stop offset=".5" stop-color="${base}"/><stop offset="1" stop-color="${shade(base, -.3)}"/></radialGradient>`);
  return cache[k] = `url(#${i})`;
}
export function gGlow(col) {
  const k = 'w' + col; if (cache[k]) return cache[k];
  const i = nid('g');
  def(`<radialGradient id="${i}"><stop offset="0" stop-color="${col}" stop-opacity=".95"/><stop offset=".45" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`);
  return cache[k] = `url(#${i})`;
}

/* ------------------------------------------------------------ DOM utils */
const NS = 'http://www.w3.org/2000/svg';
export function el(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}
export function g(parent, cls) { return el('g', cls ? { class: cls } : null, parent); }

/* ------------------------------------------------------------ transformations de pose */
export class Xf {
  constructor(pivot = [0, 0, 0], roll = 0, pitch = 0) { this.p = pivot; this.r = roll * Math.PI / 180; this.t = pitch * Math.PI / 180; }
  v(v) {
    let [x, y, z] = v;
    const cr = Math.cos(this.r), sr = Math.sin(this.r);
    [x, y] = [x * cr - y * sr, x * sr + y * cr];
    const ct = Math.cos(this.t), st = Math.sin(this.t);
    [y, z] = [y * ct - z * st, y * st + z * ct];
    return [x, y, z];
  }
  pt(p) { return add(this.p, this.v(sub(p, this.p))); }
}
export const IDENT = new Xf();

/* ------------------------------------------------------------ faces de boîte */
export function boxFaces(center, size, xf = IDENT) {
  const [w, h, d] = size, hx_ = w / 2, hy = h / 2, hz = d / 2;
  const spec = {
    front: [[-hx_, hy, hz], [1, 0, 0], [0, -1, 0], w, h],
    back: [[hx_, hy, -hz], [-1, 0, 0], [0, -1, 0], w, h],
    right: [[hx_, hy, hz], [0, 0, -1], [0, -1, 0], d, h],
    left: [[-hx_, hy, -hz], [0, 0, 1], [0, -1, 0], d, h],
    top: [[-hx_, hy, -hz], [1, 0, 0], [0, 0, 1], w, d],
  };
  const out = {}, C = xf.pt(center);
  for (const k in spec) {
    const [o, u, v, fw, fh] = spec[k];
    const O = xf.pt(add(center, o)), U = xf.v(u), V = xf.v(v);
    let n = norm(cross(U, V));
    const mid = add(O, add(mul(U, fw / 2), mul(V, fh / 2)));
    if (dot(n, sub(mid, C)) < 0) n = mul(n, -1);
    out[k] = { O, U, V, w: fw, h: fh, n, mid };
  }
  return out;
}

/** Face créée une fois ; update() repositionne et ré-éclaire. */
export function makeFace(parent, w, h, r, base, content, dx = 0, dy = 0) {
  const node = g(parent);
  const cid = nid('clip');
  def(`<clipPath id="${cid}"><rect width="${w}" height="${h}" rx="${r}"/></clipPath>`);
  node.innerHTML =
    `<rect width="${w}" height="${h}" rx="${r}" fill="${gPlate(base)}" stroke="${edge(base)}" stroke-width="1.6"/>` +
    `<g clip-path="url(#${cid})"><g transform="translate(${dx} ${dy})">${content}</g></g>` +
    `<rect class="lit" width="${w}" height="${h}" rx="${r}" fill="#fff" opacity="0"/>` +
    `<rect class="dim" width="${w}" height="${h}" rx="${r}" fill="#000" opacity="0"/>` +
    `<path class="bev" d="M${r},2.5 L${w - r},2.5" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-opacity=".22"/>`;
  const lit = node.querySelector('.lit'), dim = node.querySelector('.dim'), bev = node.querySelector('.bev');
  return {
    node,
    update(f) {
      if (!CAM.facing(f.n)) { node.style.display = 'none'; return null; }
      node.style.display = '';
      const P = CAM.pt(f.O), [a, b] = CAM.vec2(f.U), [c, d] = CAM.vec2(f.V);
      node.setAttribute('transform', `matrix(${a.toFixed(4)} ${b.toFixed(4)} ${c.toFixed(4)} ${d.toFixed(4)} ${P[0].toFixed(2)} ${P[1].toFixed(2)})`);
      const k = bright(f.n);
      lit.setAttribute('opacity', (Math.max(0, k - .52) * .52).toFixed(3));
      dim.setAttribute('opacity', (Math.max(0, .52 - k) * .72).toFixed(3));
      bev.setAttribute('stroke-opacity', (.08 + .34 * k).toFixed(3));
      return CAM.depth(f.mid);
    }
  };
}

/* ------------------------------------------------------------ membres */
export function makeLimb(parent, r1, r2, base, bands = [], flip = false) {
  const node = g(parent);
  const body = el('path', { fill: gCyl(base, flip), stroke: edge(base), 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, node);
  const bs = bands.map(() => el('rect', { rx: 3, fill: gCyl(shade(base, -.12), flip), stroke: edge(base), 'stroke-width': 1.2 }, node));
  return {
    node,
    update(a3, b3) {
      const a = CAM.pt(a3), b = CAM.pt(b3);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI - 90;
      node.setAttribute('transform', `translate(${a[0].toFixed(2)} ${a[1].toFixed(2)}) rotate(${ang.toFixed(2)})`);
      body.setAttribute('d', `M${-r1},0 L${r1},0 L${r2},${L.toFixed(1)} L${-r2},${L.toFixed(1)} Z`);
      bands.forEach((t, i) => {
        const w = r1 + (r2 - r1) * t;
        bs[i].setAttribute('x', (-w - 1.5).toFixed(1)); bs[i].setAttribute('y', (L * t).toFixed(1));
        bs[i].setAttribute('width', (2 * w + 3).toFixed(1)); bs[i].setAttribute('height', 7);
      });
      return CAM.depth(mul(add(a3, b3), .5));
    }
  };
}

export function makeJoint(parent, r, dark, base) {
  const node = g(parent);
  el('circle', { r, fill: gSphere(dark), stroke: edge(dark), 'stroke-width': 1.6 }, node);
  el('circle', { r: r * .5, fill: gCyl(base), stroke: edge(base), 'stroke-width': 1 }, node);
  el('circle', { r: 2.4, fill: shade(dark, -.1) }, node);
  return {
    node,
    update(p3) {
      const p = CAM.pt(p3);
      node.setAttribute('transform', `translate(${p[0].toFixed(2)} ${p[1].toFixed(2)})`);
      return CAM.depth(p3);
    }
  };
}

/* ------------------------------------------------------------ main robot (pince) */
function handArt(dark, base) {
  let o = `<rect x="-17" y="-6" width="34" height="28" rx="9" fill="${gCyl(dark)}" stroke="${edge(dark)}" stroke-width="1.6"/>`;
  [-13, -2, 9].forEach((fx, i) => {
    o += `<rect class="fg" x="${fx}" y="${-30 + i * 2}" width="9" height="${30 - i * 2}" rx="4.5" fill="${gCyl(shade(dark, .08))}" stroke="${edge(dark)}" stroke-width="1.2"/>`;
  });
  o += `<rect class="th" x="-22" y="-16" width="9" height="26" rx="4.5" fill="${gCyl(shade(dark, .08))}" stroke="${edge(dark)}" stroke-width="1.2"/>`;
  o += `<rect x="-17" y="2" width="34" height="5" rx="2" fill="${shade(base, -.1)}" opacity=".8"/>`;
  return o;
}

export function makeHand(parent, side, dark, base) {
  const node = g(parent);
  const inner = g(node);
  inner.innerHTML = handArt(dark, base);
  inner.setAttribute('transform', `scale(${-side} 1)`);
  const fingers = [...inner.querySelectorAll('.fg')], thumb = inner.querySelector('.th');
  return {
    node,
    /** grip : 0 = pince ouverte, 1 = refermée sur les cartes/jetons */
    update(p3, rot, grip = 1, scale = 1) {
      const p = CAM.pt(p3);
      node.setAttribute('transform', `translate(${p[0].toFixed(2)} ${p[1].toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${scale.toFixed(3)})`);
      fingers.forEach((f, i) => {
        const h = (30 - i * 2) * (.55 + .45 * grip);
        f.setAttribute('height', h.toFixed(1));
        f.setAttribute('y', (-h + (i * 2) * .3).toFixed(1));
      });
      thumb.setAttribute('x', (-22 + (1 - grip) * 7).toFixed(1));
      return CAM.depth(p3);
    }
  };
}

/* ------------------------------------------------------------ main humaine */
function humanHandArt(skin) {
  const d1 = shade(skin, -.1), d2 = shade(skin, -.2);
  let o = `<path d="M-26,24 C-30,2 -26,-14 -18,-22 C-4,-32 16,-32 26,-20 C32,-12 32,6 28,24 C20,34 -16,36 -26,24 Z" fill="${gPlate(skin)}" stroke="${d2}" stroke-width="1.4"/>`;
  [-19, -7, 5, 17].forEach((x, i) => {
    const h = [34, 40, 38, 30][i];
    o += `<rect class="hf" x="${x}" y="${-22 - h + 10}" width="11.5" height="${h}" rx="5.7" fill="${gPlate(shade(skin, .02 - i * .012))}" stroke="${d2}" stroke-width="1.2"/>`;
  });
  o += `<path class="ht" d="M-26,2 C-38,-2 -46,6 -42,16 C-38,25 -28,26 -24,20 Z" fill="${gPlate(d1)}" stroke="${d2}" stroke-width="1.2"/>`;
  o += `<path d="M-16,16 C-6,22 10,22 20,15" stroke="${d2}" stroke-width="1.2" fill="none" opacity=".55"/>`;
  return o;
}

/** Même main, vue côté paume : pouce de l'autre côté, plis de la paume. */
function humanPalmArt(skin) {
  const p = shade(skin, .04), d1 = shade(skin, -.12), d2 = shade(skin, -.24);
  let o = `<path d="M-26,24 C-30,2 -26,-14 -18,-22 C-4,-32 16,-32 26,-20 C32,-12 32,6 28,24 C20,34 -16,36 -26,24 Z" fill="${gPlate(p)}" stroke="${d2}" stroke-width="1.4"/>`;
  o += `<path d="M-14,-6 C-2,-14 12,-14 22,-6" stroke="${d1}" stroke-width="1.6" fill="none" opacity=".55"/>`;
  o += `<path d="M-16,2 C-6,10 8,12 20,6" stroke="${d1}" stroke-width="1.6" fill="none" opacity=".5"/>`;
  o += `<path d="M-6,-20 C-12,-2 -12,14 -4,26" stroke="${d1}" stroke-width="1.6" fill="none" opacity=".45"/>`;
  [-19, -7, 5, 17].forEach((x, i) => {
    const h = [34, 40, 38, 30][i];
    o += `<rect class="hf" x="${x}" y="${-22 - h + 10}" width="11.5" height="${h}" rx="5.7" fill="${gPlate(shade(p, .02 - i * .01))}" stroke="${d2}" stroke-width="1.2"/>`;
    o += `<path class="hk" d="M${x + 2},${-22 - h + 22} L${x + 9.5},${-22 - h + 22}" stroke="${d1}" stroke-width="1.1" opacity=".5"/>`;
  });
  o += `<path class="ht" d="M26,2 C38,-2 46,6 42,16 C38,25 28,26 24,20 Z" fill="${gPlate(d1)}" stroke="${d2}" stroke-width="1.2"/>`;
  return o;
}

export function makeHumanHand(parent, side, skin, sleeve) {
  const node = g(parent);
  const arm = el('path', { fill: gCyl(sleeve, side < 0), stroke: edge(sleeve), 'stroke-width': 1.6 }, node);
  const hand = g(node);
  const inner = g(hand), palmG = g(hand);
  inner.innerHTML = humanHandArt(skin);
  palmG.innerHTML = humanPalmArt(skin);
  inner.setAttribute('transform', `scale(${-side} 1)`);
  palmG.setAttribute('transform', `scale(${-side} 1)`);
  palmG.style.display = 'none';
  const fingers = [...inner.querySelectorAll('.hf')], pFingers = [...palmG.querySelectorAll('.hf')];
  return {
    node,
    update(from3, p3, rot, grip = 0, scale = 1, palm = false) {
      inner.style.display = palm ? 'none' : '';
      palmG.style.display = palm ? '' : 'none';
      const a = CAM.pt(from3), b = CAM.pt(p3);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      const w1 = 34, w2 = 25;
      arm.setAttribute('d',
        `M${(a[0] + nx * w1).toFixed(1)},${(a[1] + ny * w1).toFixed(1)} L${(b[0] + nx * w2).toFixed(1)},${(b[1] + ny * w2).toFixed(1)} ` +
        `L${(b[0] - nx * w2).toFixed(1)},${(b[1] - ny * w2).toFixed(1)} L${(a[0] - nx * w1).toFixed(1)},${(a[1] - ny * w1).toFixed(1)} Z`);
      hand.setAttribute('transform', `translate(${b[0].toFixed(2)} ${b[1].toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${scale.toFixed(3)})`);
      [fingers, pFingers].forEach(set => set.forEach((f, i) => {
        const h = [34, 40, 38, 30][i] * (1 - .42 * grip);
        f.setAttribute('height', h.toFixed(1));
        f.setAttribute('y', (-12 - h).toFixed(1));
      }));
      return CAM.depth(p3);
    }
  };
}

/* ------------------------------------------------------------ cartes */
export const CARD_W = 54, CARD_H = 78;

/* ##########################################################################
   ##  THÈMES DE CARTES — les quatre skins de la V2.1, portés en SVG.      ##
   ##  Pour en ajouter un : copier un bloc, lui donner un nom, et ajouter  ##
   ##  l'option dans le menu « Paramètres » de index.html.                 ##
   ########################################################################## */
export const CARD_THEMES = {
  modern:   { label: 'Moderne',   face: '#f6f4ef', ink: '#15110e', edge: '#15110e', r: 6, bw: 2.5,
              border: '#e9e6df', back: 'stripes', c1: '#39404d', c2: '#2b313b', motif: '#aab3c2',
              black: '#1c1e23', red: '#b3263a' },
  classic:  { label: 'Classique', face: '#ffffff', ink: '#15110e', edge: '#15110e', r: 6, bw: 3,
              border: '#ffffff', back: 'stripes', c1: '#b3262f', c2: '#9c1f28', motif: '#f0d7d9',
              black: '#1c1e23', red: '#c4323c' },
  bordeaux: { label: 'Bordeaux',  face: '#f7efe1', ink: '#2a1a12', edge: '#2a1a12', r: 6, bw: 3,
              border: '#d9b46c', back: 'radial', c1: '#8a2a3a', c2: '#5e1623', motif: '#d9b46c',
              black: '#241a14', red: '#9c2434' },
  minimal:  { label: 'Minimal',   face: '#fafafa', ink: '#2b2b2b', edge: '#cfcfcf', r: 4, bw: 0,
              border: null, back: 'solid', c1: '#3a4150', c2: '#3a4150', motif: null,
              black: '#2b2b2b', red: '#c0392b' },
};

let THEME = 'modern';
const CARD_REG = [];
export const cardThemeName = () => THEME;
/** Change le thème et redessine toutes les cartes déjà créées. */
export function setCardTheme(name) {
  if (!CARD_THEMES[name] || name === THEME) return;
  THEME = name;
  CARD_REG.forEach((c) => c.redraw());
}

function backPaint(key) {
  const t = CARD_THEMES[key], k = 'cb' + key;
  if (cache[k]) return cache[k];
  if (t.back === 'solid') return cache[k] = t.c1;
  const i = nid('cb');
  if (t.back === 'stripes') {
    def(`<pattern id="${i}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">`
      + `<rect width="10" height="10" fill="${t.c2}"/><rect width="5" height="10" fill="${t.c1}"/></pattern>`);
  } else {
    def(`<radialGradient id="${i}"><stop offset="0" stop-color="${t.c1}"/><stop offset=".33" stop-color="${t.c1}"/>`
      + `<stop offset=".34" stop-color="${t.c2}"/><stop offset="1" stop-color="${t.c2}"/></radialGradient>`);
  }
  return cache[k] = `url(#${i})`;
}

function cardBackArt(key) {
  const t = CARD_THEMES[key], W = CARD_W, H = CARD_H;
  let o = `<rect x="${-W / 2}" y="${-H / 2}" width="${W}" height="${H}" rx="${t.r}" fill="${t.border || t.c1}" stroke="${t.edge}" stroke-width="1.2"/>`;
  const m = t.bw + 1, iw = W - 2 * m, ih = H - 2 * m;
  o += `<rect x="${-iw / 2}" y="${-ih / 2}" width="${iw}" height="${ih}" rx="${Math.max(2, t.r - 2)}" fill="${backPaint(key)}"/>`;
  if (t.motif) o += `<path d="M0,-16 L11,0 L0,16 L-11,0 Z" fill="none" stroke="${t.motif}" stroke-width="1.4" opacity=".85"/>`;
  return o;
}

const SUITS = { s: ['♠', 'black'], c: ['♣', 'black'], h: ['♥', 'red'], d: ['♦', 'red'] };
function cardFaceArt(rank, suit, key) {
  const t = CARD_THEMES[key], [sym, tone] = SUITS[suit], col = t[tone];
  return `<rect x="${-CARD_W / 2}" y="${-CARD_H / 2}" width="${CARD_W}" height="${CARD_H}" rx="${t.r}" fill="${t.face}" stroke="${t.edge}" stroke-width="1.4"/>`
    + `<text x="-19" y="-20" font-family="Georgia,serif" font-size="18" font-weight="700" fill="${col}" text-anchor="middle">${rank}</text>`
    + `<text x="-19" y="-5" font-family="Georgia,serif" font-size="14" fill="${col}" text-anchor="middle">${sym}</text>`
    + `<text x="0" y="22" font-family="Georgia,serif" font-size="40" fill="${col}" text-anchor="middle">${sym}</text>`;
}

export function makeCard(parent, rank, suit) {
  const node = g(parent);
  const art = g(node);
  const back = g(art), face = g(art);
  face.style.display = 'none';
  let cur = rank + suit;
  const redraw = () => {
    back.innerHTML = cardBackArt(THEME);
    const r = cur[0] === 'T' ? '10' : cur[0];
    face.innerHTML = cardFaceArt(r, cur[1], THEME);
  };
  redraw();
  CARD_REG.push({ redraw });
  return {
    node,
    /** change la figure portée par la carte ; "As" -> As de pique */
    setFace(code) {
      if (!code || code === cur) return;
      cur = code;
      const r = code[0] === 'T' ? '10' : code[0];
      face.innerHTML = cardFaceArt(r, code[1], THEME);
    },
    /** pos : centre 3D · spin : rotation à plat (°) · tilt : 0 = posée à plat, +90 = dressée.
     *  U = direction « droite » du dessin, V = direction « bas » du dessin. */
    update(pos, spin, tilt, showFace, xf = IDENT) {
      const s = spin * Math.PI / 180, t = tilt * Math.PI / 180;
      const U = xf.v([Math.cos(s), 0, -Math.sin(s)]);
      const V = xf.v([Math.sin(s) * Math.cos(t), -Math.sin(t), Math.cos(s) * Math.cos(t)]);
      const C = xf.pt(pos);
      const P = CAM.pt(C), [a, b] = CAM.vec2(U), [c, d] = CAM.vec2(V);
      node.setAttribute('transform', `matrix(${a.toFixed(4)} ${b.toFixed(4)} ${c.toFixed(4)} ${d.toFixed(4)} ${P[0].toFixed(2)} ${P[1].toFixed(2)})`);
      back.style.display = showFace ? 'none' : '';
      face.style.display = showFace ? '' : 'none';
      return CAM.depth(C);
    }
  };
}

/* ------------------------------------------------------------ jetons */
export const CHIP_RX = 17, CHIP_RY = 6.5, CHIP_T = 5.4;

/** Dessine une pile : `colors` liste les jetons du bas vers le haut. */
export function chipPileArt(colors) {
  let o = '';
  colors.forEach((color, i) => {
    const y = -i * CHIP_T;
    o += `<ellipse cx="0" cy="${(y + 4.5).toFixed(1)}" rx="${CHIP_RX}" ry="${CHIP_RY}" fill="${shade(color, -.24)}"/>`;
    o += `<ellipse cx="0" cy="${y.toFixed(1)}" rx="${CHIP_RX}" ry="${CHIP_RY}" fill="${gPlate(color)}" stroke="${shade(color, -.3)}" stroke-width=".8"/>`;
    o += `<ellipse cx="0" cy="${y.toFixed(1)}" rx="12" ry="4.4" fill="none" stroke="#f4f1ea" stroke-width="1.5" stroke-dasharray="4 5" opacity=".9"/>`;
  });
  return o;
}
export const chipStackArt = (color, n) => chipPileArt(new Array(n).fill(color));

/** Pile de jetons repositionnable ; le DOM n'est refait que si la pile change. */
export function makePile(parent) {
  const node = g(parent);
  let key = null;
  return {
    node,
    update(pos, colors) {
      const k = colors.join('|');
      if (k !== key) { node.innerHTML = colors.length ? chipPileArt(colors) : ''; key = k; }
      const p = CAM.pt(pos);
      node.setAttribute('transform', `translate(${p[0].toFixed(2)} ${p[1].toFixed(2)})`);
      return CAM.depth(pos);
    }
  };
}

/* ------------------------------------------------------------ divers */
export function bloom(x, y, r, col, op = 1) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${gGlow(col)}" opacity="${op}"/>`;
}
export function rivet(x, y, base, r = 3.2) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${gSphere(shade(base, .06))}" stroke="${edge(base)}" stroke-width=".8"/>`;
}
export function rr(x, y, w, h, r, base, kind = 'plate') {
  const f = kind === 'plate' ? gPlate(base) : gCyl(base);
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${edge(base)}" stroke-width="1.6"/>`;
}

/** Ordonne des nœuds frères selon leur profondeur (du plus loin au plus près). */
export function sortByDepth(parent, items) {
  items.sort((a, b) => a.d - b.d).forEach(it => parent.appendChild(it.node));
}
