// Placement des sièges autour de la table, en % de la scène.
// Siège 0 = l'humain, toujours en bas au centre (premier plan).
// Les sièges suivants tournent dans le sens horaire vu de dessus :
// gauche -> haut -> droite (= ordre de parole du poker).

const LAYOUTS = {
  3: [[50, 84], [12, 40], [88, 40]],
  4: [[50, 84], [9, 50], [50, 10], [91, 50]],
  5: [[50, 84], [8, 55], [27, 12], [73, 12], [92, 55]],
  6: [[50, 84], [8, 60], [17, 19], [50, 8], [83, 19], [92, 60]],
};

const CENTER = [50, 45];
const Y_BACK = 8;
const Y_FRONT = 84;

// Perspective 3/4 : les joueurs du fond sont légèrement plus petits.
function depth(y) {
  const t = Math.max(0, Math.min(1, (y - Y_BACK) / (Y_FRONT - Y_BACK)));
  return 0.86 + 0.14 * t;
}

// Point situé à une fraction `f` du chemin siège -> centre
function toward([x, y], f) {
  return [x + (CENTER[0] - x) * f, y + (CENTER[1] - y) * f];
}

export function seatLayout(n) {
  const base = LAYOUTS[n] || LAYOUTS[Math.min(6, Math.max(3, n))];
  return base.map(([x, y], i) => ({
    seat: i,
    x, y,
    depth: depth(y),
    bet: i === 0 ? [x, y - 21] : toward([x, y], 0.42),
    dealer: i === 0 ? [x + 9, y - 12] : toward([x + (x < 50 ? 6 : x > 50 ? -6 : 7), y], 0.24),
  }));
}
