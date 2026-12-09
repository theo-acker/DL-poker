/* =====================================================================
   DL-poker V3 — boucle principale.
   Elle récupère l'état, le confie au metteur en scène, ATTEND LA FIN DES
   ANIMATIONS, puis seulement met à jour la barre d'action et fait jouer
   le bot suivant. C'est ce qui garde le geste et le coup toujours en phase.
   ===================================================================== */
import { api } from './api.js';
import { setCardTheme } from './rig.js';
import { Table } from './table.js';
import { createDirector } from './director.js';
import { createControls } from './controls.js';
import { renderPanel } from './panel.js';

const table = new Table(document.getElementById('stage'));
const director = createDirector(table);

const els = {
  log: document.getElementById('log'),
  handId: document.getElementById('hand-id'),
  result: document.getElementById('result'),
  meta: document.getElementById('meta'),
  stats: document.getElementById('session-stats'),
};

/* Vitesse : deux modalités seulement. La valeur règle à la fois la lenteur
   des gestes et la pause entre deux coups de bot. */
const SPEEDS = { slow: { anim: 1.5, pause: 500 }, normal: { anim: 1, pause: 220 } };
const speedSelect = document.getElementById('setup-speed');
let speed = SPEEDS[speedSelect.value] || SPEEDS.normal;
table.speed = speed.anim;
speedSelect.addEventListener('change', () => {
  speed = SPEEDS[speedSelect.value] || SPEEDS.normal;
  table.speed = speed.anim;
  try { localStorage.setItem('speed', speedSelect.value); } catch (e) { /* stockage indisponible */ }
});
try {
  const saved = localStorage.getItem('speed');
  if (saved && SPEEDS[saved]) { speedSelect.value = saved; speed = SPEEDS[saved]; table.speed = speed.anim; }
} catch (e) { /* stockage indisponible */ }

/* Thème de cartes : les quatre skins de la V2.1, appliqués partout
   (board, cartes en main, posées, jetées) et mémorisés. */
const cardSelect = document.getElementById('setup-cards');
function applyCards(name) {
  setCardTheme(name);
  try { localStorage.setItem('cards', name); } catch (e) { /* stockage indisponible */ }
}
cardSelect.addEventListener('change', () => applyCards(cardSelect.value));
try {
  const saved = localStorage.getItem('cards');
  if (saved) { cardSelect.value = saved; setCardTheme(saved); }
} catch (e) { /* stockage indisponible */ }

/* Historique repliable */
const logPanel = document.getElementById('log-panel');
const logToggle = document.getElementById('log-toggle');
logToggle.addEventListener('click', () => {
  const closed = logPanel.classList.toggle('is-closed');
  logToggle.setAttribute('aria-expanded', String(!closed));
  try { localStorage.setItem('log', closed ? 'closed' : 'open'); } catch (e) { /* stockage indisponible */ }
});
try {
  if (localStorage.getItem('log') === 'closed') {
    logPanel.classList.add('is-closed');
    logToggle.setAttribute('aria-expanded', 'false');
  }
} catch (e) { /* stockage indisponible */ }

let busy = false;
let botTimer = null;

async function apply(request) {
  if (busy) return;
  busy = true;
  clearTimeout(botTimer);
  try {
    const state = await request();
    renderPanel(state, els);
    controls.update(state, true);     // informations tout de suite, boutons encore verrouillés
    director.apply(state);
    await table.drain();              // le jeu attend que la table ait fini de bouger
    controls.update(state);
    if (state.waiting_for === 'bot') {
      botTimer = setTimeout(() => apply(api.botStep), speed.pause);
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
  peek: () => director.peek(),
});

document.getElementById('setup').addEventListener('submit', (e) => {
  e.preventDefault();
  busy = false;
  table.clear();
  document.getElementById('settings').open = false;
  apply(() => api.newGame({ bots: ['random', 'random'] }));
});

document.addEventListener('click', (e) => {
  const menu = document.getElementById('settings');
  if (menu.open && !menu.contains(e.target)) menu.open = false;
});

apply(api.state);
