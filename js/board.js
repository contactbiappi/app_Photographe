// Le plateau du jeu de l'oie : un chemin qui serpente, ses cases, ses passages d'échelle et le pion.
const PAWN_COLOR = '#ffb347';
// Une couleur par échelle, commune à son pied et à son sommet.
const LADDER_COLORS = ['#ff8a3d', '#e36bd0'];

const COLUMNS = 5;
const STEP_X = 76;
const STEP_Y = 64;
const LEFT = 52;
const TOP = 30;
const HALF = 21;
const RIGHT = LEFT + (COLUMNS - 1) * STEP_X;
const WIDTH = RIGHT + LEFT;
const HOP_MS = 170;
// Au-delà de cette distance, le pion vient d'une échelle : il la monte en ligne droite.
const LONGEST_WALK = 6;

// Case du pion au dernier affichage de chaque partie, pour le faire avancer case par case.
const previous = new WeakMap();

function cellPosition(n) {
  const row = Math.floor(n / COLUMNS);
  const column = row % 2 ? COLUMNS - 1 - (n % COLUMNS) : n % COLUMNS;
  return { x: LEFT + column * STEP_X, y: TOP + row * STEP_Y };
}

function svg(tag, attributes = {}, ...children) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.append(...children.flat().filter((child) => child !== null && child !== false && child !== undefined));
  return element;
}

const label = (x, y, text, className) => svg('text', { x, y, class: className }, text);

// ---------------------------------------------------------------- Décor

// Chemin jusqu'à la case d'arrivée, avec un demi-tour arrondi entre deux lignes.
function road(size) {
  const lastRow = Math.floor(size / COLUMNS);
  let d = `M ${LEFT} ${TOP}`;
  for (let row = 0; row < lastRow; row++) {
    const forward = row % 2 === 0;
    const end = forward ? RIGHT : LEFT;
    d += ` H ${end} A ${STEP_Y / 2} ${STEP_Y / 2} 0 0 ${forward ? 1 : 0} ${end} ${TOP + (row + 1) * STEP_Y}`;
  }
  return `${d} H ${cellPosition(size).x}`;
}

// Flèches des virages, pour lire le sens du parcours.
function turns(size) {
  return Array.from({ length: Math.floor(size / COLUMNS) }, (_, row) => {
    const forward = row % 2 === 0;
    const x = forward ? RIGHT + STEP_Y / 2 : LEFT - STEP_Y / 2;
    return label(x, TOP + row * STEP_Y + STEP_Y / 2, '⌄', 'turn');
  });
}

// L'échelle n'est tracée, derrière les cases, que lorsqu'elle est proposée ou en cours de montée.
function climbLine(game) {
  if (!game.bridge) return null;
  const a = cellPosition(game.bridge.from);
  const b = cellPosition(game.bridge.to);
  return svg('line', { class: 'climb', x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: ladderColor(game, game.bridge.from) });
}

const ladderColor = (game, from) => LADDER_COLORS[game.bridges.findIndex((l) => l.from === from) % LADDER_COLORS.length];

function tile(n, game) {
  const { x, y } = cellPosition(n);
  const goal = n === game.size;
  const foot = game.bridges.find((l) => l.from === n);
  const ladder = foot || game.bridges.find((l) => l.to === n);
  // Une échelle déjà proposée reste visible, estompée.
  const spent = ladder?.offered && game.bridge?.from !== ladder.from;
  const half = goal || n === 0 ? HALF + 3 : HALF;
  const classes = ['tile', n < game.pawns[0].pos && 'done', n === 0 && 'start', goal && 'goal', ladder && 'ladder', spent && 'used'];
  const rect = svg('rect', { x: x - half, y: y - half, width: half * 2, height: half * 2, rx: 12 });
  if (ladder) rect.style.fill = ladderColor(game, ladder.from);
  return svg('g', { class: classes.filter(Boolean).join(' ') },
    rect,
    label(x, y, goal ? '🏆' : n === 0 ? '📷' : String(n), goal || n === 0 ? 'icon' : 'number'),
    foot && label(x, y + HALF + 9, `🪜 vers ${foot.to}`, `hint${spent ? ' used' : ''}`));
}

// ---------------------------------------------------------------- Pion

function token(game) {
  const player = game.pawns[0];
  const place = (n) => {
    const { x, y } = cellPosition(n);
    return `translate(${x}px, ${y}px)`;
  };
  const element = svg('g', { class: 'token' },
    svg('circle', { r: 16, fill: PAWN_COLOR }),
    label(0, 0, player.name.trim().charAt(0).toUpperCase(), 'initial'));
  element.style.transform = place(player.pos);

  const start = previous.get(game);
  if (start !== undefined && start !== player.pos) {
    const direction = Math.sign(player.pos - start);
    const climbed = player.pos - start > LONGEST_WALK;
    const path = climbed ? [start, player.pos] : [];
    if (!climbed) for (let n = start; n !== player.pos + direction; n += direction) path.push(n);
    const duration = climbed ? 800 : HOP_MS * (path.length - 1);
    requestAnimationFrame(() => element.animate(path.map((n) => ({ transform: place(n) })), { duration, easing: 'ease-in-out' }));
  }
  return element;
}

// ---------------------------------------------------------------- Assemblage

export function board(game) {
  const rows = Math.floor(game.size / COLUMNS) + 1;
  const d = road(game.size);
  const element = svg('svg', {
    class: 'board',
    viewBox: `0 0 ${WIDTH} ${TOP * 2 + (rows - 1) * STEP_Y}`,
    role: 'img',
    'aria-label': `Plateau, case ${game.pawns[0].pos} sur ${game.size}`,
  },
  svg('path', { d, class: 'road' }),
  turns(game.size),
  climbLine(game),
  Array.from({ length: game.size + 1 }, (_, n) => tile(n, game)),
  token(game));

  previous.set(game, game.pawns[0].pos);
  return element;
}
