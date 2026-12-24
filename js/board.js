// Le plateau du jeu de l'oie : un chemin qui serpente, ses cases, ses échelles et le pion.
const PAWN_COLOR = '#ffb347';
const TILE_COLORS = ['#f6d39a', '#a9dcf5', '#b9ebcf', '#d9c8fb', '#f9bcbc'];

const COLUMNS = 5;
const STEP_X = 62;
const STEP_Y = 68;
const LEFT = 56;
const TOP = 34;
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

function ladder({ from, to }, active) {
  const a = cellPosition(from);
  const b = cellPosition(to);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  const rungs = [];
  for (let x = 24; x < length - 16; x += 13) rungs.push(svg('line', { x1: x, y1: -8, x2: x, y2: 8 }));
  return svg('g', { class: `ladder${active ? ' active' : ''}`, transform: `translate(${a.x} ${a.y}) rotate(${angle})` },
    rungs,
    svg('line', { x1: 16, y1: -9, x2: length - 16, y2: -9 }),
    svg('line', { x1: 16, y1: 9, x2: length - 16, y2: 9 }));
}

function tile(n, game, ladders) {
  const { x, y } = cellPosition(n);
  const goal = n === game.size;
  const special = ladders.some((l) => l.from === n) ? ' foot' : ladders.some((l) => l.to === n) ? ' top' : '';
  const half = goal || n === 0 ? 22 : 18;
  const rect = svg('rect', { x: x - half, y: y - half, width: half * 2, height: half * 2, rx: 11 });
  if (!goal && n) rect.setAttribute('fill', TILE_COLORS[n % TILE_COLORS.length]);
  return svg('g', { class: `tile${special}${goal ? ' goal' : ''}${n === 0 ? ' start' : ''}` },
    rect,
    label(x, y, goal ? '🏆' : n === 0 ? '📷' : String(n), goal || n === 0 ? 'icon' : 'number'));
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
  const ladders = game.bridges;
  const element = svg('svg', {
    class: 'board',
    viewBox: `0 0 ${WIDTH} ${TOP * 2 + (rows - 1) * STEP_Y}`,
    role: 'img',
    'aria-label': `Plateau, case ${game.pawns[0].pos} sur ${game.size}`,
  },
  svg('path', { d, class: 'path-edge' }),
  svg('path', { d, class: 'path-fill' }),
  svg('path', { d, class: 'path-dots' }),
  Array.from({ length: game.size + 1 }, (_, n) => tile(n, game, ladders)),
  ladders.map((l) => ladder(l, game.bridge?.from === l.from)),
  token(game));

  previous.set(game, game.pawns[0].pos);
  return element;
}
