// Banque de questions pour les tests et la simulation, indépendante des cartes chiffrées.
const THEMES = {
  Technique: [
    ['Quelle ouverture laisse entrer le plus de lumière ?', 'f/1,8', 'f/8', 'f/16'],
    ['De 1/125 s à 1/250 s, la quantité de lumière est…', 'divisée par deux', 'doublée', 'inchangée'],
    ['Quelle sensibilité produit le moins de bruit ?', 'ISO 100', 'ISO 1600', 'ISO 6400'],
    ['Quelle vitesse fige le mieux un coureur ?', '1/1000 s', '1/15 s', '1 s'],
  ],
  Matériel: [
    ['En 24×36, quelle focale est un grand-angle ?', '24 mm', '85 mm', '200 mm'],
    ['Un objectif macro sert à photographier…', 'de très près', 'de très loin', 'sous l’eau'],
    ['Dans un reflex, qu’est-ce qui renvoie l’image vers le viseur ?', 'un miroir', 'un filtre', 'le flash'],
    ['Quelle est la taille d’une vue sur une pellicule 135 ?', '24×36 mm', '6×6 cm', '10×15 cm'],
  ],
  Histoire: [
    ['Qui a réalisé la plus ancienne photographie conservée ?', 'Niépce', 'Daguerre', 'Nadar'],
    ['En quelle année le daguerréotype est-il rendu public ?', '1839', '1870', '1905'],
    ['Quelle marque disait « Appuyez sur le bouton, nous faisons le reste » ?', 'Kodak', 'Leica', 'Canon'],
    ['Quel procédé couleur les frères Lumière ont-ils commercialisé ?', 'L’Autochrome', 'Le Kodachrome', 'Le Polaroid'],
  ],
  'Grands noms': [
    ['Qui est associé à « l’instant décisif » ?', 'Henri Cartier-Bresson', 'Robert Doisneau', 'Robert Capa'],
    ['Qui a photographié « Le Baiser de l’Hôtel de Ville » ?', 'Robert Doisneau', 'Willy Ronis', 'Brassaï'],
    ['Ansel Adams est célèbre pour ses photos…', 'de paysages de l’Ouest américain', 'de mode à Paris', 'de concerts'],
    ['Robert Capa est surtout connu pour ses photos…', 'de guerre', 'd’animaux', 'd’architecture'],
  ],
  Composition: [
    ['La règle des tiers découpe l’image en…', '9 cases', '3 cases', '6 cases'],
    ['Quand a lieu l’heure dorée ?', 'après le lever et avant le coucher du soleil', 'à midi', 'en pleine nuit'],
    ['Une contre-plongée se prend…', 'de bas en haut', 'de haut en bas', 'à hauteur des yeux'],
    ['Les lignes qui mènent le regard vers le sujet sont dites…', 'directrices', 'brisées', 'parallèles'],
  ],
};

export const themes = Object.keys(THEMES);

export const questions = Object.entries(THEMES)
  .flatMap(([theme, list]) => list.map(([text, good, bad1, bad2, note = '']) =>
    ({ theme, text, choices: [good, bad1, bad2], answer: 0, note })))
  .map((question, id) => ({ id, ...question }));
