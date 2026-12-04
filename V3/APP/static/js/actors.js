/* =====================================================================
   DL-poker V3 — le joueur humain : deux mains posées sur la table.
   Mêmes conventions que robot.js : repère local, y = 0 sur le tapis,
   +z vers la table. Le joueur est tourné de 180°.
   ===================================================================== */
import { CAM, makeCard, makePile, makeHumanHand, g } from './rig.js';
import { CHIP_COLORS, CHIPS_PER_PILE, CHIP_DY } from './robot.js';

const HK = 0.88;

/* ======================================================== joueur humain */
export class Human {
  constructor(pos, layers) {
    this.pos = pos;
    this.skin = '#d6a781';
    this.sleeve = '#2b3038';
    /* sa droite est le côté local −1 : c'est elle qui coche */
    this.tapSide = -1;
    this.tapPoint = [-54, 2, 196];
    this.betLocal = [0, 0, 204];
    const F = layers.front;
    this.F = F;
    this.chipsLayer = layers.chips;
    this.carriedLayer = g(F);
    this.cardLayer = g(F);
    this.handLayer = g(F);
    this.carried = makePile(this.carriedLayer);
    this.carriedColors = [];
    this.cards = [makeCard(this.cardLayer, 'Q', 'd'), makeCard(this.cardLayer, 'J', 'c')];
    this.hand = {
      '-1': makeHumanHand(this.handLayer, -1, this.skin, this.sleeve),
      '1': makeHumanHand(this.handLayer, 1, this.skin, this.sleeve),
    };
    this.cardsOnTop = false;

    const HX = [164, 128, 158, 122], HZ = [150, 158, 188, 196];
    this.stacks = CHIP_COLORS.map((c, i) => ({
      home: [HX[i], 0, HZ[i]],
      colors: new Array(CHIPS_PER_PILE).fill(c),
      node: makePile(layers.chips),
    }));
    this.gatherPos = [116, 0, 190];
    this.gatherPos2 = [78, 0, 214];
  }
  /* lacet 180° : local +z pointe vers la table */
  W(p) { return [this.pos[0] - p[0] * HK, this.pos[1] + p[1] * HK, this.pos[2] - p[2] * HK]; }
  /** Les cartes gardent l'orientation du monde (sinon leur dessin part en miroir). */
  frame() { const H = this; return { pt: p => H.W(p), v: v => [v[0] * HK, v[1] * HK, v[2] * HK] }; }

  render(p) {
    const top = !!p.cardsOnTop;
    if (top !== this.cardsOnTop) {
      this.cardsOnTop = top;
      this.F.appendChild(top ? this.cardLayer : this.handLayer);
    }
    [-1, 1].forEach(sx => {
      const q = p.hands[sx];
      const from = this.W([sx * 104, 26, -40]);
      const to = this.W([q.wx, q.wy, q.wz]);
      const a = CAM.pt(from), b = CAM.pt(to);
      const rot = Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180 / Math.PI + (q.rot || 0);
      this.hand[sx].update(from, to, rot, q.grip, HK, !!q.palm);
    });
    this.tableItems = [];
    p.cards.forEach((c, i) => {
      const flat = c.y < 26;
      const node = this.cards[i].node;
      const want = flat ? this.chipsLayer : this.cardLayer;
      if (node.parentNode !== want) want.appendChild(node);
      const d = this.cards[i].update([c.x, c.y, c.z], c.spin, c.tilt, c.face, this.frame());
      if (flat) this.tableItems.push({ node, d });
    });

    const gt = p.gatherT || 0;
    const tg = [this.gatherPos, this.gatherPos2], cum = [0, 0];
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

const hand = (sx, w, rot = 0, grip = 0, palm = false) => ({ wx: sx * w[0], wy: w[1], wz: w[2], rot, grip, palm });
const handAbs = (w, rot = 0, grip = 0, palm = false) => ({ wx: w[0], wy: w[1], wz: w[2], rot, grip, palm });

export const humanMuck = () => ([
  { x: -14, y: 3, z: 212, spin: -34, tilt: 0, face: false },
  { x: 18, y: 3, z: 224, spin: 22, tilt: 0, face: false }]);

export function humanPose(name, opt = {}) {
  /* au repos : cartes posées à plat devant le joueur, mains appuyées sur la table */
  const flat = [
    { x: -26, y: 3, z: 150, spin: -5, tilt: 0, face: false },
    { x: 20, y: 3, z: 154, spin: 6, tilt: 0, face: false }];
  const held = [
    { x: -24, y: 72, z: 124, spin: -10, tilt: 56, face: false },
    { x: 26, y: 70, z: 126, spin: 11, tilt: 56, face: false }];
  const p = { hands: {}, cards: flat, carry: null, gatherT: 0, cardsOnTop: false };
  const two = (w, rot, grip, palm) => { p.hands[-1] = hand(-1, w, rot, grip, palm); p.hands[1] = hand(1, w, rot, grip, palm); };
  const rest = () => two([110, 9, 120], 0, 0);
  const restOther = s => { p.hands[s] = hand(s, [110, 9, 120], 0, 0); };
  const dy = opt.carryY || 0;

  switch (name) {
    case 'away': two([118, 8, 40], 0, 0); break;
    case 'rest': rest(); break;

    case 'reachCards': two([56, 13, 146], 0, .15); break;
    case 'take': two([46, 30, 132], -6, .95); p.cards = held; break;
    case 'hold': two([46, 30, 132], -6, .95); p.cards = held; break;
    case 'peek':                                  // paumes vers nous, auriculaire parallèle au tapis
      p.hands[-1] = hand(-1, [46, 22, 116], -76, .1, true);
      p.hands[1] = hand(1, [46, 22, 116], 76, .1, true);
      p.cardsOnTop = true;
      p.cards = [
        { x: -46, y: 60, z: 100, spin: 0, tilt: 96, face: true },
        { x: 46, y: 60, z: 100, spin: 0, tilt: 96, face: true }];
      break;
    case 'placing':
      two([48, 15, 144], -2, .5);
      p.cards = [
        { x: -26, y: 16, z: 150, spin: -5, tilt: 16, face: false },
        { x: 20, y: 16, z: 154, spin: 6, tilt: 16, face: false }];
      break;

    /* mise : la main côté piles (local +1, à gauche de l'écran) */
    case 'reachChips': restOther(-1); p.hands[1] = handAbs([128, 32, 166], 10, 0); break;
    case 'liftChips': restOther(-1); p.hands[1] = handAbs([124, 58, 172], 10, .9); p.carry = [118, 38, 186]; break;
    case 'carryChips': restOther(-1); p.hands[1] = handAbs([30, 30 + dy, 190], 14, .9); p.carry = [0, 3 + dy, 204]; break;

    /* tapis : regrouper puis laisser glisser */
    case 'gatherOpen': p.hands[1] = handAbs([168, 26, 148], 24, .1); p.hands[-1] = handAbs([38, 26, 210], -24, .1); break;
    case 'gather': p.gatherT = 1; p.hands[1] = handAbs([130, 26, 190], 16, .1); p.hands[-1] = handAbs([68, 26, 220], -16, .1); break;
    case 'nudge': p.gatherT = 1; p.hands[1] = handAbs([122, 26, 212], 10, .1); p.hands[-1] = handAbs([62, 26, 242], -10, .1); break;

    /* check : main droite du joueur (côté local −1, à droite de l'écran) */
    case 'tapUp': restOther(1); p.hands[-1] = handAbs([-54, 50, 170], 0, 0); break;
    case 'tapDown': restOther(1); p.hands[-1] = handAbs([-54, 11, 174], 0, 0); break;

    /* couché : jeter ses cartes devant soi */
    case 'foldGrab': restOther(-1); p.hands[1] = handAbs([34, 20, 146], -4, .85); break;
    case 'foldThrow': restOther(-1); p.hands[1] = handAbs([10, 24, 202], -8, .2); p.cards = humanMuck(); break;
    case 'folded': rest(); p.cards = humanMuck(); break;

    default: rest();
  }
  if (opt.cards) p.cards = opt.cards;
  return p;
}

