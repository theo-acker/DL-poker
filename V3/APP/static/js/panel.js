/* =====================================================================
   DL-poker V3 — panneau latéral : historique de la main, résultat,
   statistiques de session. Repris de la V2.1, restylé pour la V3.
   ===================================================================== */
export const fmt = (n) => Number(n).toLocaleString('fr-FR');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
export const cardText = (c) => `${c[0] === 'T' ? '10' : c[0]}${SUIT[c[1]]}`;

export function cardHTML(card) {
  if (!card) return '<span class="mini back"></span>';
  const r = card[0] === 'T' ? '10' : card[0];
  const s = card[1];
  return `<span class="mini s-${s}"><b>${r}</b>${SUIT[s]}</span>`;
}

const VERB_HUMAN = {
  small_blind: 'postez la petite blinde', big_blind: 'postez la grosse blinde', fold: 'vous couchez',
  check: 'checkez', call: 'suivez', bet: 'misez', raise: 'relancez à', uncalled: 'récupérez', win: 'remportez',
};
const VERB_OTHER = {
  small_blind: 'poste la petite blinde', big_blind: 'poste la grosse blinde', fold: 'se couche',
  check: 'checke', call: 'suit', bet: 'mise', raise: 'relance à', uncalled: 'récupère', win: 'remporte',
};
const STREET_LABEL = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River', showdown: 'Abattage' };

function describe(rec, state) {
  const human = rec.seat === state.human_seat;
  const who = human ? 'Vous' : state.players[rec.seat].name;
  const verb = (human ? VERB_HUMAN : VERB_OTHER)[rec.kind] || rec.kind;
  let amount = '';
  if (['small_blind', 'big_blind', 'call', 'win'].includes(rec.kind)) amount = ` ${fmt(rec.amount)}`;
  if (['bet', 'raise'].includes(rec.kind)) amount = ` ${fmt(rec.to)}`;
  if (rec.kind === 'uncalled') amount = ` ${fmt(rec.amount)} non suivis`;
  return `<span class="who">${esc(who)}</span> ${verb}${amount}${rec.all_in ? ' — tapis' : ''}`;
}

function streetBoard(street, board) {
  if (street === 'flop') return board.slice(0, 3);
  if (street === 'turn') return board.slice(3, 4);
  if (street === 'river') return board.slice(4, 5);
  return [];
}

export function renderPanel(state, els) {
  const items = [];
  let street = null;
  for (const rec of state.history) {
    if (rec.street !== street) {
      street = rec.street;
      const cards = streetBoard(street, state.board).map(cardText).join(' ');
      items.push(`<li class="street">${STREET_LABEL[street] || street}${cards ? ' · ' + cards : ''}</li>`);
    }
    items.push(`<li class="${rec.kind === 'win' ? 'win' : ''}">${describe(rec, state)}</li>`);
  }
  els.log.innerHTML = items.join('');
  els.log.scrollTop = els.log.scrollHeight;
  els.handId.textContent = state.hand_id ? `· main n° ${state.hand_id}` : '';

  if (state.hand_over && state.result) {
    const bySeat = new Map();
    for (const w of state.result.winners) {
      const cur = bySeat.get(w.seat) || { amount: 0, hand: w.hand_name };
      cur.amount += w.amount;
      bySeat.set(w.seat, cur);
    }
    els.result.innerHTML = [...bySeat].map(([seat, w]) => {
      const who = seat === state.human_seat ? 'Vous remportez' : `${esc(state.players[seat].name)} remporte`;
      return `<b>${who} ${fmt(w.amount)}</b>${w.hand ? ' · ' + esc(w.hand) : ''}`;
    }).join(' · ');
  } else {
    els.result.innerHTML = '';
  }

  els.meta.textContent = `Hold'em No-Limit · blindes ${fmt(state.small_blind)}/${fmt(state.big_blind)}`;
  const s = state.stats;
  const cls = s.net_bb > 0 ? 'pos' : s.net_bb < 0 ? 'neg' : '';
  els.stats.innerHTML = `<span>Mains <b>${s.hands}</b></span><span>Gagnées <b>${s.won}</b></span>`
    + `<span>Résultat <b class="${cls}">${s.net_bb > 0 ? '+' : ''}${String(s.net_bb).replace('.', ',')} BB</b></span>`;
}
