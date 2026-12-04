/* =====================================================================
   DL-poker V3 — le metteur en scène.
   Il compare l'état reçu du serveur à l'état précédent, en déduit ce qui
   vient de se passer, et met les animations correspondantes dans la file
   de la table. Il ne décide jamais rien : le moteur a déjà tout tranché.
   ===================================================================== */
import { pose } from './robot.js';
import { humanPose } from './actors.js';
import { robotSeq, humanSeq, collectBets, payWinner, postBlind, fmt } from './table.js';

/** Siège du moteur -> acteur de la scène. 0 = vous, 1 = gauche, 2 = droite. */
export const ACTOR = ['human', 'left', 'right'];
const SEAT_OF = { human: 0, left: 1, right: 2 };
const BOARD_COUNT = { preflop: 0, flop: 3, turn: 4, river: 5, showdown: 5 };
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
export const cardText = (c) => `${c[0] === 'T' ? '10' : c[0]}${SUIT[c[1]]}`;

export function createDirector(table) {
  let handId = null, histLen = 0, street = 'preflop', paid = false, thinking = null;

  /** Un jeton vaut un vingtième du tapis de départ : fixé à la première main. */
  function setUnit(state) {
    if (table.unitSet) return;
    const total = state.players.reduce((t, p) => t + p.stack, 0) + state.pot_total;
    table.unit = Math.max(1, Math.round(total / (20 * state.players.length)));
    table.unitSet = true;
  }

  const chipsFor = (amount) => (amount > 0 ? Math.max(1, Math.round(amount / table.unit)) : 0);

  function seq(who, kind, opt) {
    return who === 'human' ? humanSeq(table, kind, opt) : robotSeq(table, who, kind, opt);
  }

  /** Distribution : les robots prennent leurs cartes, les regardent, les posent. */
  function dealSeq(state) {
    const L = table.left, R = table.right;
    return [
      {
        dur: 0, onStart: () => {
          L.cardsMucked = R.cardsMucked = table.human.cardsMucked = false;
          table.syncChips(state, SEAT_OF);
          table.showBoard(0);
        }
      },
      { left: pose(L, 'rest'), right: pose(R, 'rest'), human: humanPose('away'), dur: 0 },
      { left: pose(L, 'hold'), right: pose(R, 'hold'), human: humanPose('rest'), dur: .6, ease: 'out' },
      { left: pose(L, 'peek'), right: pose(R, 'peek'), dur: .7, ease: 'outSoft' },
      { dur: .3 },
      { left: pose(L, 'placing'), right: pose(R, 'placing'), dur: .6 },
      { left: pose(L, 'rest'), right: pose(R, 'rest'), dur: .45, ease: 'out' },
    ];
  }

  /** Changement de rue : les mises rejoignent le pot, puis le board s'ouvre. */
  function streetSeq(state, next) {
    const steps = [...collectBets(table)];
    const target = BOARD_COUNT[next] ?? 0;
    for (let i = table.boardShown; i < target; i++) {
      const k = i + 1;
      steps.push({ dur: .28, ease: 'out', onStart: () => table.showBoard(k) });
    }
    return steps;
  }

  /** Abattage : on retourne les cartes encore en jeu. */
  function revealSeq(state) {
    const steps = [];
    state.players.forEach((p, seat) => {
      if (!p.cards || p.folded) return;
      const who = ACTOR[seat];
      if (!who) return;
      const A = table.actors[who];
      A.cards.forEach((c, i) => p.cards[i] && c.setFace(p.cards[i]));
      const base = who === 'human' ? humanPose('rest') : pose(A, 'rest');
      steps.push({ [who]: { ...base, cards: base.cards.map(c => ({ ...c, face: true })) }, dur: .4, ease: 'out' });
    });
    return steps;
  }

  function actionSeq(rec, state) {
    const who = ACTOR[rec.seat];
    if (!who) return [];
    switch (rec.kind) {
      case 'fold': return seq(who, 'fold');
      case 'check': return seq(who, 'check');
      case 'small_blind': case 'big_blind':
        return postBlind(table, who, chipsFor(rec.amount));
      case 'call':
        return rec.all_in ? seq(who, 'allin') : seq(who, 'bet', { chips: chipsFor(rec.amount) });
      case 'bet': case 'raise': {
        const added = (rec.to || 0) - (rec.from || 0);
        return rec.all_in ? seq(who, 'allin') : seq(who, 'bet', { chips: chipsFor(added || rec.amount || rec.to) });
      }
      default: return [];
    }
  }

  function labels(state) {
    state.players.forEach((p, seat) => {
      const who = ACTOR[seat];
      if (!who) return;
      const out = p.stack === 0 && !p.in_hand;
      table.setLabel(who, seat === state.human_seat ? 'Vous' : p.name, p.stack, {
        active: state.to_act === seat && !state.hand_over, folded: p.folded, out,
      });
      table.setDim(who, out);
      const b = state.players[seat].street_bet;
      table.betText[who].textContent = b > 0 ? fmt(b) : '';
    });
    const engaged = state.players.reduce((t, p) => t + p.street_bet, 0);
    const pot = state.hand_over ? 0 : Math.max(0, state.pot_total - engaged);
    table.potText.textContent = pot > 0 ? `Pot ${fmt(pot)}` : '';
  }

  return {
    /** Met en file tout ce qui a changé depuis le dernier état. */
    apply(state) {
      setUnit(state);
      labels(state);

      if (state.hand_id !== handId) {
        handId = state.hand_id;
        histLen = 0; street = 'preflop'; paid = false; thinking = null;
        table.clear();
        table.setBoard(state.board);
        state.hole_cards.forEach((c, i) => table.human.cards[i] && table.human.cards[i].setFace(c));
        table.play(dealSeq(state));
      }
      table.setBoard(state.board);

      for (let i = histLen; i < state.history.length; i++) {
        const rec = state.history[i];
        if (rec.street && rec.street !== street && BOARD_COUNT[rec.street] !== undefined) {
          street = rec.street;
          table.play(streetSeq(state, street));
        }
        table.play(actionSeq(rec, state));
      }
      histLen = state.history.length;

      const target = BOARD_COUNT[state.street] ?? 0;
      if (target > table.boardShown && !state.hand_over) {
        street = state.street;
        table.play(streetSeq(state, state.street));
      }

      if (state.hand_over && !paid) {
        paid = true;
        if (BOARD_COUNT[state.street] > table.boardShown) table.play(streetSeq(state, state.street));
        else table.play(collectBets(table));
        table.play(revealSeq(state));
        const winners = (state.result && state.result.winners) || [];
        const main = winners.length ? ACTOR[winners[0].seat] : null;
        if (main) table.play(payWinner(table, main));
      } else if (state.waiting_for === 'bot' && state.to_act != null && thinking !== state.to_act) {
        thinking = state.to_act;
        const who = ACTOR[state.to_act];
        if (who && who !== 'human') table.play(robotSeq(table, who, 'think'));
      }

      table.play([{
        dur: 0, onStart: () => {
          table.syncChips(state, SEAT_OF);
          labels(state);
        }
      }]);
    },

    /** Coup d'œil du joueur sur ses cartes, à la demande. */
    peek() { table.play(humanSeq(table, 'peek')); },
  };
}
