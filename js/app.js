// Navigation entre les écrans, partie de l'hôte et connexion des téléphones.
import { h } from './dom.js';
import * as Engine from './engine.js';
import { questions, themes, unlock, unlockStored } from './database.js';
import { gameView, pawnDot, helpButton } from './game-view.js';
import { newCode, openRoom, joinRoom, qrDataUrl } from './net.js';

const root = document.getElementById('app');
const SAVE_KEY = 'qpp.save';
const PHILIPPE = 'Philippe';
const NAME_LENGTH = 16;

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

let screen = 'home';
let cards = 'loading'; // état des cartes : loading, locked, wrong, network ou ok
let setup = null;
let host = null; // { mode, film, phones, teams, code, game, players, room, status, qr }
let client = null; // { code, pid, name, pawn, lobby, view, link, lost }

// État propre à l'écran : pari en cours, rideau levé, rôles repris sur cet appareil (pour toute la partie).
let bet = { choice: null, stake: 1 };
let forced = new Set();
let uncovered = null;

function resetTurnState() {
  bet = { choice: null, stake: 1 };
  uncovered = null;
}

function render() {
  const active = document.activeElement;
  // Une liste ouverte ne se redessine pas : la mise à jour attend qu'elle soit quittée.
  if (active?.tagName === 'SELECT' && root.contains(active)) return active.addEventListener('blur', render, { once: true });
  const typing = active?.tagName === 'INPUT' && { label: active.ariaLabel, caret: active.selectionStart };
  const screens = { home, setup: setupScreen, lobby, game: hostGame, client: clientScreen };
  root.replaceChildren(...[screens[screen]()].flat(Infinity).filter(Boolean));
  if (typing) {
    const input = [...root.querySelectorAll('input')].find((i) => i.ariaLabel === typing.label);
    input?.focus();
    input?.setSelectionRange(typing.caret, typing.caret);
  }
}

const backBar = (mode) => h('header', { className: 'bar' },
  h('button', { className: 'quiet', onclick: goHome }, '‹ Accueil'),
  helpButton(mode));

function goHome() {
  if (host?.phones && host.game && host.game.phase !== 'over' && !confirm('Quitter ? Les téléphones seront déconnectés.')) return;
  host?.room?.close();
  client?.link?.close();
  host = null;
  client = null;
  forced = new Set();
  resetTurnState();
  history.replaceState(null, '', location.pathname);
  screen = 'home';
  render();
  if (cards !== 'ok') unlockStored().then((state) => {
    cards = state;
    if (screen === 'home') render();
  });
}

// ---------------------------------------------------------------- Accueil et réglages

const MODES = {
  solo: ['Solo', 'Atteindre l’arrivée avant la fin de la pellicule'],
  teams: ['Par équipes', 'Choisir sa mise et foncer'],
  mind: ['Dans la tête de Philippe', 'Parier sur sa réponse'],
};

function home() {
  const saved = read(SAVE_KEY);
  const codeInput = h('input', { placeholder: 'CODE', maxLength: 5, ariaLabel: 'Code de la partie', autocomplete: 'off' });
  return [
    h('div', { className: 'hero' },
      h('div', { className: 'bar' }, h('div', { className: 'lens' }), helpButton()),
      h('h1', {}, 'La Pellicule')),
    cards !== 'ok' && cards !== 'loading' && unlockForm(),
    cards === 'ok' && saved?.game && saved.game.phase !== 'over' && h('button', { className: 'primary', onclick: resume }, 'Reprendre la partie'),
    cards === 'ok' && Object.entries(MODES).map(([mode, [title, text]]) =>
      h('button', {
        className: 'mode',
        onclick: () => {
          setup = { mode, film: 'normal', phones: false, teams: ['Flashs', 'Zooms'] };
          screen = 'setup';
          render();
        },
      }, h('strong', {}, title), h('span', {}, text))),
    h('form', {
      className: 'row join',
      onsubmit: (event) => {
        event.preventDefault();
        const code = codeInput.value.trim().toUpperCase();
        if (code.length === 5) startClient(code);
      },
    }, codeInput, h('button', {}, 'Rejoindre')),
  ];
}

function unlockForm() {
  const input = h('input', { type: 'password', placeholder: 'Phrase secrète', ariaLabel: 'Phrase secrète' });
  const error = { wrong: 'Phrase refusée', network: 'Cartes inaccessibles' }[cards];
  return h('form', {
    className: 'card',
    onsubmit: async (event) => {
      event.preventDefault();
      cards = await unlock(input.value);
      render();
    },
  }, input, error && h('p', { className: 'error' }, error), h('button', { className: 'primary' }, 'Déverrouiller'));
}

function segmented(options, current, onPick) {
  return h('div', { className: 'row' }, options.map(([value, label]) =>
    h('button', { className: value === current ? 'selected' : '', onclick: () => onPick(value) }, label)));
}

function setupScreen() {
  const set = (patch) => {
    Object.assign(setup, patch);
    render();
  };
  const [title] = MODES[setup.mode];
  const solo = setup.mode === 'solo';
  return [
    backBar(setup.mode),
    h('h2', {}, title),
    solo && h('section', { className: 'card' },
      h('h2', {}, 'Pellicule'),
      segmented(Object.entries(Engine.FILMS).map(([key, poses]) => [key, `${poses} poses`]), setup.film, (film) => set({ film }))),
    !solo && h('section', { className: 'card' },
      h('h2', {}, 'Équipes'),
      setup.teams.map((name, i) => h('div', { className: 'player' },
        h('input', { value: name, maxLength: NAME_LENGTH, ariaLabel: `Équipe ${i + 1}`, oninput: (e) => (setup.teams[i] = e.target.value) }),
        setup.teams.length > (setup.mode === 'mind' ? 1 : 2) &&
          h('button', { className: 'quiet', ariaLabel: 'Retirer', onclick: () => set({ teams: setup.teams.filter((_, j) => j !== i) }) }, '✕'))),
      setup.teams.length < 4 && h('button', { className: 'quiet', onclick: () => set({ teams: [...setup.teams, `Équipe ${setup.teams.length + 1}`] }) }, '+ Équipe')),
    !solo && h('section', { className: 'card' },
      h('h2', {}, 'Appareils'),
      segmented([[false, 'Un seul'], [true, 'Chacun son téléphone']], setup.phones, (phones) => set({ phones }))),
    h('button', { className: 'primary', onclick: createHost }, setup.phones ? 'Inviter' : 'Jouer'),
  ];
}

// ---------------------------------------------------------------- Hôte

function pawnNames({ mode, teams }) {
  if (mode === 'solo') return [PHILIPPE];
  const names = teams.map((name, i) => name.trim() || `Équipe ${i + 1}`);
  return mode === 'mind' ? [PHILIPPE, ...names] : names;
}

function createHost() {
  const saved = read(SAVE_KEY);
  if (saved?.game && saved.game.phase !== 'over' && !confirm('Abandonner la partie en cours ?')) return;
  host = { ...structuredClone(setup), names: pawnNames(setup), code: null, game: null, players: new Map() };
  if (host.phones) {
    host.code = newCode();
    screen = 'lobby';
    render();
    connectHost();
  } else {
    startGame();
  }
}

function resume() {
  const saved = read(SAVE_KEY);
  host = { ...saved, players: new Map(saved.players.map(([pid, p]) => [pid, { ...p, link: null }])) };
  resetTurnState();
  screen = 'game';
  render();
  if (host.phones) connectHost();
}

function startGame() {
  host.game = Engine.createGame({ mode: host.mode, film: host.film, names: host.names, themes });
  forced = new Set();
  resetTurnState();
  screen = 'game';
  sync();
}

async function connectHost() {
  const current = host;
  current.status = 'loading';
  try {
    const room = await openRoom(current.code, {
      onMessage: (link, message) => host === current && onPlayerMessage(link, message),
      onLeave: (link) => {
        if (host !== current) return;
        for (const player of current.players.values()) if (player.link === link) player.link = null;
        sync();
      },
      onStatus: (status) => {
        if (host !== current) return;
        // « peer-unavailable » ne concerne qu'un téléphone : le salon reste ouvert.
        if (status === 'peer-unavailable') return;
        current.status = status;
        render();
      },
    });
    if (host !== current) return room.close();
    current.room = room;
    current.url = `${location.origin}${location.pathname}?room=${current.code}`;
    current.qr = await qrDataUrl(current.url);
  } catch {
    current.status = 'network';
  }
  if (host === current) render();
}

function retryHost() {
  host.room?.close();
  host.room = null;
  connectHost();
  render();
}

function lobbyMessage(player) {
  return {
    type: 'state',
    lobby: {
      mode: host.mode,
      teams: host.names,
      players: [...host.players.values()].map(({ name, pawn }) => ({ name, pawn })),
    },
    view: host.game && Engine.publicView(host.game),
    pawn: player?.pawn ?? null,
  };
}

function sync() {
  if (host.game) {
    const { mode, film, phones, teams, names, code, game, players } = host;
    write(SAVE_KEY, {
      mode, film, phones, teams, names, code, game,
      players: [...players].map(([pid, { name, pawn }]) => [pid, { name, pawn }]),
    });
  }
  for (const link of host.room?.links || []) {
    const player = [...host.players.values()].find((p) => p.link === link);
    link.send(lobbyMessage(player));
  }
  render();
}

function onPlayerMessage(link, message) {
  if (message?.type === 'hello') {
    const { pid, name, pawn } = message;
    if (typeof pid !== 'string') return;
    const clean = String(name || '').trim().slice(0, NAME_LENGTH);
    if (!clean) return link.send(lobbyMessage(null));
    const known = host.players.get(pid);
    const valid = Number.isInteger(pawn) && pawn >= 0 && pawn < host.names.length;
    // L'équipe attribuée par l'hôte l'emporte sur celle que le téléphone avait retenue.
    // La place de Philippe ne se partage pas : sa réponse doit rester secrète.
    const taken = host.mode === 'mind' && pawn === 0 && hasPhone(0);
    host.players.set(pid, { name: clean, pawn: known?.pawn ?? (valid && !taken ? pawn : null), link });
    sync();
  } else if (message?.type === 'action' && host.game) {
    const player = [...host.players.values()].find((p) => p.link === link);
    const current = message.stamp === Engine.stamp(host.game);
    if (player && current && allowed(player.pawn, message.action)) apply(message.action, false);
  }
}

function allowed(pawn, action) {
  if (pawn === null) return false;
  switch (action?.type) {
    case 'secret': return pawn === 0;
    case 'guess': return action.pawn === pawn;
    case 'next': return true;
    default: return pawn === host.game.turn;
  }
}

function apply(action, local = true) {
  const { game } = host;
  const { phase } = game;
  const done = {
    theme: () => Engine.chooseTheme(game, action.theme, questions),
    stake: () => Engine.chooseStake(game, action.stake, questions),
    joker: () => ['shield', 'swap'].includes(action.joker) && Engine.playJoker(game, action.joker, questions),
    answer: () => Engine.answer(game, action.choice),
    bonus: () => Engine.chooseBonus(game, action.kind),
    bridge: () => Engine.chooseBridge(game, action.take === true),
    secret: () => Engine.setSecret(game, action.choice),
    guess: () => Engine.setGuess(game, action.pawn, action.choice, action.stake),
    next: () => Engine.nextTurn(game),
  }[action.type]?.();
  if (!done) return;
  if (local || game.phase !== phase || action.pawn === uncovered) resetTurnState();
  sync();
  if (action.type === 'next' || action.type === 'theme') window.scrollTo({ top: 0, behavior: 'smooth' });
}

const hasPhone = (pawnId) => [...host.players.values()].some((p) => p.pawn === pawnId && p.link);

function playerList() {
  return [...host.players.values()].map((player) => h('div', { className: 'player' },
    h('span', {}, player.name),
    h('select', {
      ariaLabel: `Équipe de ${player.name}`,
      onchange: (event) => {
        player.pawn = event.target.value === '' ? null : Number(event.target.value);
        event.target.blur();
        sync();
      },
    },
    h('option', { value: '', selected: player.pawn === null }, 'Sans équipe'),
    host.names.map((name, i) => h('option', { value: String(i), selected: player.pawn === i }, name)))));
}

function hostGame() {
  const view = Engine.publicView(host.game);
  const ui = {
    controls: (pawnId) => !host.phones || forced.has(pawnId) || !hasPhone(pawnId),
    force: (pawnId) => () => {
      forced.add(pawnId);
      render();
    },
    takeOver: (pawnId) => h('button', { className: 'quiet', onclick: ui.force(pawnId) },
      `${view.pawns[pawnId].name} joue sur téléphone · jouer ici`),
    // Sur un écran partagé, les choix secrets se font derrière un rideau.
    cover: (pawn, content) => (uncovered === pawn.id ? content() : h('section', { className: 'card center' },
      pawnDot(pawn),
      h('h2', {}, `Au tour de ${pawn.name}`),
      h('button', {
        className: 'primary',
        onclick: () => {
          uncovered = pawn.id;
          render();
        },
      }, 'Voir'))),
    send: apply,
    bet,
    setBet: (patch) => {
      Object.assign(bet, patch);
      render();
    },
    quit: goHome,
    replay: startGame,
  };
  const roomError = host.phones && host.status && !['ready', 'loading'].includes(host.status);
  return [
    gameView(view, ui),
    roomError && h('button', { className: 'quiet error', onclick: retryHost }, 'Téléphones déconnectés · réessayer'),
    host.phones && h('details', {
      className: 'card',
      open: host.showPlayers,
      ontoggle: (event) => (host.showPlayers = event.target.open),
    }, h('summary', {}, `Joueurs · code ${host.code}`), playerList()),
  ];
}

function lobby() {
  const players = playerList();
  const failed = !['ready', 'loading'].includes(host.status);
  const ready = host.status === 'ready' && host.qr;
  return [
    backBar(host.mode),
    h('section', { className: 'card center' },
      ready && h('img', { className: 'qr', src: host.qr, alt: 'QR code pour rejoindre la partie' }),
      h('div', { className: 'code' }, host.code),
      ready && h('button', {
        onclick: async (event) => {
          const button = event.currentTarget;
          await navigator.clipboard.writeText(host.url);
          button.textContent = 'Lien copié';
        },
      }, 'Copier le lien'),
      host.status === 'loading' && h('p', { className: 'soft' }, 'Ouverture…'),
      failed && h('p', { className: 'error' }, 'Connexion impossible'),
      failed && h('button', { onclick: retryHost }, 'Réessayer')),
    h('section', { className: 'card' },
      h('h2', {}, 'Joueurs'),
      !players.length && h('p', { className: 'soft' }, 'En attente…'),
      players),
    h('button', { className: 'primary', onclick: startGame }, 'Commencer'),
  ];
}

// ---------------------------------------------------------------- Téléphone

function playerId() {
  let pid = read('qpp.pid');
  if (!pid) {
    pid = crypto.randomUUID();
    write('qpp.pid', pid);
  }
  return pid;
}

function startClient(code) {
  client?.link?.close();
  const name = read('qpp.name') || '';
  // Un joueur déjà connu retrouve sa place avec son prénom.
  client = { code, pid: playerId(), name, joined: Boolean(name), pawn: null, lobby: null, view: null, lost: false };
  history.replaceState(null, '', `${location.pathname}?room=${code}`);
  screen = 'client';
  render();
  connectClient();
}

const hello = () => client.link?.send({ type: 'hello', pid: client.pid, name: client.joined ? client.name : '', pawn: client.pawn });

async function connectClient() {
  const current = client;
  current.lost = false;
  try {
    const link = await joinRoom(current.code, {
      onOpen: () => client === current && hello(),
      onMessage: (message) => {
        if (client !== current || message?.type !== 'state') return;
        if (message.view?.phase !== current.view?.phase) resetTurnState();
        const shown = (lobby, pawn) => JSON.stringify([lobby.teams, lobby.players.some((p) => p.pawn === 0), pawn]);
        const same = current.lobby && message.pawn === null && shown(current.lobby, current.pawn) === shown(message.lobby, null);
        current.lobby = message.lobby;
        current.view = message.view;
        current.pawn = message.pawn;
        if (!same) render();
      },
      onLost: () => {
        if (client !== current) return;
        current.lost = true;
        render();
      },
    });
    if (client !== current) return link.close();
    current.link = link;
  } catch {
    current.lost = true;
    render();
  }
}

function clientScreen() {
  const { lobby: state, view, pawn, lost } = client;
  if (lost) {
    return [backBar(), h('section', { className: 'card center' },
      h('h2', {}, 'Partie introuvable ou déconnectée'),
      h('button', {
        className: 'primary',
        onclick: () => {
          connectClient();
          render();
        },
      }, 'Reconnecter'))];
  }
  if (!state) return [backBar(), h('section', { className: 'card center' }, h('h2', {}, 'Connexion…'))];

  if (pawn === null) {
    const input = h('input', { value: client.name, placeholder: 'Ton prénom', maxLength: NAME_LENGTH, ariaLabel: 'Ton prénom', oninput: (e) => (client.name = e.target.value) });
    return [backBar(state.mode), h('section', { className: 'card' },
      input,
      h('h2', {}, 'Ton équipe'),
      state.teams.map((name, i) => h('button', {
        disabled: i === 0 && state.mode === 'mind' && state.players.some((p) => p.pawn === 0),
        onclick: () => {
          if (!client.name.trim()) return input.focus();
          write('qpp.name', client.name.trim());
          client.joined = true;
          client.pawn = i;
          hello();
        },
      }, name)))];
  }
  if (!view) {
    return [backBar(state.mode), h('section', { className: 'card center' },
      h('h2', {}, state.teams[pawn]),
      h('p', { className: 'soft' }, state.players.filter((p) => p.pawn === pawn).map((p) => p.name).join(', ')),
      h('p', {}, 'La partie va commencer'))];
  }
  return gameView(view, {
    controls: (id) => id === pawn,
    force: () => null,
    takeOver: (id) => h('p', { className: 'soft center' }, `Au tour de ${view.pawns[id].name}`),
    cover: (_, content) => content(),
    send: (action) => client.link?.send({ type: 'action', action, stamp: Engine.stamp(view) }),
    bet,
    setBet: (patch) => {
      Object.assign(bet, patch);
      render();
    },
    identity: `${client.name} · ${view.pawns[pawn].name}`,
  });
}

// ---------------------------------------------------------------- Démarrage

const room = new URLSearchParams(location.search).get('room');
if (room) {
  startClient(room.toUpperCase().slice(0, 5));
} else {
  render();
  // Les téléphones invités n'ont pas besoin des cartes : seul l'appareil qui héberge les déchiffre.
  unlockStored().then((state) => {
    cards = state;
    if (screen === 'home') render();
  });
}
