// Éléments communs au solo et au quiz.
import { h } from './dom.js';
import { openRules } from './rules.js';

const THEME_COLORS = { Histoire: '#ffb347', Photographes: '#5cc8ff', Matériel: '#5fd39a', Profession: '#b78cff', Univers: '#ff7a7a' };
const LETTERS = ['A', 'B', 'C'];

export const themeColor = (theme) => `--c:${THEME_COLORS[theme] || '#f2e36b'}`;

export const helpButton = (mode) =>
  h('button', { className: 'help', ariaLabel: 'Notice', title: 'Notice', onclick: () => openRules(mode) }, '?');

// « answered » est la réponse donnée ; « selected » un choix pas encore validé.
export function choiceList(question, { pick, selected, answered } = {}) {
  const { choices, answer } = question;
  return h('div', { className: 'choices' }, choices.map((text, i) => {
    let state = i === selected ? ' selected' : '';
    if (answer !== null && answer !== undefined) state = i === answer ? ' right' : i === answered ? ' wrong' : '';
    return h('button', { className: `choice${state}`, disabled: !pick, onclick: () => pick(i) },
      h('b', {}, LETTERS[i]), h('span', {}, text));
  }));
}

export function questionCard(question, ...extra) {
  return h('section', { className: 'card' },
    h('span', { className: 'tag', style: themeColor(question.theme) }, question.theme),
    h('p', { className: 'question' }, question.text),
    question.image && h('figure', {},
      h('img', { src: question.image.url, alt: '' }),
      question.image.credit && h('figcaption', {}, question.image.credit)),
    extra);
}
