// Règles du jeu, sans aucun accès au DOM : utilisées par l'interface et par les tests.

export const BOARD_SIZE = 30;
export const FILMS = { facile: 36, normal: 24, expert: 15 };
export const BONUS_CELLS = 3;
export const PHILIPPE_REWARD = 2;
const STREAK_FOR_BONUS = 3;
export const BRIDGE_QUESTIONS = 2;
// Passerelles du solo : [entrée, sortie]. La sortie précède toujours l'entrée suivante.
export const BRIDGES = [[2, 14], [16, 27]];

// ---------------------------------------------------------------- Création

export function createGame({ mode, names, film = 'normal', themes, size = BOARD_SIZE }) {
  // En mode « mind », le premier pion est celui de Philippe : il ne mise pas et n'a pas de joker.
  return {
    mode,
    size,
    themes: [...themes],
    poses: mode === 'solo' ? FILMS[film] : null,
    pawns: names.map((name, i) => ({
      id: i,
      name,
      pos: 0,
      streak: 0,
      streakTheme: null,
      closed: [],
      jokers: { shield: 1, swap: 1 },
    })),
    turn: mode === 'mind' ? 1 : 0,
    phase: 'theme',
    used: [],
    draw: 0,
    theme: null,
    question: null,
    stake: null,
    shield: false,
    secret: null,
    guesses: {},
    result: null,
    winners: [],
    bridges: mode === 'solo' ? BRIDGES.map(([from, to]) => ({ from, to, offered: false })) : [],
    bridge: null, // passerelle proposée ou en cours de traversée
  };
}

export const currentPawn = (game) => game.pawns[game.turn];

export function openThemes(game, pawn = currentPawn(game)) {
  return game.themes.filter((theme) => !pawn.closed.includes(theme));
}

// ---------------------------------------------------------------- Tirage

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
  game.draw += 1;

  // Les choix sont mélangés à chaque tirage pour que la place de la bonne réponse ne se retienne pas.
  const order = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    id: source.id,
    text: source.text,
    choices: order.map((i) => source.choices[i]),
    answer: order.indexOf(source.answer),
    note: source.note || '',
    image: source.image || null,
  };
}

// ---------------------------------------------------------------- Déroulé d'un tour

// Identifie l'écran sur lequel un joueur a agi : une action partie avant un changement de question est ignorée.
export const stamp = (game) => `${game.draw}:${game.phase}`;

export function chooseTheme(game, theme, bank, rng = Math.random) {
  if (game.phase !== 'theme' || !openThemes(game).includes(theme)) return false;
  if (!bank.some((q) => q.theme === theme)) return false;
  game.theme = theme;
  if (game.mode === 'teams') {
    game.phase = 'stake';
  } else {
    game.question = drawQuestion(game, theme, bank, rng);
    game.phase = game.mode === 'mind' ? 'secret' : 'question';
  }
  return true;
}

export function chooseStake(game, stake, bank, rng = Math.random) {
  if (game.phase !== 'stake' || ![1, 2, 3].includes(stake)) return false;
  game.stake = stake;
  game.question = drawQuestion(game, game.theme, bank, rng);
  game.phase = 'question';
  return true;
}

export function playJoker(game, joker, bank, rng = Math.random) {
  const pawn = currentPawn(game);
  if (game.phase !== 'question' || !pawn.jokers[joker]) return false;
  if (joker === 'shield') {
    // Sur une passerelle, il n'y a pas de série à protéger.
    if (game.shield || game.bridge) return false;
    game.shield = true;
  } else {
    game.question = drawQuestion(game, game.theme, bank, rng);
  }
  pawn.jokers[joker] -= 1;
  return true;
}

function move(game, pawn, cells) {
  pawn.pos = Math.max(0, Math.min(game.size, pawn.pos + cells));
}

export function answer(game, choice) {
  if (game.phase !== 'question' || ![0, 1, 2].includes(choice)) return false;
  const pawn = currentPawn(game);
  const correct = choice === game.question.answer;
  if (game.bridge) return answerOnBridge(game, choice, correct);
  const from = pawn.pos;
  let bonus = false;

  if (correct) {
    pawn.streak = pawn.streakTheme === game.theme ? pawn.streak + 1 : 1;
    pawn.streakTheme = game.theme;
    move(game, pawn, game.mode === 'teams' ? game.stake : pawn.streak);
    // Pas de bonus sur la case d'arrivée : la partie est déjà gagnée.
    bonus = pawn.streak >= STREAK_FOR_BONUS && pawn.pos < game.size;
  } else {
    if (!game.shield) {
      pawn.streak = 0;
      pawn.streakTheme = null;
    }
    if (game.mode === 'teams') move(game, pawn, 1 - game.stake);
  }

  if (game.mode === 'solo') game.poses -= 1;
  game.result = { correct, choice, moves: [{ id: pawn.id, delta: pawn.pos - from }], bonus };
  game.phase = 'reveal';
  return true;
}

// ---------------------------------------------------------------- Passerelles

// La série et le bonus ne bougent pas pendant la traversée : seule la pellicule avance.
function answerOnBridge(game, choice, correct) {
  const pawn = currentPawn(game);
  const from = pawn.pos;
  if (correct) game.bridge.done += 1;
  let status = correct ? 'step' : 'lost';
  if (correct && game.bridge.done === BRIDGE_QUESTIONS) {
    status = 'won';
    move(game, pawn, game.bridge.to - pawn.pos);
  }
  game.poses -= 1;
  game.result = { correct, choice, moves: [{ id: pawn.id, delta: pawn.pos - from }], bonus: false, bridge: status };
  game.phase = 'reveal';
  return true;
}

// Passerelle que le pion vient d'atteindre ou de dépasser, sans en avoir encore eu la proposition.
function reachedBridge(game) {
  const { pos } = currentPawn(game);
  return (game.bridges || []).find((b) => !b.offered && pos >= b.from && pos < b.to);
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
  const pawn = currentPawn(game);
  if (kind === 'cells') {
    const from = pawn.pos;
    move(game, pawn, BONUS_CELLS);
    game.result.moves[0].delta += pawn.pos - from;
  } else if (kind === 'shield' || kind === 'swap') {
    if (pawn.jokers[kind]) return false;
    pawn.jokers[kind] = 1;
  } else {
    return false;
  }
  if (openThemes(game, pawn).length > 1) pawn.closed.push(game.theme);
  pawn.streak = 0;
  pawn.streakTheme = null;
  game.result.bonus = false;
  return true;
}

// ---------------------------------------------------------------- « Dans la tête de Philippe »

export function setSecret(game, choice) {
  if (game.phase !== 'secret' || ![0, 1, 2].includes(choice)) return false;
  game.secret = choice;
  game.phase = 'guess';
  return true;
}

export function setGuess(game, pawnId, choice, stake) {
  const isBettor = pawnId > 0 && pawnId < game.pawns.length;
  if (game.phase !== 'guess' || !isBettor || game.guesses[pawnId]) return false;
  if (![0, 1, 2].includes(choice) || ![1, 2, 3].includes(stake)) return false;
  game.guesses[pawnId] = { choice, stake };
  if (Object.keys(game.guesses).length === game.pawns.length - 1) revealMind(game);
  return true;
}

function revealMind(game) {
  const correct = game.secret === game.question.answer;
  const moves = game.pawns.map((pawn) => {
    const from = pawn.pos;
    const guess = game.guesses[pawn.id];
    if (pawn.id === 0) move(game, pawn, correct ? PHILIPPE_REWARD : 0);
    else move(game, pawn, guess.choice === game.secret ? guess.stake : 1 - guess.stake);
    return { id: pawn.id, delta: pawn.pos - from };
  });
  game.result = { correct, choice: game.secret, moves, bonus: false };
  game.phase = 'reveal';
}

// ---------------------------------------------------------------- Fin de tour

export function nextTurn(game) {
  if (game.phase !== 'reveal' || game.result.bonus) return false;
  const arrived = game.pawns.filter((pawn) => pawn.pos >= game.size);
  if (arrived.length || game.poses === 0) {
    game.winners = arrived.map((pawn) => pawn.id);
    game.phase = 'over';
    return true;
  }
  const crossing = game.result.bridge === 'step';
  if (game.mode === 'teams') game.turn = (game.turn + 1) % game.pawns.length;
  // En mode « mind », le choix du thème tourne entre les équipes, sans Philippe.
  if (game.mode === 'mind') game.turn = (game.turn % (game.pawns.length - 1)) + 1;
  Object.assign(game, {
    phase: 'theme',
    theme: null,
    question: null,
    stake: null,
    shield: false,
    secret: null,
    guesses: {},
    result: null,
  });
  // Une traversée en cours continue avec la question suivante.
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

// ---------------------------------------------------------------- Vue diffusée aux téléphones

// La bonne réponse et les choix secrets ne quittent pas l'appareil de l'hôte avant la révélation.
export function publicView(game) {
  const revealed = game.phase === 'reveal' || game.phase === 'over';
  const { used, secret, guesses, question, ...rest } = game;
  return {
    ...structuredClone(rest),
    question: question && {
      text: question.text,
      choices: question.choices,
      answer: revealed ? question.answer : null,
      note: revealed ? question.note : '',
      // Le crédit d'une photo peut nommer la réponse : il attend la révélation.
      image: question.image && { url: question.image.url, credit: revealed ? `${question.image.credit} · ${question.image.licence}` : '' },
    },
    secret: revealed ? secret : null,
    guesses: revealed ? structuredClone(guesses) : {},
    guessed: Object.keys(guesses).map(Number),
  };
}
