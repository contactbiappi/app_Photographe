// Le plateau : une bande de pellicule qui serpente, avec ses cases, ses passerelles et les pions.
export const PAWN_COLORS = ['#ffb347', '#5cc8ff', '#ff7ab6', '#5fd39a', '#b78cff'];

const COLUMNS = 6;
const STEP_X = 50;
const STEP_Y = 66;
const LEFT = 56;
const TOP = 30;
const RIGHT = LEFT + (COLUMNS - 1) * STEP_X;
const WIDTH = 360;
const HOP_MS = 170;

// Position des pions au dernier affichage, pour les faire avancer case par case.
let previous = new Map();

export function cellPosition(n) {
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

function road(rows) {
  let d = `M ${LEFT - 14} ${TOP}`;
  for (let row = 0; row < rows; row++) {
    const y = TOP + row * STEP_Y;
    const forward = row % 2 === 0;
    const end = forward ? RIGHT : LEFT;
    if (row === rows - 1) break;
    // Demi-tour arrondi vers la ligne suivante.
    d += ` H ${end} A ${STEP_Y / 2} ${STEP_Y / 2} 0 0 ${forward ? 1 : 0} ${end} ${y + STEP_Y}`;
  }
  return d;
}

function bridge({ from, to }, active) {
  const a = cellPosition(from);
  const b = cellPosition(to);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  const planks = [];
  for (let x = 20; x < length - 14; x += 9) planks.push(svg('line', { x1: x, y1: -9, x2: x, y2: 9 }));
  return svg('g', { class: `bridge${active ? ' active' : ''}`, transform: `translate(${a.x} ${a.y}) rotate(${angle})` },
    svg('rect', { x: 14, y: -9, width: length - 28, height: 18, class: 'deck' }),
    planks,
    svg('line', { x1: 12, y1: -10, x2: length - 12, y2: -10, class: 'rail' }),
    svg('line', { x1: 12, y1: 10, x2: length - 12, y2: 10, class: 'rail' }));
}

// ---------------------------------------------------------------- Pions

function offset(index, count) {
  if (count < 2) return { dx: 0, dy: 0 };
  const angle = (2 * Math.PI * index) / count;
  return { dx: Math.cos(angle) * 9, dy: Math.sin(angle) * 9 };
}

function pawn(player, game) {
  const here = game.pawns.filter((other) => other.pos === player.pos);
  const { dx, dy } = offset(here.indexOf(player), here.length);
  const place = (n) => {
    const { x, y } = cellPosition(n);
    return `translate(${x + dx}px, ${y + dy}px)`;
  };
  const element = svg('g', { class: 'token' },
    svg('circle', { r: here.length > 1 ? 9 : 13, fill: PAWN_COLORS[player.id] }),
    label(0, 0, player.name.trim().charAt(0).toUpperCase(), 'initial'));
  element.style.transform = place(player.pos);

  const start = previous.get(player.id);
  if (start !== undefined && start !== player.pos) {
    const crossed = game.result?.bridge === 'won';
    const direction = Math.sign(player.pos - start);
    const path = crossed ? [start, player.pos] : [];
    if (!crossed) for (let n = start; n !== player.pos + direction; n += direction) path.push(n);
    const duration = crossed ? 700 : HOP_MS * (path.length - 1);
    requestAnimationFrame(() => element.animate(path.map((n) => ({ transform: place(n) })), { duration, easing: 'ease-in-out' }));
  }
  return element;
}

// ---------------------------------------------------------------- Assemblage

export function board(game) {
  const rows = Math.floor(game.size / COLUMNS) + 1;
  const d = road(rows);
  const bridges = game.bridges || [];
  const entrances = new Set(bridges.map((b) => b.from));
  const exits = new Set(bridges.map((b) => b.to));
  const furthest = Math.max(...game.pawns.map((p) => p.pos));

  const cells = [];
  for (let n = 0; n <= game.size; n++) {
    const { x, y } = cellPosition(n);
    const goal = n === game.size;
    const kind = [n < furthest && 'done', entrances.has(n) && 'entrance', exits.has(n) && 'exit', goal && 'goal'].filter(Boolean).join(' ');
    cells.push(svg('g', { class: `spot ${kind}` },
      svg('circle', { cx: x, cy: y, r: goal ? 19 : 15 }),
      label(x, y, goal ? '🏁' : n === 0 ? '📷' : String(n), goal || n === 0 ? 'icon' : 'number')));
  }

  const element = svg('svg', {
    class: 'board',
    viewBox: `0 0 ${WIDTH} ${TOP * 2 + (rows - 1) * STEP_Y}`,
    role: 'img',
    'aria-label': `Plateau. ${game.pawns.map((p) => `${p.name} : case ${p.pos} sur ${game.size}`).join(', ')}`,
  },
  svg('path', { d, class: 'film-edge' }),
  svg('path', { d, class: 'film-holes' }),
  svg('path', { d, class: 'film-band' }),
  bridges.map((b) => bridge(b, game.bridge?.from === b.from)),
  cells,
  game.pawns.map((p) => pawn(p, game)));

  previous = new Map(game.pawns.map((p) => [p.id, p.pos]));
  return element;
}
