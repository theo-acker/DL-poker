/* =====================================================================
   DL-poker V3 — la table : scène 3D, jetons, board, étiquettes chiffrées,
   file d'animations. Aucune règle de poker ici : la scène ne fait que
   montrer ce que le moteur a décidé.
   ===================================================================== */
import { CAM, CE, initDefs, makeCard, makePile, chipPileArt, g, el } from './rig.js';
import { Robot, pose, muckCards, CHIP_COLORS, CHIPS_PER_PILE, CHIP_DY } from './robot.js';
import { Human, humanPose, humanMuck } from './actors.js';

export const TABLE_RX = 430, TABLE_RZ = 268;
const CHIP_DY_W = 5.4 / CE;

/** Le board : cinq emplacements au centre du feutre. */
const BOARD_SPOTS = [[-132, 0, 22], [-66, 0, 22], [0, 0, 22], [66, 0, 22], [132, 0, 22]];
/** Le pot : plusieurs petits tas, remplis dans l'ordre, 5 jetons par tas. */
const POT_SPOTS = [
  [0, 0, -70], [-44, 0, -56], [44, 0, -56], [-24, 0, -92], [24, 0, -92],
  [-68, 0, -78], [68, 0, -78], [0, 0, -108], [-48, 0, -110], [48, 0, -110],
  [-90, 0, -98], [90, 0, -98],
];
const POT_GREY = '#8d8f96';
const PER_POT_PILE = 5;
const MAX_STACK_CHIPS = 40, MAX_BET_CHIPS = 20, MAX_POT_CHIPS = PER_POT_PILE * POT_SPOTS.length;

/** Étiquettes : positions écran fixes, toujours lisibles. */
const LABEL_POS = { left: [118, 588], right: [882, 588], human: [500, 700] };

export const fmt = (n) => Number(n).toLocaleString('fr-FR');

/* ---------------------------------------------------------------- jetons */
/** Répartit n jetons sur les quatre piles d'un joueur. */
function spread(actor, n) {
  n = Math.max(0, Math.min(MAX_STACK_CHIPS, Math.round(n)));
  const per = Math.floor(n / 4), extra = n % 4;
  actor.stacks.forEach((s, i) => {
    s.colors = new Array(per + (i < extra ? 1 : 0)).fill(CHIP_COLORS[i]);
  });
}
/** Retire n jetons du tas d'un joueur (les plus hautes piles d'abord). */
export function takeChips(actor, n) {
  const out = [];
  while (out.length < n) {
    let best = -1, h = 0;
    actor.stacks.forEach((s, i) => { if (s.colors.length > h) { h = s.colors.length; best = i; } });
    if (best < 0) break;
    out.push(actor.stacks[best].colors.pop());
  }
  return out.reverse();
}
export const chipsLeft = (a) => a.stacks.reduce((t, s) => t + s.colors.length, 0);
const mixColors = (n) => Array.from({ length: n }, (_, i) => CHIP_COLORS[i % CHIP_COLORS.length]);

/* ---------------------------------------------------------------- easings */
const EASE = {
  linear: t => t,
  inOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  out: t => 1 - Math.pow(1 - t, 3),
  outSoft: t => Math.sin(t * Math.PI / 2),
  in: t => t * t * t,
};
const lerp = (a, b, t) => a + (b - a) * t;

function lerpPose(A, B, t) {
  const out = {};
  for (const k in B) {
    const a = A[k], b = B[k];
    if (typeof b === 'number') out[k] = lerp(typeof a === 'number' ? a : b, b, t);
    else if (typeof b === 'boolean') out[k] = t >= .5 ? b : (typeof a === 'boolean' ? a : b);
    else if (b === null) out[k] = t >= .5 ? null : (a ?? null);
    else if (Array.isArray(b)) out[k] = b.map((v, i) => (Array.isArray(a) && a[i] !== undefined)
      ? (typeof v === 'number' ? lerp(a[i], v, t) : lerpPose(a[i], v, t)) : v);
    else out[k] = lerpPose(a && typeof a === 'object' ? a : b, b, t);
  }
  return out;
}

/* ================================================================= scène */
export class Table {
  constructor(svg) {
    initDefs(svg.querySelector('defs'));
    const world = svg.querySelector('#world');
    const L = n => g(world, n);
    this.lBack = L('back');
    this.lTable = L('table');
    this.lChips = L('chips');       // tout ce qui est posé sur le feutre, trié par profondeur
    this.lFrontL = L('frontL');
    this.lFrontR = L('frontR');
    this.lFly = L('fly');
    this.lHuman = L('human');
    this.lText = L('text');

    this.drawTable();

    this.backL = g(this.lBack); this.backR = g(this.lBack);
    this.left = new Robot('sad', [-319, 0, -199], 45, { back: this.backL, chips: this.lChips, front: this.lFrontL });
    this.right = new Robot('cool', [319, 0, -199], -45, { back: this.backR, chips: this.lChips, front: this.lFrontR });
    this.human = new Human([0, 0, 300], { chips: this.lChips, front: this.lHuman });
    this.actors = { left: this.left, right: this.right, human: this.human };
    this.left.setPushTarget(POT_SPOTS[0]);
    this.right.setPushTarget(POT_SPOTS[0]);

    this.bet = {};
    for (const k in this.actors) {
      const a = this.actors[k];
      this.bet[k] = { colors: [], spot: a.W(a.betLocal), node: makePile(this.lChips) };
    }
    this.pot = { n: 0 };
    this.potPlanned = 0;
    this.potPiles = POT_SPOTS.map(() => makePile(this.lChips));

    this.board = BOARD_SPOTS.map(() => {
      const c = makeCard(this.lChips, 'A', 's');
      c.node.style.display = 'none';
      return c;
    });
    this.boardShown = 0;
    this.boardCodes = [];

    this.buildLabels();

    this.state = {
      left: pose(this.left, 'rest'),
      right: pose(this.right, 'rest'),
      human: humanPose('rest'),
    };
    this.fly = [];
    this.ripples = [];
    this.queue = [];
    this.current = null;
    this.speed = 1;
    this.unit = 100;
    this.render();
    requestAnimationFrame(this.tick.bind(this));
  }

  drawTable() {
    const cx = CAM.ox, cy = CAM.oy, rx = TABLE_RX, ry = TABLE_RZ * Math.sin(38 * Math.PI / 180);
    this.lTable.innerHTML =
      `<ellipse cx="${cx}" cy="${cy + 92}" rx="${rx + 8}" ry="${ry + 24}" fill="#000" opacity=".5" filter="url(#b12)"/>` +
      `<ellipse cx="${cx}" cy="${cy + 30}" rx="${rx}" ry="${ry}" fill="#15171b"/>` +
      `<ellipse cx="${cx}" cy="${cy + 14}" rx="${rx}" ry="${ry}" fill="#191b20"/>` +
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#railg)"/>` +
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="2"/>` +
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx - 28}" ry="${ry - 23}" fill="url(#feltg)" stroke="#fff" stroke-opacity=".05"/>` +
      `<ellipse cx="${cx}" cy="${cy - 6}" rx="${(rx - 28) * .6}" ry="${(ry - 23) * .56}" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="1.5"/>`;
  }

  /* ------------------------------------------------------------ étiquettes */
  buildLabels() {
    this.label = {};
    for (const k in LABEL_POS) {
      const [x, y] = LABEL_POS[k];
      const grp = g(this.lText, 'plate');
      grp.innerHTML =
        `<rect x="${x - 76}" y="${y - 20}" width="152" height="38" rx="9" fill="#0d0f13" fill-opacity=".72" stroke="#2a2f38"/>` +
        `<text class="nm" x="${x}" y="${y - 4}" text-anchor="middle">—</text>` +
        `<text class="st" x="${x}" y="${y + 12}" text-anchor="middle">—</text>`;
      this.label[k] = { grp, nm: grp.querySelector('.nm'), st: grp.querySelector('.st') };
    }
    this.potText = el('text', { class: 'pot-amount', x: CAM.ox, y: CAM.oy - 72, 'text-anchor': 'middle' }, this.lText);
    this.betText = {};
    const dx = { left: 44, right: -44, human: 0 };
    for (const k in this.bet) {
      const p = CAM.pt(this.bet[k].spot);
      this.betText[k] = el('text', {
        class: 'bet-amount', x: p[0] + dx[k], y: p[1] - 46, 'text-anchor': 'middle',
      }, this.lText);
    }
  }

  /** Joueur éliminé : on l'estompe sans le retirer de la scène. */
  setDim(who, on) {
    const gs = who === 'left' ? [this.backL, this.lFrontL]
      : who === 'right' ? [this.backR, this.lFrontR] : [this.lHuman];
    gs.forEach(x => { x.style.opacity = on ? .34 : 1; });
  }

  setLabel(who, name, stack, { active = false, folded = false, out = false } = {}) {
    const L = this.label[who];
    L.nm.textContent = name;
    L.st.textContent = out ? 'éliminé' : fmt(stack);
    L.grp.setAttribute('class', 'plate' + (active ? ' is-active' : '') + (folded ? ' is-folded' : ''));
  }

  /* ------------------------------------------------------------ board */
  setBoard(codes) {
    this.boardCodes = codes.slice();
    codes.forEach((c, i) => this.board[i].setFace(c));
  }
  showBoard(n) {
    this.boardShown = n;
    this.board.forEach((c, i) => { c.node.style.display = i < n ? '' : 'none'; });
  }

  /* ------------------------------------------------------------ jetons */
  /** Aligne tous les tas sur les montants réels envoyés par le moteur. */
  syncChips(state, seatOf) {
    const u = this.unit;
    for (const who in this.actors) {
      const p = state.players[seatOf[who]];
      if (!p) continue;
      spread(this.actors[who], p.stack / u);
      const n = p.street_bet > 0 ? Math.max(1, Math.min(MAX_BET_CHIPS, Math.round(p.street_bet / u))) : 0;
      this.bet[who].colors = mixColors(n);
    }
    const engaged = state.players.reduce((t, p) => t + p.street_bet, 0);
    const pot = state.hand_over ? 0 : Math.max(0, state.pot_total - engaged);
    this.pot.n = pot > 0 ? Math.max(1, Math.min(MAX_POT_CHIPS, Math.round(pot / u))) : 0;
    this.potPlanned = this.pot.n;
  }

  /* ------------------------------------------------------------ rendu */
  render() {
    this.left.render(this.state.left);
    this.right.render(this.state.right);
    this.human.render(this.state.human);

    const items = [].concat(this.left.tableItems, this.right.tableItems, this.human.tableItems);
    for (const k in this.bet) {
      const b = this.bet[k];
      items.push({ node: b.node.node, d: b.node.update(b.spot, b.colors) });
    }
    let rest = this.pot.n;
    this.potPiles.forEach((pl, i) => {
      const k = Math.max(0, Math.min(PER_POT_PILE, rest)); rest -= k;
      items.push({ node: pl.node, d: pl.update(POT_SPOTS[i], new Array(k).fill(POT_GREY)) });
    });
    this.board.forEach((c, i) => {
      const d = c.update(BOARD_SPOTS[i], 0, 0, true);
      if (i < this.boardShown) items.push({ node: c.node, d });
    });
    this.sortTable(items);
  }

  /** Ce qui est posé sur le tapis est redessiné du plus loin au plus près. */
  sortTable(items) {
    items.sort((a, b) => a.d - b.d);
    const kids = this.lChips.childNodes;
    let same = kids.length === items.length;
    if (same) for (let i = 0; i < items.length; i++) if (kids[i] !== items[i].node) { same = false; break; }
    if (!same) items.forEach(it => this.lChips.appendChild(it.node));
  }

  /* ------------------------------------------------------------ voyages */
  potLandings(n) {
    const out = [];
    let placed = Math.max(this.pot.n, this.potPlanned);
    while (n > 0) {
      const idx = Math.min(POT_SPOTS.length - 1, Math.floor(placed / PER_POT_PILE));
      const inPile = placed - idx * PER_POT_PILE;
      const room = Math.max(1, PER_POT_PILE - inPile);
      const k = Math.min(room, n);
      const sp = POT_SPOTS[idx];
      out.push({ world: [sp[0], sp[1] + inPile * CHIP_DY_W, sp[2]], n: k });
      placed += k; n -= k;
    }
    this.potPlanned = placed;
    return out;
  }

  slideChips(fromW, toW, colors, dur = .75, lift = 5, onDone) {
    const node = g(this.lFly);
    node.innerHTML = chipPileArt(colors);
    this.fly.push({ node, a: fromW, b: toW, t: 0, dur, lift, onDone });
  }
  ripple(worldPos) {
    const p = CAM.pt(worldPos);
    const n = el('ellipse', { cx: p[0], cy: p[1], rx: 6, ry: 2.4, fill: 'none', stroke: '#ffe9c0', 'stroke-width': 2 }, this.lFly);
    this.ripples.push({ node: n, t: 0 });
  }

  /* ------------------------------------------------------------ file */
  play(steps) { this.queue.push(...steps); }
  clear() { this.queue.length = 0; this.current = null; }
  get busy() { return !!this.current || this.queue.length > 0 || this.fly.length > 0; }
  /** Promesse résolue quand plus rien ne bouge : le tour suivant attend ça. */
  drain() {
    return new Promise((res) => {
      const check = () => (this.busy ? setTimeout(check, 40) : res());
      check();
    });
  }

  tick(now) {
    if (!this.last) this.last = now;
    let dt = (now - this.last) / 1000; this.last = now;
    dt = Math.min(dt, .05);

    for (let i = this.fly.length - 1; i >= 0; i--) {
      const f = this.fly[i];
      f.t += dt / (f.dur * this.speed);
      const t = Math.min(1, f.t), e = EASE.inOut(t);
      const w = [0, 1, 2].map(j => lerp(f.a[j], f.b[j], e));
      w[1] += Math.sin(e * Math.PI) * f.lift;
      const p = CAM.pt(w);
      f.node.setAttribute('transform', `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`);
      if (t >= 1) { f.node.remove(); this.fly.splice(i, 1); f.onDone && f.onDone(); }
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.t += dt / .45;
      if (r.t >= 1) { r.node.remove(); this.ripples.splice(i, 1); continue; }
      r.node.setAttribute('rx', (6 + r.t * 30).toFixed(1));
      r.node.setAttribute('ry', (2.4 + r.t * 12).toFixed(1));
      r.node.setAttribute('stroke-opacity', (0.7 * (1 - r.t)).toFixed(2));
    }

    if (!this.current && this.queue.length) {
      const s = this.queue.shift();
      s.onStart && s.onStart();
      this.current = { ...s, from: { left: this.state.left, right: this.state.right, human: this.state.human }, t: 0 };
      if (!this.current.dur) { this.applyStep(this.current, 1); this.current.onEnd && this.current.onEnd(); this.current = null; }
    }
    if (this.current) {
      const c = this.current;
      c.t += dt / (c.dur * this.speed);
      const t = Math.min(1, c.t);
      this.applyStep(c, (EASE[c.ease] || EASE.inOut)(t));
      if (t >= 1) { c.onEnd && c.onEnd(); this.current = null; }
    }
    this.render();
    requestAnimationFrame(this.tick.bind(this));
  }

  applyStep(c, e) {
    for (const who of ['left', 'right', 'human']) {
      if (!c[who]) continue;
      this.state[who] = lerpPose(c.from[who], c[who], e);
    }
  }
}

/* ================================================= séquences : robots */
export function robotSeq(table, side, kind, opt = {}) {
  const R = table.actors[side];
  const slow = R.sad ? 1.25 : .88;
  const mucked = R.cardsMucked ? muckCards(R) : null;
  const P = (n, o) => pose(R, n, mucked && n !== 'foldThrow' && n !== 'folded' ? { cards: mucked, ...o } : o);
  const step = (name, dur, ease = 'inOut', extra = {}, o) => ({ [side]: P(name, o), dur: dur * slow, ease, ...extra });

  switch (kind) {
    case 'deal': return [step('hold', .7, 'out')];
    case 'peek': return [step('peek', .8, 'outSoft'), { dur: .5 }, step('hold', .6)];
    case 'place': return [step('placing', .75), step('rest', .55, 'out')];
    case 'think': return [step('think', .9, 'outSoft')];

    case 'check': {
      const tapAt = () => table.ripple(R.W(R.tapPoint));
      return [
        step('tapUp', .26, 'out'),
        step('tapDown', .12, 'in', { onEnd: tapAt }),
        step('tapUp', .18, 'out'),
        step('tapDown', .12, 'in', { onEnd: tapAt }),
        step('rest', .4),
      ];
    }

    case 'fold': return [
      step('foldGrab', .4),
      step('foldThrow', .35, 'out', { onStart: () => { R.cardsMucked = true; } }),
      step('folded', .45, 'out'),
    ];

    case 'bet': {
      const n = Math.max(1, Math.min(chipsLeft(R), opt.chips || 1));
      const carryY = CHIP_DY * table.bet[side].colors.length;
      return [
        step('reach', .6),
        step('lift', .3, 'out', { onStart: () => { R.carriedColors = takeChips(R, n); } }),
        step('carry', .8, 'inOut', {}, { carryY }),
        {
          dur: .2, ease: 'out', onEnd: () => {
            table.bet[side].colors.push(...R.carriedColors);
            R.carriedColors = [];
          }
        },
        step('rest', .6),
      ];
    }

    case 'allin': return [
      step('gatherOpen', .6),
      step('gather', .7, 'inOut'),
      {
        ...step('push', .8, 'in'), onEnd: () => {
          const lots = [
            [R.pushPos, R.stacks[0].colors.length + R.stacks[1].colors.length],
            [R.pushPos2, R.stacks[2].colors.length + R.stacks[3].colors.length],
          ];
          R.stacks.forEach(s => { s.colors = []; });
          lots.forEach(([Pp, n]) => {
            if (!n) return;
            const from = R.W([Pp[0], 4, Pp[2]]);
            table.potLandings(n).forEach(d => {
              table.slideChips(from, d.world, new Array(d.n).fill(POT_GREY), .8, 4, () => { table.pot.n += d.n; });
            });
          });
        }
      },
      { dur: .35 },
      step('rest', .7),
    ];

    default: return [step('rest', .5)];
  }
}

/* ================================================= séquences : joueur */
export function humanSeq(table, kind, opt = {}) {
  const H = table.human;
  const mucked = H.cardsMucked ? humanMuck() : null;
  const hs = (n, o) => humanPose(n, mucked && n !== 'foldThrow' && n !== 'folded' ? { cards: mucked, ...o } : o);
  const st = (name, dur, ease = 'inOut', extra = {}, o) => ({ human: hs(name, o), dur, ease, ...extra });

  switch (kind) {
    case 'peek': return [
      st('reachCards', .35), st('take', .3, 'out'), st('peek', .4, 'outSoft'),
      { dur: 1.8 },
      st('take', .35), st('placing', .4), st('rest', .4, 'out'),
    ];

    case 'check': {
      const tapAt = () => table.ripple(H.W(H.tapPoint));
      return [
        st('tapUp', .26, 'out'),
        st('tapDown', .12, 'in', { onEnd: tapAt }),
        st('tapUp', .18, 'out'),
        st('tapDown', .12, 'in', { onEnd: tapAt }),
        st('rest', .4),
      ];
    }

    case 'fold': return [
      st('foldGrab', .35),
      st('foldThrow', .32, 'out', { onStart: () => { H.cardsMucked = true; } }),
      st('folded', .4, 'out'),
    ];

    case 'bet': {
      const n = Math.max(1, Math.min(chipsLeft(H), opt.chips || 1));
      const carryY = CHIP_DY * table.bet.human.colors.length;
      return [
        st('reachChips', .55),
        st('liftChips', .3, 'out', { onStart: () => { H.carriedColors = takeChips(H, n); } }),
        st('carryChips', .7, 'inOut', {}, { carryY }),
        {
          dur: .2, ease: 'out', onEnd: () => {
            table.bet.human.colors.push(...H.carriedColors);
            H.carriedColors = [];
          }
        },
        st('rest', .55),
      ];
    }

    case 'allin': return [
      st('gatherOpen', .55),
      st('gather', .65),
      {
        ...st('nudge', .4, 'out'), onStart: () => {
          const n = chipsLeft(H);
          const mid = [0, 1, 2].map(i => (H.gatherPos[i] + H.gatherPos2[i]) / 2);
          const from = H.W([mid[0], 4, mid[2]]);
          H.stacks.forEach(s => { s.colors = []; });
          table.potLandings(n).forEach(d => {
            table.slideChips(from, d.world, new Array(d.n).fill(POT_GREY), .8, 4, () => { table.pot.n += d.n; });
          });
        }
      },
      { dur: .3 },
      st('rest', .6),
    ];

    default: return [st('rest', .45)];
  }
}

/** Blindes : pas de geste, les jetons glissent simplement vers la mise. */
export function postBlind(table, who, n) {
  const A = table.actors[who];
  return [{
    dur: .5, onStart: () => {
      const cols = takeChips(A, Math.max(1, Math.min(chipsLeft(A), n)));
      if (!cols.length) return;
      const b = table.bet[who];
      const from = A.W([A.gatherPos[0], 4, A.gatherPos[2]]);
      const to = [b.spot[0], b.spot[1] + b.colors.length * CHIP_DY_W, b.spot[2]];
      table.slideChips(from, to, cols, .45, 4, () => b.colors.push(...cols));
    }
  }];
}

/* ============================================ mises -> pot, pot -> gagnant */
/** Fin de rue : les mises posées glissent vers le pot. */
export function collectBets(table) {
  return [{
    dur: .7, onStart: () => {
      for (const k in table.bet) {
        const b = table.bet[k];
        if (!b.colors.length) continue;
        const n = b.colors.length;
        b.colors = [];
        table.potLandings(n).forEach(d => {
          table.slideChips([b.spot[0], 6, b.spot[2]], d.world, new Array(d.n).fill(POT_GREY), .6, 4,
            () => { table.pot.n += d.n; });
        });
      }
    }
  }];
}

/** Fin de main : le pot glisse vers le gagnant. */
export function payWinner(table, who) {
  const A = table.actors[who];
  return [{
    dur: .9, onStart: () => {
      const n = table.pot.n;
      if (!n) return;
      table.pot.n = 0; table.potPlanned = 0;
      const to = A.W([A.gatherPos[0], 4, A.gatherPos[2]]);
      let placed = 0;
      POT_SPOTS.forEach((sp, i) => {
        const k = Math.max(0, Math.min(PER_POT_PILE, n - placed));
        if (!k) return;
        placed += k;
        table.slideChips(sp, to, new Array(k).fill(POT_GREY), .75, 4);
      });
    }
  }];
}
