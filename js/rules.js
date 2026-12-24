// La notice : une fiche par mode, ouverte depuis l'accueil et depuis chaque partie.
import { h } from './dom.js';
import { FILMS, BONUS_CELLS, BOARD_SIZE, BRIDGE_QUESTIONS, PHILIPPE_REWARD } from './engine.js';

const JOKERS = [
  'Trépied : activé avant de répondre, il conserve la série en cas d’erreur.',
  'Autre question : remplace la question par une autre du même thème.',
  'Un de chaque par partie.',
];

const RULES = {
  solo: ['Solo', [
    ['But', [`Atteindre la case ${BOARD_SIZE} avant la fin de la pellicule (${Object.values(FILMS).reverse().join(', ')} poses). Une question coûte une pose.`]],
    ['Avancer', [
      'Choisir un thème puis répondre.',
      'Bonnes réponses d’affilée dans le même thème : 1, 2 puis 3 cases.',
      'Erreur ou changement de thème : la série repart de zéro.',
    ]],
    ['Série de 3', [`Au choix : ${BONUS_CELLS} cases ou un joker déjà utilisé. Le thème se ferme ensuite, sauf s’il est le dernier ouvert.`]],
    ['Passerelles', [
      'Proposée dès que le pion atteint ou dépasse son entrée. Une seule proposition par passerelle.',
      `${BRIDGE_QUESTIONS} bonnes réponses de suite : le pion va à la sortie. Une erreur : il reste en place.`,
      'Chaque question coûte une pose. La série ne change pas. Le Trépied est sans effet.',
    ]],
    ['Jokers', JOKERS],
  ]],
  teams: ['Par équipes', [
    ['But', [`Atteindre la case ${BOARD_SIZE} en premier.`]],
    ['Un tour', ['Choisir un thème, puis une mise avant de voir la question.']],
    ['Mise', ['Bonne réponse : avance de 1, 2 ou 3 cases selon la mise.', 'Erreur : recul de la mise moins 1 (0, 1 ou 2 cases).']],
    ['Série de 3', [`3 bonnes réponses d’affilée de l’équipe dans un même thème : ${BONUS_CELLS} cases ou un joker déjà utilisé. Le thème se ferme pour elle, sauf s’il est le dernier ouvert.`]],
    ['Jokers', [...JOKERS.slice(0, 2), 'Un de chaque par équipe. Le Trépied n’empêche pas de reculer.']],
  ]],
  mind: ['Dans la tête de Philippe', [
    ['But', [`Atteindre la case ${BOARD_SIZE} en premier.`]],
    ['Un tour', [
      'Une équipe choisit le thème, chacune à son tour.',
      'Philippe répond en secret.',
      'Chaque équipe parie sur la réponse qu’il a choisie, avec une mise de 1 à 3.',
    ]],
    ['Points', [
      'Pari juste : avance de la mise. Pari faux : recul de la mise moins 1.',
      `Philippe avance de ${PHILIPPE_REWARD} cases quand sa réponse est bonne.`,
    ]],
  ]],
};

// Sans mode, la notice présente les trois.
export function openRules(mode) {
  const sheet = ([title, sections], open) => h('details', { open },
    h('summary', {}, title),
    sections.map(([heading, lines]) => [h('h3', {}, heading), h('ul', {}, lines.map((line) => h('li', {}, line)))]));
  const dialog = h('dialog', { className: 'rules', onclose: () => dialog.remove() },
    h('div', { className: 'bar' },
      h('h2', {}, 'Notice'),
      h('button', { className: 'quiet', ariaLabel: 'Fermer', onclick: () => dialog.close() }, '✕')),
    mode ? sheet(RULES[mode], true) : Object.values(RULES).map((rules) => sheet(rules, false)));
  document.body.append(dialog);
  dialog.showModal();
}
