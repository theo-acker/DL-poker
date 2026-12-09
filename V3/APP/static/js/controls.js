/* =====================================================================
   DL-poker V3 — barre d'actions du joueur.
   Les bornes (relance mini/maxi, check possible ou non) viennent TOUTES de
   `state.legal`, calculé par le moteur : l'interface ne réimplémente aucune
   règle, elle se contente de ne proposer que ce qui est autorisé.
   Repris de la V2.1, avec en plus la main du joueur et le coup d'œil.
   ===================================================================== */
import { fmt, cardHTML } from './panel.js';

export function createControls(root, handlers) {
  const $ = (id) => root.querySelector('#' + id);
  const el = {
    status: $('controls-status'), hole: $('hole'), peek: $('btn-peek'),
    fold: $('btn-fold'), call: $('btn-call'), raise: $('btn-raise'), next: $('btn-next'),
    slider: $('raise-slider'), input: $('raise-input'), error: $('error'),
    presets: root.querySelectorAll('[data-preset]'),
  };
  let state = null;

  const legal = () => (state && state.waiting_for === 'human' ? state.legal : null);

  function clampAmount(v) {
    const l = legal();
    if (!l || !l.can_raise) return 0;
    v = Math.round(Number(v) || 0);
    return Math.max(l.min_raise_to, Math.min(l.max_raise_to, v));
  }

  function setAmount(v) {
    const amount = clampAmount(v);
    el.slider.value = amount;
    el.input.value = amount;
    updateRaiseLabel();
  }

  function updateRaiseLabel() {
    const l = legal();
    if (!l || !l.can_raise) { el.raise.innerHTML = 'Relancer <kbd>R</kbd>'; return; }
    const amount = clampAmount(el.input.value);
    const verb = amount >= l.max_raise_to ? 'Tapis' : l.raise_type === 'bet' ? 'Miser' : 'Relancer à';
    el.raise.innerHTML = `${verb} ${fmt(amount)} <kbd>R</kbd>`;
  }

  function presetAmount(p) {
    const l = legal();
    if (p === 'all') return l.max_raise_to;
    const potAfterCall = state.pot_total + state.to_call;
    return state.current_bet + Math.round(Number(p) * potAfterCall);
  }

  function update(newState, locked = false) {
    state = newState;
    el.error.textContent = '';
    root.classList.toggle('is-locked', locked);
    root.classList.toggle('mode-next', state.waiting_for === 'next_hand');
    root.classList.toggle('mode-wait', state.waiting_for === 'bot');
    const l = legal();
    root.classList.toggle('no-raise', !!l && !l.can_raise);

    el.hole.innerHTML = (state.hole_cards || []).map(cardHTML).join('');
    el.peek.disabled = locked || !(state.hole_cards || []).length;

    if (state.waiting_for === 'next_hand') {
      el.status.textContent = 'Main terminée.';
    } else if (state.waiting_for === 'bot') {
      el.status.innerHTML = `<b>${state.players[state.to_act].name}</b> réfléchit…`;
    } else if (l) {
      el.status.innerHTML = l.can_check
        ? 'À vous de parler · rien à suivre'
        : `À vous de parler · à suivre <b>${fmt(l.call_amount)}</b> · pot <b>${fmt(state.pot_total)}</b>`;
    }

    el.fold.disabled = locked || !l;
    el.call.disabled = locked || !l;
    el.raise.disabled = locked || !l || !l.can_raise;
    el.next.disabled = locked;
    el.presets.forEach((b) => { b.disabled = locked || !l || !l.can_raise; });
    el.slider.disabled = el.input.disabled = locked || !l || !l.can_raise;

    if (l) {
      const shortCall = l.can_call && l.call_amount < state.to_call;
      el.call.innerHTML = l.can_check
        ? 'Check <kbd>C</kbd>'
        : `${shortCall ? 'Tapis' : 'Suivre'} ${fmt(l.call_amount)} <kbd>C</kbd>`;
      if (l.can_raise) {
        el.slider.min = el.input.min = l.min_raise_to;
        el.slider.max = el.input.max = l.max_raise_to;
        setAmount(l.min_raise_to);
      } else updateRaiseLabel();
    }
  }

  function send(kind) {
    const l = legal();
    if (!l) return;
    if (kind === 'fold') handlers.action('fold');
    else if (kind === 'call') handlers.action(l.can_check ? 'check' : 'call');
    else if (kind === 'raise' && l.can_raise) handlers.action(l.raise_type, clampAmount(el.input.value));
  }

  el.fold.addEventListener('click', () => send('fold'));
  el.call.addEventListener('click', () => send('call'));
  el.raise.addEventListener('click', () => send('raise'));
  el.next.addEventListener('click', () => handlers.nextHand());
  el.peek.addEventListener('click', () => handlers.peek());
  el.slider.addEventListener('input', () => { el.input.value = el.slider.value; updateRaiseLabel(); });
  el.input.addEventListener('input', updateRaiseLabel);
  el.input.addEventListener('change', () => setAmount(el.input.value));
  el.presets.forEach((b) => b.addEventListener('click', () => setAmount(presetAmount(b.dataset.preset))));

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'f') send('fold');
    else if (k === 'c') send('call');
    else if (k === 'r') send('raise');
    else if (k === 'v') handlers.peek();
    else if ((k === ' ' || k === 'enter') && state?.waiting_for === 'next_hand') {
      e.preventDefault();
      handlers.nextHand();
    }
  });

  return { update, showError(msg) { el.error.textContent = msg; } };
}
