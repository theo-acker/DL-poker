// Rendu de l'état (lecture seule). Aucune décision de jeu ici :
// on affiche uniquement ce que le serveur a envoyé.
import { seatLayout } from './layout.js';

const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const BADGE = { random: 'Random', ml: 'ML', 'ml-fallback': 'ML · fallback' };

export const fmt = (n) => Number(n).toLocaleString('fr-FR');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function cardHTML(card, still = false) {
  if (!card) return '<div class="card back" aria-label="carte cachée"></div>';
  const r = card[0] === 'T' ? '10' : card[0];
  const s = card[1];
  return `<div class="card s-${s}${still ? ' still' : ''}" aria-label="${r} ${SUIT[s]}"><span class="r">${r}</span><span class="s">${SUIT[s]}</span></div>`;
}
const cardText = (c) => `${c[0] === 'T' ? '10' : c[0]}${SUIT[c[1]]}`;

// ------------------------------------------------------------------ historique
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
  const allin = rec.all_in ? ' — tapis' : '';
  return `<span class="who">${esc(who)}</span> ${verb}${amount}${allin}`;
}

function streetBoard(street, board) {
  if (street === 'flop') return board.slice(0, 3);
  if (street === 'turn') return board.slice(3, 4);
  if (street === 'river') return board.slice(4, 5);
  return [];
}

function renderLog(state, el) {
  const items = [];
  let street = null;
  for (const rec of state.history) {
    if (rec.street !== street) {
      street = rec.street;
      const cards = streetBoard(street, state.board).map(cardText).join(' ');
      items.push(`<li class="street">${STREET_LABEL[street]}${cards ? ' · ' + cards : ''}</li>`);
    }
    items.push(`<li class="${rec.kind === 'win' ? 'win' : ''}">${describe(rec, state)}</li>`);
  }
  el.innerHTML = items.join('');
  el.scrollTop = el.scrollHeight;
}

// ------------------------------------------------------------------ table
function lastActionTag(state, seat) {
  if (state.hand_over && state.result) {
    const won = state.result.winners.filter((w) => w.seat === seat);
    if (!won.length) return '';
    const total = won.reduce((a, w) => a + w.amount, 0);
    return `+${fmt(total)}${won[0].hand_name ? ' · ' + won[0].hand_name : ''}`;
  }
  const recs = state.history.filter((r) => r.seat === seat && r.street === state.street);
  const r = recs[recs.length - 1];
  if (!r) return '';
  if (r.all_in && r.kind !== 'fold') return `Tapis ${fmt(r.to)}`;
  return {
    small_blind: 'SB', big_blind: 'BB', fold: 'Couché', check: 'Check',
    call: `Suit ${fmt(r.amount)}`, bet: `Mise ${fmt(r.to)}`, raise: `Relance ${fmt(r.to)}`,
    uncalled: '', win: '',
  }[r.kind] ?? '';
}

function ensureSeats(overlay, n) {
  if (overlay.dataset.n === String(n)) return;
  overlay.querySelectorAll('.seat, .bet, .dealer').forEach((e) => e.remove());
  const layout = seatLayout(n);
  for (const pos of layout) {
    const seat = document.createElement('div');
    seat.className = 'seat' + (pos.seat === 0 ? ' is-human' : '');
    seat.dataset.seat = pos.seat;
    seat.style.left = pos.x + '%';
    seat.style.top = pos.y + '%';
    seat.style.setProperty('--depth', pos.depth);
    seat.innerHTML = `
      <div class="hole"></div>
      <div class="plate"><div class="name"></div><div class="stack"></div></div>
      <div class="tag"></div>`;
    // L'humain : cartes sous la plaque n'aurait pas de sens au premier plan -> cartes au-dessus
    overlay.appendChild(seat);

    const bet = document.createElement('div');
    bet.className = 'bet';
    bet.dataset.seat = pos.seat;
    bet.style.left = pos.bet[0] + '%';
    bet.style.top = pos.bet[1] + '%';
    overlay.appendChild(bet);
  }
  const dealer = document.createElement('div');
  dealer.className = 'dealer';
  dealer.textContent = 'D';
  overlay.appendChild(dealer);
  overlay.dataset.n = String(n);
}

function setHTML(el, key, html) {
  // Ne remplace le DOM que si le contenu a changé (évite de rejouer les animations)
  if (el.dataset.key !== key) {
    el.innerHTML = html;
    el.dataset.key = key;
  }
}

// Révélation progressive du board : le flop (3 cartes) d'un coup, puis une carte à la fois
// (turn, river), avec une pause entre chaque. Le serveur peut envoyer les 5 cartes d'un coup
// (tapis) : c'est l'affichage qui les étale.
const reveal = { handId: null, shown: 0, prevShown: 0, timer: null, first: true };

function boardReveal(state, els) {
  const total = state.board.length;
  clearTimeout(reveal.timer);
  if (reveal.first || state.hand_id !== reveal.handId || total < reveal.shown) {
    // premier affichage (ex. page rechargée) ou nouvelle main : on repart de la situation réelle
    reveal.shown = reveal.first ? total : 0;
    reveal.prevShown = reveal.shown;
    reveal.handId = state.hand_id;
    reveal.first = false;
  }
  if (reveal.shown < total) {
    if (reveal.shown === 0) reveal.shown = Math.min(3, total);
    if (reveal.shown < total) {
      reveal.timer = setTimeout(() => { reveal.shown += 1; render(state, els); }, els.delay ? els.delay() : 650);
    }
  }
  return reveal.shown;
}

export function render(state, els) {
  const n = state.players.length;
  ensureSeats(els.overlay, n);
  const layout = seatLayout(n);
  const winners = new Set((state.result?.winners || []).map((w) => w.seat));

  for (const p of state.players) {
    const seatEl = els.overlay.querySelector(`.seat[data-seat="${p.seat}"]`);
    const human = p.seat === state.human_seat;
    let cards = [];
    if (human) cards = state.hole_cards;
    else if (p.cards) cards = p.cards;
    else if (p.in_hand && !p.folded) cards = [null, null];
    setHTML(seatEl.querySelector('.hole'), cards.map((c) => c || 'x').join(',') + p.folded,
      cards.map(cardHTML).join(''));

    const badge = BADGE[p.kind] ? `<span class="badge ${p.kind}">${BADGE[p.kind]}</span>` : '';
    setHTML(seatEl.querySelector('.name'), p.name + p.kind, `${esc(p.name)}${badge}`);
    const stackEl = seatEl.querySelector('.stack');
    const allin = p.all_in && p.in_hand && !state.hand_over;
    stackEl.textContent = allin ? 'TAPIS' : fmt(p.stack);
    stackEl.classList.toggle('allin', allin);
    seatEl.querySelector('.tag').textContent = lastActionTag(state, p.seat);

    seatEl.classList.toggle('is-turn', state.to_act === p.seat && !state.hand_over);
    seatEl.classList.toggle('is-folded', p.in_hand && p.folded);
    seatEl.classList.toggle('is-out', !p.in_hand);
    seatEl.classList.toggle('is-winner', state.hand_over && winners.has(p.seat));

    const betEl = els.overlay.querySelector(`.bet[data-seat="${p.seat}"]`);
    if (p.street_bet > 0) {
      betEl.innerHTML = `<span class="chip"></span>${fmt(p.street_bet)}`;
      betEl.style.display = '';
    } else {
      betEl.style.display = 'none';
    }
    if (p.is_button) {
      const d = els.overlay.querySelector('.dealer');
      d.style.left = layout[p.seat].dealer[0] + '%';
      d.style.top = layout[p.seat].dealer[1] + '%';
    }
  }

  // Board : 5 emplacements, révélés par rue (flop = 3 cartes, puis turn, puis river)
  const shown = boardReveal(state, els);
  const slots = [0, 1, 2, 3, 4].map((i) =>
    (i < shown ? cardHTML(state.board[i], i < reveal.prevShown) : '<div class="slot"></div>'));
  setHTML(els.board, state.board.slice(0, shown).join(','), slots.join(''));
  reveal.prevShown = shown;
  const revealing = shown < state.board.length;

  // Pot
  if (state.hand_over) {
    els.pot.innerHTML = '';
  } else {
    const side = state.pots.length > 1
      ? state.pots.slice(1).map((p, i) => `<span class="side">Side pot ${i + 1} : ${fmt(p.amount)}</span>`).join('')
      : '';
    els.pot.innerHTML = `<span>Pot <b>${fmt(state.pot_total)}</b></span>${side}`;
  }

  // Résultat de la main
  if (state.hand_over && state.result && !revealing) {
    const bySeat = new Map();
    for (const w of state.result.winners) {
      const cur = bySeat.get(w.seat) || { amount: 0, hand: w.hand_name };
      cur.amount += w.amount;
      bySeat.set(w.seat, cur);
    }
    els.result.innerHTML = [...bySeat].map(([seat, w]) => {
      const human = seat === state.human_seat;
      const who = human ? 'Vous remportez' : `${esc(state.players[seat].name)} remporte`;
      return `<span class="w">${who} ${fmt(w.amount)}</span>${w.hand ? ' · ' + w.hand : ''}`;
    }).join('  ·  ');
  } else {
    els.result.innerHTML = '';
  }

  renderLog(state, els.log);
  els.handId.textContent = state.hand_id ? `· main #${state.hand_id}` : '';
  els.meta.textContent = `Hold'em No-Limit · blindes ${fmt(state.small_blind)}/${fmt(state.big_blind)}`;

  const s = state.stats;
  const cls = s.net_bb > 0 ? 'pos' : s.net_bb < 0 ? 'neg' : '';
  els.stats.innerHTML = `<span>Mains <b>${s.hands}</b></span><span>Gagnées <b>${s.won}</b></span>`
    + `<span>Résultat <b class="${cls}">${s.net_bb > 0 ? '+' : ''}${String(s.net_bb).replace('.', ',')} BB</b></span>`;
}
