// Boucle principale : récupère l'état, l'affiche, fait jouer les bots au rythme choisi.
import { api } from './api.js';
import { render } from './render.js';
import { createControls } from './controls.js';

const els = {
  overlay: document.getElementById('overlay'),
  board: document.getElementById('board'),
  pot: document.getElementById('pot'),
  result: document.getElementById('result'),
  log: document.getElementById('log'),
  handId: document.getElementById('hand-id'),
  meta: document.getElementById('meta'),
  stats: document.getElementById('session-stats'),
};
const speedSelect = document.getElementById('setup-speed');
els.delay = () => Number(speedSelect.value);

let busy = false;
let botTimer = null;

async function apply(request) {
  if (busy) return;
  busy = true;
  clearTimeout(botTimer);
  try {
    const state = await request();
    render(state, els);
    controls.update(state);
    if (state.waiting_for === 'bot') {
      // Les bots jouent une action à la fois, avec un court délai pour que l'on suive la main.
      botTimer = setTimeout(() => apply(api.botStep), Number(speedSelect.value));
    }
  } catch (err) {
    controls.showError(err.message);
  } finally {
    busy = false;
  }
}

const controls = createControls(document.getElementById('controls'), {
  action: (type, amount) => apply(() => api.action(type, amount)),
  nextHand: () => apply(api.nextHand),
});

document.getElementById('setup').addEventListener('submit', (e) => {
  e.preventDefault();
  const count = Number(document.getElementById('setup-count').value);
  const kind = document.getElementById('setup-kind').value;
  const bots = Array.from({ length: count }, (_, i) =>
    kind === 'mixed' ? (i % 2 === 0 ? 'random' : 'ml') : kind);
  busy = false;
  document.getElementById('settings').open = false;
  apply(() => api.newGame({ bots }));
});

// ---- Style des cartes : menu + mémorisation ----
const cardsSelect = document.getElementById('setup-cards');
const CARD_STYLES = ['modern', 'classic', 'bordeaux', 'minimal'];
let savedCards = 'modern';
try { savedCards = localStorage.getItem('cardStyle') || 'modern'; } catch (e) { /* stockage indisponible */ }
if (!CARD_STYLES.includes(savedCards)) savedCards = 'modern'; // ancien skin « night » supprimé
cardsSelect.value = savedCards;
document.body.dataset.cards = cardsSelect.value;
cardsSelect.addEventListener('change', () => {
  document.body.dataset.cards = cardsSelect.value;
  try { localStorage.setItem('cardStyle', cardsSelect.value); } catch (e) { /* ignoré */ }
});

apply(api.state);

// Menu des paramètres : se ferme en cliquant ailleurs
document.addEventListener('click', (e) => {
  const menu = document.getElementById('settings');
  if (menu.open && !menu.contains(e.target)) menu.open = false;
});
