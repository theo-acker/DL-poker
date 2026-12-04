// Accès à l'API du serveur. Toute la logique de jeu est côté serveur :
// le navigateur ne fait qu'afficher l'état et envoyer les intentions du joueur.

async function call(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof data.detail === 'string' ? data.detail : 'Requête refusée';
    throw new Error(detail);
  }
  return data;
}

export const api = {
  state: () => call('GET', '/api/state'),
  newGame: (cfg) => call('POST', '/api/new-game', cfg),
  nextHand: () => call('POST', '/api/next-hand'),
  action: (type, amount = 0) => call('POST', '/api/action', { type, amount }),
  botStep: () => call('POST', '/api/bot-step'),
};
