// Navigation entre les écrans, parties en cours et liaison entre les téléphones.
import { h } from './dom.js';
import * as Solo from './engine.js';
import * as Quiz from './quiz.js';
import { questions, themes, unlock, unlockStored } from './database.js';
import { gameView } from './game-view.js';
import { quizView, tick } from './quiz-view.js';
import { helpButton } from './ui.js';
import { newCode, openRoom, joinRoom, qrDataUrl } from './net.js';

const root = document.getElementById('app');
const SOLO_KEY = 'qpp.solo';
const QUIZ_KEY = 'qpp.quiz';
const BEST_KEY = 'qpp.best';
const NAME_KEY = 'qpp.name';
const NAME_LENGTH = 16;
const RETRIES = 10;
const RETRY_DELAY = 3000;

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
let solo = null;
let host = null; // maître du jeu : { code, quiz, me, seats: Map(pid -> { id, link }), room, status, url, qr, timer }
let client = null; // invité : { code, pid, name, joined, view, you, link, lost, retries }
let wakeLock = null;
let pick = null; // choix sélectionné, pas encore validé
let timeEnd = 0; // fin du compte à rebours sur cet appareil

function render() {
  const active = document.activeElement;
  const typing = active?.tagName === 'INPUT' && { label: active.ariaLabel, value: active.value, caret: active.selectionStart };
  const screens = { home, name: nameScreen, solo: soloScreen, host: hostScreen, client: clientScreen };
  root.replaceChildren(...[screens[screen]()].flat(Infinity).filter(Boolean));
  if (typing) {
    const input = [...root.querySelectorAll('input')].find((i) => i.ariaLabel === typing.label);
    if (input) input.value = typing.value;
    input?.focus();
    input?.setSelectionRange(typing.caret, typing.caret);
  }
  tick(timeEnd);
}

setInterval(() => tick(timeEnd), 200);

const backBar = () => h('header', { className: 'bar' },
  h('button', { className: 'quiet', onclick: goHome }, '‹ Accueil'),
  helpButton('quiz'));

const message = (...children) => [backBar(), h('section', { className: 'card center' }, ...children)];

function goHome() {
  const others = host && host.quiz.players.length > 1 && host.quiz.phase !== 'over';
  if (others && !confirm('Quitter ? Les joueurs seront déconnectés.')) return;
  const closing = host;
  host = null;
  clearTimeout(closing?.timer);
  closing?.room?.close();
  client?.link?.close();
  wakeLock?.release();
  wakeLock = null;
  client = null;
  solo = null;
  pick = null;
  history.replaceState(null, '', location.pathname);
  screen = 'home';
  render();
  if (cards !== 'ok') loadCards();
}

function loadCards() {
  unlockStored().then((state) => {
    cards = state;
    if (screen === 'home') render();
  });
}

// Partie de quiz sauvegardée qui vaut d'être reprise : commencée, ou déjà rejointe par des joueurs.
function pendingQuiz() {
  const saved = read(QUIZ_KEY);
  const phase = saved?.quiz.phase;
  return ['question', 'reveal'].includes(phase) || (phase === 'lobby' && saved.seats.length) ? saved : null;
}

// ---------------------------------------------------------------- Accueil

function home() {
  const savedSolo = read(SOLO_KEY);
  const best = read(BEST_KEY);
  const open = cards === 'ok';
  const codeInput = h('input', { placeholder: 'CODE', maxLength: 5, ariaLabel: 'Code de la partie', autocomplete: 'off' });
  return [
    h('div', { className: 'hero' },
      h('div', { className: 'bar' }, h('div', { className: 'lens' }), helpButton()),
      h('h1', {}, 'La Pellicule')),
    !open && cards !== 'loading' && unlockForm(),
    open && savedSolo && savedSolo.phase !== 'over' && h('button', { className: 'primary', onclick: () => openSolo(savedSolo) }, 'Reprendre le solo'),
    open && pendingQuiz() && h('button', { className: 'primary', onclick: resumeQuiz }, 'Reprendre le quiz'),
    open && h('button', { className: 'mode', onclick: newSolo },
      h('strong', {}, 'Solo'),
      h('span', {}, 'Le jeu de l’oie, en un minimum de questions'),
      best && h('span', { className: 'record' }, `Record : ${best} questions`)),
    open && h('button', { className: 'mode', onclick: () => ((screen = 'name'), render()) },
      h('strong', {}, 'Quiz'),
      h('span', {}, 'Les mêmes questions pour tous, seul ou à plusieurs')),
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

function nameForm(value, action, onName) {
  const input = h('input', { value, placeholder: 'Ton prénom', maxLength: NAME_LENGTH, ariaLabel: 'Ton prénom' });
  return h('form', {
    className: 'card',
    onsubmit: (event) => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) return input.focus();
      write(NAME_KEY, name);
      onName(name);
    },
  }, input, h('button', { className: 'primary' }, action));
}

// ---------------------------------------------------------------- Solo

function openSolo(game) {
  solo = game;
  screen = 'solo';
  render();
}

function newSolo() {
  const saved = read(SOLO_KEY);
  if (saved && saved.phase !== 'over' && saved.asked && !confirm('Abandonner la partie en cours ?')) return;
  const game = Solo.createGame({ themes });
  write(SOLO_KEY, game);
  openSolo(game);
}

function playSolo(action) {
  const { phase } = solo;
  const done = {
    theme: () => Solo.chooseTheme(solo, action.theme, questions),
    joker: () => Solo.playJoker(solo, action.joker, questions),
    answer: () => Solo.answer(solo, action.choice),
    bonus: () => Solo.chooseBonus(solo, action.kind),
    bridge: () => Solo.chooseBridge(solo, action.take),
    next: () => Solo.nextTurn(solo),
  }[action.type]();
  if (!done) return;
  if (phase !== 'over' && solo.phase === 'over') {
    solo.best = read(BEST_KEY); // record avant cette partie
    write(BEST_KEY, Math.min(solo.best || Infinity, solo.asked));
  }
  write(SOLO_KEY, solo);
  render();
  if (action.type === 'next' || action.type === 'theme') window.scrollTo({ top: 0 });
}

const soloScreen = () => gameView(solo, { send: playSolo, quit: goHome, replay: newSolo });

// ---------------------------------------------------------------- Quiz : maître du jeu

function nameScreen() {
  return [backBar(), h('h2', {}, 'Quiz'), nameForm(read(NAME_KEY) || '', 'Créer la partie', createQuiz)];
}

function createQuiz(name) {
  if (pendingQuiz() && !confirm('Abandonner le quiz en cours ?')) return;
  const quiz = Quiz.createQuiz();
  const me = Quiz.addPlayer(quiz, name).id;
  host = { code: newCode(), quiz, me, seats: new Map() };
  openHost();
}

function resumeQuiz() {
  const saved = read(QUIZ_KEY);
  host = { ...saved, seats: new Map(saved.seats.map(([pid, id]) => [pid, { id, link: null }])) };
  openHost();
}

function openHost() {
  pick = null;
  screen = 'host';
  scheduleEnd();
  render();
  connectHost();
  keepAwake();
}

// L'écran du maître du jeu porte la partie : il reste allumé quand le navigateur le permet.
async function keepAwake() {
  wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);
}

const onlineIds = () => new Set([host.me, ...[...host.seats.values()].filter((s) => s.link).map((s) => s.id)]);

// Coupe la question au bout du temps.
function scheduleEnd() {
  clearTimeout(host.timer);
  if (host.quiz.phase !== 'question') return;
  timeEnd = host.quiz.deadline;
  const current = host;
  current.timer = setTimeout(() => {
    if (host === current && Quiz.reveal(current.quiz)) sync();
  }, Math.max(0, current.quiz.deadline - Date.now()));
}

function sync() {
  // La question se termine dès que tous les joueurs présents ont validé.
  if (host.quiz.phase === 'question' && Quiz.allAnswered(host.quiz, onlineIds())) Quiz.reveal(host.quiz);
  if (host.quiz.phase !== 'question') clearTimeout(host.timer);
  const { code, quiz, me, seats } = host;
  write(QUIZ_KEY, { code, quiz, me, seats: [...seats].map(([pid, seat]) => [pid, seat.id]) });
  const view = Quiz.publicView(quiz, onlineIds());
  for (const seat of seats.values()) seat.link?.send({ type: 'state', view, you: seat.id });
  render();
}

function advance(step) {
  if (step === 'next' && Quiz.nextQuestion(host.quiz, questions)) {
    pick = null;
    scheduleEnd();
  }
  if (step === 'finish') Quiz.finish(host.quiz);
  if (step === 'restart') Quiz.restart(host.quiz);
  sync();
  window.scrollTo({ top: 0 });
}

async function connectHost() {
  const current = host;
  current.status = 'loading';
  try {
    const room = await openRoom(current.code, {
      onMessage: (link, data) => host === current && onPlayerMessage(link, data),
      onLeave: (link) => {
        if (host !== current) return;
        for (const seat of current.seats.values()) if (seat.link === link) seat.link = null;
        sync();
      },
      onStatus: (status) => {
        // « peer-unavailable » ne concerne qu'un téléphone : le salon reste ouvert.
        if (host !== current || status === 'peer-unavailable') return;
        current.status = status;
        render();
        // Après un rechargement, le serveur retient l'ancien code quelques secondes.
        if (status === 'unavailable-id') setTimeout(() => host === current && retryHost(), RETRY_DELAY);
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

function onPlayerMessage(link, data) {
  if (typeof data?.pid === 'string' && data.type === 'hello') {
    const name = String(data.name || '').trim().slice(0, NAME_LENGTH);
    if (!name) return;
    let seat = host.seats.get(data.pid);
    if (!seat) {
      seat = { id: Quiz.addPlayer(host.quiz, name).id };
      host.seats.set(data.pid, seat);
    }
    seat.link = link;
    host.quiz.players[seat.id].name = name;
    sync();
  } else if (data?.type === 'answer') {
    const seat = [...host.seats.values()].find((s) => s.link === link);
    // Une réponse partie trop tard ne compte pas pour la question suivante.
    if (seat && data.number === host.quiz.number && Quiz.submit(host.quiz, seat.id, data.choice)) sync();
  }
}

function invitation() {
  const ready = host.status === 'ready' && host.qr;
  const failed = !['ready', 'loading'].includes(host.status);
  return [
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
    failed && h('p', { className: 'error' }, 'Invitation impossible : connexion indisponible'),
    failed && h('button', { onclick: retryHost }, 'Réessayer'),
  ];
}

const playerChips = (view) => h('div', { className: 'scores' }, view.players.map((p) =>
  h('span', { className: `score${p.online ? '' : ' offline'}` }, p.name)));

function hostScreen() {
  const view = Quiz.publicView(host.quiz, onlineIds());
  if (view.phase === 'lobby') {
    return [
      backBar(),
      h('section', { className: 'card center' }, invitation()),
      h('section', { className: 'card' }, h('h2', {}, `Joueurs (${view.players.length})`), playerChips(view)),
      h('button', { className: 'primary', onclick: () => advance('next') }, 'Commencer'),
    ];
  }
  return [
    quizView(view, {
      me: host.me,
      pick,
      setPick: (choice) => {
        pick = choice;
        render();
      },
      validate: () => Quiz.submit(host.quiz, host.me, pick) && sync(),
      next: () => advance('next'),
      finish: () => advance('finish'),
      replay: () => advance('restart'),
      quit: goHome,
    }),
    !['ready', 'loading'].includes(host.status) && h('button', { className: 'quiet error', onclick: retryHost }, 'Téléphones déconnectés · réessayer'),
    h('details', {
      className: 'card center',
      open: host.showInvite,
      ontoggle: (event) => (host.showInvite = event.target.open),
    }, h('summary', {}, `Inviter · code ${host.code}`), invitation()),
  ];
}

// ---------------------------------------------------------------- Quiz : invité

function playerId() {
  let pid = read('qpp.pid');
  if (!pid) {
    pid = crypto.randomUUID();
    write('qpp.pid', pid);
  }
  return pid;
}

function startClient(code) {
  const name = read(NAME_KEY) || '';
  // Un joueur déjà connu retrouve sa place avec son prénom.
  client = { code, pid: playerId(), name, joined: Boolean(name), view: null, you: null, lost: false, retries: 0 };
  history.replaceState(null, '', `${location.pathname}?room=${code}`);
  screen = 'client';
  render();
  connectClient();
}

const hello = () => client.joined && client.link?.send({ type: 'hello', pid: client.pid, name: client.name });

// La liaison tombe quand le téléphone du maître du jeu se verrouille ou recharge : plusieurs essais suivent.
function onClientLost(current) {
  if (client !== current) return;
  current.lost = true;
  render();
  if (current.joined && current.retries < RETRIES) {
    current.retries += 1;
    setTimeout(() => client === current && current.lost && connectClient(), RETRY_DELAY);
  }
}

async function connectClient() {
  const current = client;
  current.link?.close();
  current.link = null;
  try {
    const link = await joinRoom(current.code, {
      onOpen: () => {
        if (client !== current) return;
        current.lost = false;
        current.retries = 0;
        hello();
        render();
      },
      onMessage: (data) => {
        if (client !== current || data?.type !== 'state') return;
        if (data.view.number !== current.view?.number) {
          pick = null;
          window.scrollTo({ top: 0 });
        }
        current.view = data.view;
        current.you = data.you;
        if (data.view.phase === 'question') timeEnd = Date.now() + data.view.remaining;
        render();
      },
      onLost: () => onClientLost(current),
    });
    if (client !== current) return link.close();
    current.link = link;
  } catch {
    onClientLost(current);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  // Le navigateur relâche le verrou d'écran dès que la page est masquée.
  if (host) keepAwake();
  if (client?.lost) connectClient();
});

function clientScreen() {
  const { view, you } = client;
  if (client.lost) {
    return message(h('h2', {}, 'Partie introuvable ou déconnectée'), h('button', {
      className: 'primary',
      onclick: () => {
        connectClient();
        render();
      },
    }, 'Reconnecter'));
  }
  if (!client.joined) {
    return [backBar(), nameForm(client.name, 'Rejoindre', (name) => {
      Object.assign(client, { name, joined: true });
      hello();
      render();
    })];
  }
  if (!view) return message(h('h2', {}, 'Connexion…'));
  if (view.phase === 'lobby') return message(h('h2', {}, 'La partie va commencer'), playerChips(view));
  return quizView(view, {
    me: you,
    pick,
    setPick: (choice) => {
      pick = choice;
      render();
    },
    validate: () => client.link?.send({ type: 'answer', number: view.number, choice: pick }),
    quit: goHome,
  });
}

// ---------------------------------------------------------------- Démarrage

const room = new URLSearchParams(location.search).get('room');
if (room) {
  startClient(room.toUpperCase().slice(0, 5));
} else {
  render();
  // Les invités n'ont pas besoin des cartes : seul l'appareil du maître du jeu les déchiffre.
  loadCards();
}
