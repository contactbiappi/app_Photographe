// Règles du solo, sans aucun accès au DOM : utilisées par l'interface et par les tests.

export const BOARD_SIZE = 30;
export const BONUS_CELLS = 3;
export const BRIDGE_QUESTIONS = 3;
export const STREAK_FOR_BONUS = 3;
// Échelles : [pied, sommet]. La seconde sert de rattrapage à qui n'a pas monté la première.
export const BRIDGES = [[2, 22], [11, 29]];

// ---------------------------------------------------------------- Création

export function createGame({ themes, size = BOARD_SIZE }) {
  return {
    size,
    themes: [...themes],
    asked: 0, // questions répondues : c'est le score
    pawns: [{ name: 'Philippe', pos: 0, streak: 0, streakTheme: null, closed: [], jokers: { shield: 1, swap: 1 } }],
    phase: 'theme',
    used: [],
    theme: null,
    question: null,
    shield: false,
    result: null,
    bridges: BRIDGES.map(([from, to]) => ({ from, to, offered: false })),
    bridge: null, // échelle proposée ou en cours de montée
  };
}

export const openThemes = (game) => game.themes.filter((theme) => !game.pawns[0].closed.includes(theme));

// ---------------------------------------------------------------- Tirage

// Une explication qui cite une lettre (« la réponse est C ») suppose l'ordre de la boîte.
const CITES_LETTER = /(réponse|répondu)[^.!?]{0,25}[\s:][ABC](?![\p{L}\d])/u;

// Les choix sont mélangés à chaque tirage pour que la place de la bonne réponse ne se retienne pas.
export function shuffled(source, rng) {
  const order = [0, 1, 2];
  const fixed = CITES_LETTER.test(source.note || '');
  for (let i = fixed ? 0 : order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    id: source.id,
    theme: source.theme,
    text: source.text,
    choices: order.map((i) => source.choices[i]),
    answer: order.indexOf(source.answer),
    note: source.note || '',
    image: source.image || null,
  };
}

function drawQuestion(game, theme, bank, rng) {
  const ofTheme = bank.filter((q) => q.theme === theme);
  let fresh = ofTheme.filter((q) => !game.used.includes(q.id));
  // Thème épuisé : ses questions redeviennent disponibles, sauf celle à l'écran.
  if (!fresh.length) {
    const ids = new Set(ofTheme.map((q) => q.id));
    game.used = game.used.filter((id) => !ids.has(id));
    fresh = ofTheme.filter((q) => q.id !== game.question?.id);
    if (!fresh.length) fresh = ofTheme;
  }
  const source = fresh[Math.floor(rng() * fresh.length)];
  game.used.push(source.id);
  return shuffled(source, rng);
}

// ---------------------------------------------------------------- Déroulé d'un tour

export function chooseTheme(game, theme, bank, rng = Math.random) {
  if (game.phase !== 'theme' || !openThemes(game).includes(theme)) return false;
  if (!bank.some((q) => q.theme === theme)) return false;
  game.theme = theme;
  game.question = drawQuestion(game, theme, bank, rng);
  game.phase = 'question';
  return true;
}

export function playJoker(game, joker, bank, rng = Math.random) {
  const pawn = game.pawns[0];
  if (game.phase !== 'question' || !pawn.jokers[joker]) return false;
  if (joker === 'shield') {
    // Sur une échelle, il n'y a pas de série à protéger.
    if (game.shield || game.bridge) return false;
    game.shield = true;
  } else {
    game.question = drawQuestion(game, game.theme, bank, rng);
  }
  pawn.jokers[joker] -= 1;
  return true;
}

function move(game, cells) {
  const pawn = game.pawns[0];
  pawn.pos = Math.max(0, Math.min(game.size, pawn.pos + cells));
}

export function answer(game, choice) {
  if (game.phase !== 'question' || ![0, 1, 2].includes(choice)) return false;
  const pawn = game.pawns[0];
  const correct = choice === game.question.answer;
  const from = pawn.pos;
  let bonus = false;
  let bridge = null;

  if (game.bridge) {
    bridge = climb(game, correct);
  } else if (correct) {
    pawn.streak = pawn.streakTheme === game.theme ? pawn.streak + 1 : 1;
    pawn.streakTheme = game.theme;
    move(game, pawn.streak);
    // Pas de bonus sur la case d'arrivée : la partie est déjà gagnée.
    bonus = pawn.streak >= STREAK_FOR_BONUS && pawn.pos < game.size;
  } else if (!game.shield) {
    pawn.streak = 0;
    pawn.streakTheme = null;
  }

  game.asked += 1;
  game.result = { correct, choice, delta: pawn.pos - from, bonus, bridge };
  game.phase = 'reveal';
  return true;
}

// ---------------------------------------------------------------- Échelles

// La série et le bonus ne bougent pas pendant la montée.
function climb(game, correct) {
  if (!correct) return 'lost';
  game.bridge.done += 1;
  if (game.bridge.done < BRIDGE_QUESTIONS) return 'step';
  const pawn = game.pawns[0];
  pawn.pos = game.bridge.to;
  // Une échelle dont le pied est déjà derrière le pion n'est plus proposée.
  for (const other of game.bridges) if (other.from < pawn.pos) other.offered = true;
  return 'won';
}

// Échelle que le pion vient d'atteindre ou de dépasser, sans en avoir encore eu la proposition.
function reachedBridge(game) {
  const { pos } = game.pawns[0];
  return game.bridges.find((b) => !b.offered && pos >= b.from && pos < b.to);
}

export function chooseBridge(game, take) {
  if (game.phase !== 'bridge') return false;
  game.bridge = take ? { ...game.bridge, done: 0 } : null;
  game.phase = 'theme';
  return true;
}

// Bonus de série : le thème se ferme, sauf s'il est le dernier encore ouvert.
export function chooseBonus(game, kind) {
  if (game.phase !== 'reveal' || !game.result.bonus) return false;
  const pawn = game.pawns[0];
  if (kind === 'cells') {
    const from = pawn.pos;
    move(game, BONUS_CELLS);
    game.result.delta += pawn.pos - from;
  } else if (kind === 'shield' || kind === 'swap') {
    if (pawn.jokers[kind]) return false;
    pawn.jokers[kind] = 1;
  } else {
    return false;
  }
  if (openThemes(game).length > 1) pawn.closed.push(game.theme);
  pawn.streak = 0;
  pawn.streakTheme = null;
  game.result.bonus = false;
  return true;
}

// ---------------------------------------------------------------- Fin de tour

export function nextTurn(game) {
  if (game.phase !== 'reveal' || game.result.bonus) return false;
  if (game.pawns[0].pos >= game.size) {
    game.phase = 'over';
    return true;
  }
  const crossing = game.result.bridge === 'step';
  Object.assign(game, { phase: 'theme', theme: null, question: null, shield: false, result: null });
  // Une montée en cours continue avec la question suivante.
  if (crossing) return true;
  game.bridge = null;
  const next = reachedBridge(game);
  if (next) {
    next.offered = true;
    game.bridge = { from: next.from, to: next.to };
    game.phase = 'bridge';
  }
  return true;
}
