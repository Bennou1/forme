// Recettes simples, riches en protéines, adaptées à la sèche (et sans coriandre).
// Les valeurs sont calculées à partir des aliments de base (src/lib/aliments.ts).
import { ALIMENTS_DE_BASE, pour } from '../lib/aliments';
import type { Repas } from '../lib/types';

export interface Recette {
  id: string;
  titre: string;
  repas: Repas;
  minutes: number;
  image?: string;
  ingredients: { nom: string; grammes: number; detail?: string }[];
  etapes: string[];
}

const IMG = (id: string) => `https://images.unsplash.com/photo-${id}?w=900&q=70&auto=format&fit=crop`;

export const RECETTES: Recette[] = [
  {
    id: 'porridge', titre: 'Porridge protéiné aux fruits rouges', repas: 'petitdej', minutes: 5, image: 'recettes/porridge.jpg',
    ingredients: [
      { nom: 'Flocons d’avoine', grammes: 60 }, { nom: 'Lait demi-écrémé', grammes: 200 },
      { nom: 'Whey protéine (moyenne)', grammes: 30, detail: '1 dose' }, { nom: 'Fruits rouges surgelés', grammes: 100 }, { nom: 'Miel', grammes: 7, detail: '1 c. à café' },
    ],
    etapes: ['Chauffe l’avoine et le lait 2 min au micro-ondes ou à la casserole.', 'Laisse tiédir 1 min puis mélange la whey (sinon elle fait des grumeaux).', 'Ajoute les fruits rouges et le miel.'],
  },
  {
    id: 'oeufs', titre: 'Œufs brouillés, jambon & pain complet', repas: 'petitdej', minutes: 8, image: 'recettes/oeufs.jpg',
    ingredients: [
      { nom: 'Œuf entier', grammes: 165, detail: '3 œufs' }, { nom: 'Jambon blanc', grammes: 40, detail: '1 tranche' },
      { nom: 'Pain complet', grammes: 70, detail: '2 tranches' }, { nom: 'Beurre', grammes: 5 },
    ],
    etapes: ['Bats les œufs avec sel et poivre.', 'Fais fondre le beurre à feu doux, verse les œufs et remue sans arrêt.', 'Coupe le feu quand ils sont encore crémeux, ajoute le jambon en lanières.', 'Sers avec le pain grillé.'],
  },
  {
    id: 'bowl-poulet', titre: 'Bowl poulet, riz & courgettes', repas: 'dejeuner', minutes: 20, image: 'https://images.unsplash.com/photo-1772693471187-6e7d364f99ee?w=900&q=70&auto=format&fit=crop',
    ingredients: [
      { nom: 'Blanc de poulet, cru', grammes: 150 }, { nom: 'Riz basmati, cuit', grammes: 180, detail: '≈ 60 g cru' },
      { nom: 'Courgette, cuite', grammes: 150 }, { nom: 'Huile d’olive', grammes: 10, detail: '1 c. à soupe' },
    ],
    etapes: ['Lance la cuisson du riz.', 'Coupe le poulet en dés, assaisonne (paprika, ail, sel) et saisis-le dans la moitié de l’huile.', 'Fais revenir la courgette en rondelles dans le reste de l’huile.', 'Assemble dans un bol. Se garde 3 jours au frigo : fais-en 3 d’un coup.'],
  },
  {
    id: 'bolo', titre: 'Pâtes bolognaise légère', repas: 'dejeuner', minutes: 20, image: 'https://images.unsplash.com/photo-1622973536968-3ead9e780960?w=900&q=70&auto=format&fit=crop',
    ingredients: [
      { nom: 'Steak haché 5 % MG, cru', grammes: 125 }, { nom: 'Pâtes, cuites', grammes: 200, detail: '≈ 80 g crues' },
      { nom: 'Sauce tomate nature', grammes: 120 }, { nom: 'Carotte, crue', grammes: 50, detail: 'râpée fin, elle disparaît dans la sauce' }, { nom: 'Emmental', grammes: 15 },
    ],
    etapes: ['Cuis les pâtes.', 'Fais dorer la viande hachée, ajoute la carotte râpée puis la sauce tomate. Laisse mijoter 10 min.', 'Mélange aux pâtes et parsème d’emmental.'],
  },
  {
    id: 'skyr-banane', titre: 'Skyr, banane & beurre de cacahuète', repas: 'gouter', minutes: 2, image: 'https://images.unsplash.com/photo-1684403620650-81dc661a69db?w=900&q=70&auto=format&fit=crop',
    ingredients: [{ nom: 'Skyr nature', grammes: 200 }, { nom: 'Banane', grammes: 120, detail: '1 banane' }, { nom: 'Beurre de cacahuète', grammes: 15, detail: '1 c. à soupe' }],
    etapes: ['Verse le skyr dans un bol, ajoute la banane en rondelles et le beurre de cacahuète.'],
  },
  {
    id: 'fb-pomme', titre: 'Fromage blanc, pomme & amandes', repas: 'gouter', minutes: 3, image: 'https://images.unsplash.com/photo-1603199477811-71c45c02f10d?w=900&q=70&auto=format&fit=crop',
    ingredients: [{ nom: 'Fromage blanc 0 %', grammes: 250 }, { nom: 'Pomme', grammes: 150, detail: '1 pomme' }, { nom: 'Amandes', grammes: 20, detail: '1 petite poignée' }],
    etapes: ['Coupe la pomme en dés, mélange au fromage blanc avec un peu de cannelle.', 'Ajoute les amandes concassées.'],
  },
  {
    id: 'saumon', titre: 'Saumon, patate douce & haricots verts', repas: 'diner', minutes: 25, image: 'https://images.unsplash.com/photo-1539136788836-5699e78bfc75?w=900&q=70&auto=format&fit=crop',
    ingredients: [
      { nom: 'Saumon, cru', grammes: 130, detail: '1 pavé' }, { nom: 'Patate douce, cuite', grammes: 200 },
      { nom: 'Haricots verts, cuits', grammes: 150, detail: 'surgelés, c’est parfait' }, { nom: 'Huile d’olive', grammes: 5 },
    ],
    etapes: ['Coupe la patate douce en cubes, enfourne 20 min à 200 °C avec l’huile.', 'Ajoute le saumon sur la plaque pour les 12 dernières minutes.', 'Réchauffe les haricots verts à la vapeur ou au micro-ondes.'],
  },
  {
    id: 'wraps-thon', titre: 'Wraps thon & fromage blanc', repas: 'diner', minutes: 10, image: 'https://images.unsplash.com/photo-1646530208887-8a791bff4701?w=900&q=70&auto=format&fit=crop',
    ingredients: [
      { nom: 'Tortilla de blé', grammes: 120, detail: '2 tortillas' }, { nom: 'Thon au naturel, égoutté', grammes: 140, detail: '1 boîte' },
      { nom: 'Fromage blanc 0 %', grammes: 60, detail: 'sauce : fromage blanc, moutarde, citron' }, { nom: 'Tomate', grammes: 100 }, { nom: 'Carotte, crue', grammes: 50 },
    ],
    etapes: ['Mélange le fromage blanc avec une c. à café de moutarde et un filet de citron.', 'Écrase le thon dans la sauce.', 'Garnis les tortillas avec le thon, la tomate et la carotte râpée, puis roule.'],
  },

  // ---------- Petit-déjeuner ----------
  {
    id: 'pancakes', titre: 'Pancakes banane & avoine', repas: 'petitdej', minutes: 15, image: IMG('1528207776546-365bb710ee93'),
    ingredients: [{ nom: 'Flocons d’avoine', grammes: 50 }, { nom: 'Œuf entier', grammes: 110, detail: '2 œufs' }, { nom: 'Banane', grammes: 100 }, { nom: 'Skyr nature', grammes: 100, detail: 'à servir dessus' }, { nom: 'Fruits rouges surgelés', grammes: 50 }],
    etapes: ['Mixe l’avoine, les œufs et la banane jusqu’à obtenir une pâte lisse.', 'Fais cuire de petits pancakes 2 min par face dans une poêle antiadhésive.', 'Sers avec le skyr et les fruits rouges.'],
  },
  {
    id: 'overnight-choco', titre: 'Overnight oats chocolat-banane', repas: 'petitdej', minutes: 5, image: IMG('1541809570-cce873416d94'),
    ingredients: [{ nom: 'Flocons d’avoine', grammes: 60 }, { nom: 'Skyr nature', grammes: 150 }, { nom: 'Lait demi-écrémé', grammes: 100 }, { nom: 'Cacao en poudre non sucré', grammes: 8, detail: '1 c. à soupe' }, { nom: 'Banane', grammes: 60, detail: '½ banane' }],
    etapes: ['Mélange l’avoine, le skyr, le lait et le cacao dans un bocal.', 'Laisse une nuit au frigo.', 'Le matin, ajoute la banane en rondelles.'],
  },
  {
    id: 'toast-avocat', titre: 'Toasts avocat & œufs durs', repas: 'petitdej', minutes: 12, image: IMG('1770306925042-05987831cb6e'),
    ingredients: [{ nom: 'Pain complet', grammes: 70, detail: '2 tranches' }, { nom: 'Avocat', grammes: 50, detail: '⅓ d’avocat' }, { nom: 'Œuf entier', grammes: 110, detail: '2 œufs' }, { nom: 'Fromage blanc 0 %', grammes: 100, detail: 'à côté, pour les protéines' }],
    etapes: ['Cuis les œufs 9 min dans l’eau bouillante, puis passe-les sous l’eau froide.', 'Écrase l’avocat sur le pain grillé avec sel, poivre et citron.', 'Ajoute les œufs en rondelles.'],
  },
  {
    id: 'bowl-granola', titre: 'Bowl yaourt grec, granola & kiwi', repas: 'petitdej', minutes: 3, image: IMG('1692071106919-01bc0b9b0919'),
    ingredients: [{ nom: 'Yaourt grec 0 %', grammes: 250 }, { nom: 'Granola', grammes: 40 }, { nom: 'Kiwi', grammes: 75, detail: '1 kiwi' }, { nom: 'Fruits rouges surgelés', grammes: 50 }],
    etapes: ['Verse le yaourt dans un bol.', 'Ajoute le granola, le kiwi en dés et les fruits rouges.'],
  },
  {
    id: 'omelette-jambon', titre: 'Omelette jambon-fromage', repas: 'petitdej', minutes: 8, image: IMG('1788462613199-779ba2bf4b70'),
    ingredients: [{ nom: 'Œuf entier', grammes: 165, detail: '3 œufs' }, { nom: 'Jambon blanc', grammes: 40, detail: '1 tranche' }, { nom: 'Emmental', grammes: 20 }, { nom: 'Pain complet', grammes: 35, detail: '1 tranche' }],
    etapes: ['Bats les œufs, ajoute le jambon en dés et l’emmental.', 'Cuis à feu moyen dans une poêle antiadhésive, replie l’omelette.', 'Sers avec le pain grillé.'],
  },
  {
    id: 'smoothie-cacahuete', titre: 'Smoothie banane & beurre de cacahuète', repas: 'petitdej', minutes: 3, image: IMG('1685967836529-b0e8d6938227'),
    ingredients: [{ nom: 'Lait demi-écrémé', grammes: 300 }, { nom: 'Whey protéine (moyenne)', grammes: 30, detail: '1 dose' }, { nom: 'Banane', grammes: 120, detail: '1 banane' }, { nom: 'Beurre de cacahuète', grammes: 15, detail: '1 c. à soupe' }, { nom: 'Flocons d’avoine', grammes: 20 }],
    etapes: ['Mets tout dans un blender avec quelques glaçons.', 'Mixe 30 secondes.'],
  },
  // ---------- Déjeuner ----------
  {
    id: 'chili', titre: 'Chili con carne', repas: 'dejeuner', minutes: 30, image: IMG('1790701909034-6c7b45c7b58a'),
    ingredients: [{ nom: 'Steak haché 5 % MG, cru', grammes: 125 }, { nom: 'Haricots rouges, cuits', grammes: 100 }, { nom: 'Riz basmati, cuit', grammes: 150 }, { nom: 'Sauce tomate nature', grammes: 100 }, { nom: 'Poivron', grammes: 50 }, { nom: 'Oignon', grammes: 30 }],
    etapes: ['Fais revenir l’oignon et le poivron, puis la viande hachée.', 'Ajoute la sauce tomate, les haricots, cumin, paprika et une pointe de piment. Mijote 15 min.', 'Sers sur le riz. Se congèle très bien.'],
  },
  {
    id: 'wok-poulet', titre: 'Wok de poulet aux nouilles', repas: 'dejeuner', minutes: 20, image: IMG('1634864572865-1cf8ff8bd23d'),
    ingredients: [{ nom: 'Blanc de poulet, cru', grammes: 150 }, { nom: 'Nouilles de blé, cuites', grammes: 180 }, { nom: 'Poivron', grammes: 80 }, { nom: 'Brocoli, cuit', grammes: 80 }, { nom: 'Sauce soja', grammes: 15, detail: '1 c. à soupe' }, { nom: 'Huile d’olive', grammes: 5 }],
    etapes: ['Saisis le poulet en lanières dans l’huile bien chaude.', 'Ajoute le poivron et le brocoli 4 min, puis les nouilles cuites.', 'Arrose de sauce soja, mélange 1 min et sers.'],
  },
  {
    id: 'cesar', titre: 'Salade César au poulet', repas: 'dejeuner', minutes: 15, image: IMG('1550304943-4f24f54ddde9'),
    ingredients: [{ nom: 'Blanc de poulet, cru', grammes: 150 }, { nom: 'Salade verte', grammes: 100 }, { nom: 'Parmesan', grammes: 15 }, { nom: 'Pain complet', grammes: 35, detail: 'en croûtons' }, { nom: 'Yaourt grec 0 %', grammes: 60, detail: 'sauce : yaourt, moutarde, citron, parmesan' }, { nom: 'Huile d’olive', grammes: 5 }],
    etapes: ['Grille le poulet assaisonné, coupe-le en tranches.', 'Fais dorer le pain en cubes à la poêle.', 'Mélange le yaourt avec moutarde, citron et un peu de parmesan.', 'Assemble salade, poulet, croûtons, sauce et copeaux de parmesan.'],
  },
  {
    id: 'burger', titre: 'Burger maison léger', repas: 'dejeuner', minutes: 15, image: IMG('1550547660-d9450f859349'),
    ingredients: [{ nom: 'Pain à burger', grammes: 75, detail: '1 pain' }, { nom: 'Steak haché 5 % MG, cru', grammes: 125 }, { nom: 'Emmental', grammes: 20, detail: '1 tranche' }, { nom: 'Tomate', grammes: 50 }, { nom: 'Salade verte', grammes: 20 }, { nom: 'Fromage blanc 0 %', grammes: 30, detail: 'sauce : fromage blanc + moutarde' }],
    etapes: ['Cuis le steak à la poêle, pose le fromage dessus en fin de cuisson.', 'Toaste le pain.', 'Monte le burger : sauce, salade, steak, tomate.'],
  },
  {
    id: 'curry-poulet', titre: 'Curry de poulet & pois chiches', repas: 'dejeuner', minutes: 25, image: IMG('1708782344490-9026aaa5eec7'),
    ingredients: [{ nom: 'Blanc de poulet, cru', grammes: 130 }, { nom: 'Pois chiches, cuits', grammes: 80 }, { nom: 'Lait de coco', grammes: 50 }, { nom: 'Sauce tomate nature', grammes: 80 }, { nom: 'Riz basmati, cuit', grammes: 150 }, { nom: 'Oignon', grammes: 30 }],
    etapes: ['Fais revenir l’oignon avec 1 c. à café de curry.', 'Ajoute le poulet en dés, puis la sauce tomate, le lait de coco et les pois chiches. Mijote 15 min.', 'Sers avec le riz (persil plutôt que coriandre).'],
  },
  {
    id: 'pates-thon', titre: 'Pâtes au thon & tomate', repas: 'dejeuner', minutes: 15, image: IMG('1598866594230-a7c12756260f'),
    ingredients: [{ nom: 'Pâtes, cuites', grammes: 220, detail: '≈ 90 g crues' }, { nom: 'Thon au naturel, égoutté', grammes: 100 }, { nom: 'Sauce tomate nature', grammes: 120 }, { nom: 'Parmesan', grammes: 10 }],
    etapes: ['Cuis les pâtes.', 'Chauffe la sauce tomate avec ail et origan, ajoute le thon émietté.', 'Mélange aux pâtes et parsème de parmesan.'],
  },
  // ---------- Goûter ----------
  {
    id: 'galettes-riz', titre: 'Galettes de riz, cacahuète & banane', repas: 'gouter', minutes: 3, image: IMG('1767876728081-446db5577f72'),
    ingredients: [{ nom: 'Galette de riz soufflé', grammes: 24, detail: '3 galettes' }, { nom: 'Beurre de cacahuète', grammes: 15, detail: '1 c. à soupe' }, { nom: 'Banane', grammes: 100 }, { nom: 'Skyr nature', grammes: 150, detail: 'à côté' }],
    etapes: ['Tartine les galettes de beurre de cacahuète.', 'Ajoute la banane en rondelles. Le skyr à côté apporte les protéines.'],
  },
  {
    id: 'shake', titre: 'Shake protéiné & pomme', repas: 'gouter', minutes: 2, image: IMG('1595348020949-87cdfbb44174'),
    ingredients: [{ nom: 'Lait demi-écrémé', grammes: 250 }, { nom: 'Whey protéine (moyenne)', grammes: 30, detail: '1 dose' }, { nom: 'Pomme', grammes: 150, detail: '1 pomme' }],
    etapes: ['Secoue la whey avec le lait froid dans le shaker.', 'Une pomme à côté pour les fibres.'],
  },
  {
    id: 'cottage-ananas', titre: 'Cottage cheese & ananas', repas: 'gouter', minutes: 3, image: IMG('1566071732121-8f2669919fe5'),
    ingredients: [{ nom: 'Cottage cheese', grammes: 200 }, { nom: 'Ananas', grammes: 120 }, { nom: 'Amandes', grammes: 10 }],
    etapes: ['Coupe l’ananas en dés et mélange au cottage cheese.', 'Parsème d’amandes concassées.'],
  },
  {
    id: 'grec-miel-noix', titre: 'Yaourt grec, miel & noix', repas: 'gouter', minutes: 2, image: IMG('1633893215265-4763142f9b57'),
    ingredients: [{ nom: 'Yaourt grec 0 %', grammes: 250 }, { nom: 'Miel', grammes: 10 }, { nom: 'Noix', grammes: 15, detail: '4 cerneaux' }],
    etapes: ['Verse le miel sur le yaourt et ajoute les noix concassées.'],
  },
  {
    id: 'barres-avoine', titre: 'Barres avoine & whey (sans cuisson)', repas: 'gouter', minutes: 10, image: IMG('1633360821154-1935fb5671e6'),
    ingredients: [{ nom: 'Flocons d’avoine', grammes: 40 }, { nom: 'Whey protéine (moyenne)', grammes: 20 }, { nom: 'Beurre de cacahuète', grammes: 15 }, { nom: 'Miel', grammes: 10 }, { nom: 'Lait demi-écrémé', grammes: 20 }],
    etapes: ['Mélange tous les ingrédients jusqu’à obtenir une pâte compacte (ajoute un peu de lait si besoin).', 'Tasse dans un petit plat, 1 h au frigo, puis coupe en barres. Quantités pour 1 portion : multiplie par 5 pour la semaine.'],
  },
  {
    id: 'sandwich-jambon', titre: 'Sandwich complet jambon & fromage frais', repas: 'gouter', minutes: 4, image: IMG('1481070414801-51fd732d7184'),
    ingredients: [{ nom: 'Pain complet', grammes: 70, detail: '2 tranches' }, { nom: 'Jambon blanc', grammes: 60, detail: '1,5 tranche' }, { nom: 'Fromage frais léger', grammes: 25 }, { nom: 'Salade verte', grammes: 15 }],
    etapes: ['Tartine le fromage frais, ajoute le jambon et la salade.'],
  },
  // ---------- Dîner ----------
  {
    id: 'steak-puree', titre: 'Steak, purée & haricots verts', repas: 'diner', minutes: 25, image: IMG('1723511413901-99439b957bbf'),
    ingredients: [{ nom: 'Steak haché 5 % MG, cru', grammes: 125 }, { nom: 'Pomme de terre, cuite', grammes: 200 }, { nom: 'Lait demi-écrémé', grammes: 40 }, { nom: 'Beurre', grammes: 5 }, { nom: 'Haricots verts, cuits', grammes: 150 }],
    etapes: ['Cuis les pommes de terre à l’eau 20 min, écrase-les avec le lait chaud et le beurre.', 'Cuis le steak à ton goût.', 'Réchauffe les haricots verts et sers.'],
  },
  {
    id: 'tortilla-espagnole', titre: 'Omelette pommes de terre & champignons', repas: 'diner', minutes: 25, image: IMG('1639669794539-952631b44515'),
    ingredients: [{ nom: 'Œuf entier', grammes: 165, detail: '3 œufs' }, { nom: 'Blanc d’œuf', grammes: 60, detail: '2 blancs' }, { nom: 'Pomme de terre, cuite', grammes: 150 }, { nom: 'Champignons de Paris', grammes: 100 }, { nom: 'Oignon', grammes: 30 }, { nom: 'Huile d’olive', grammes: 5 }],
    etapes: ['Fais dorer l’oignon, les champignons et les pommes de terre en rondelles dans l’huile.', 'Verse les œufs battus, cuis à feu doux 8 min à couvert.', 'Retourne à l’aide d’une assiette et cuis 2 min de plus.'],
  },
  {
    id: 'crevettes-riz', titre: 'Crevettes sautées, riz & courgettes', repas: 'diner', minutes: 15, image: IMG('1551326844-4df70f78d0e9'),
    ingredients: [{ nom: 'Crevettes cuites décortiquées', grammes: 150 }, { nom: 'Riz basmati, cuit', grammes: 150 }, { nom: 'Courgette, cuite', grammes: 150 }, { nom: 'Sauce soja', grammes: 10 }, { nom: 'Huile d’olive', grammes: 5 }],
    etapes: ['Fais sauter la courgette en dés avec l’ail dans l’huile.', 'Ajoute le riz cuit puis les crevettes 2 min.', 'Arrose de sauce soja.'],
  },
  {
    id: 'poulet-roti', titre: 'Poulet rôti, pommes de terre & épinards', repas: 'diner', minutes: 35, image: IMG('1742455259385-654d727825f1'),
    ingredients: [{ nom: 'Blanc de poulet, cru', grammes: 160 }, { nom: 'Pomme de terre, cuite', grammes: 200 }, { nom: 'Épinards, cuits', grammes: 100 }, { nom: 'Huile d’olive', grammes: 8 }],
    etapes: ['Coupe les pommes de terre en quartiers, enrobe-les d’huile, paprika et sel, enfourne 30 min à 210 °C.', 'Ajoute le poulet assaisonné pour les 20 dernières minutes.', 'Fais tomber les épinards à la poêle 2 min.'],
  },
  {
    id: 'pizza-tortilla', titre: 'Pizza tortilla jambon-champignons', repas: 'diner', minutes: 12, image: IMG('1565748966642-cbfd46f9ba3a'),
    ingredients: [{ nom: 'Tortilla de blé', grammes: 60, detail: '1 tortilla' }, { nom: 'Sauce tomate nature', grammes: 50 }, { nom: 'Mozzarella', grammes: 60 }, { nom: 'Jambon blanc', grammes: 40 }, { nom: 'Champignons de Paris', grammes: 50 }, { nom: 'Skyr nature', grammes: 150, detail: 'en dessert' }],
    etapes: ['Étale la sauce tomate sur la tortilla, ajoute jambon, champignons et mozzarella.', 'Enfourne 8 min à 220 °C jusqu’à ce que les bords soient croustillants.'],
  },
  {
    id: 'veloute-petits-pois', titre: 'Velouté de petits pois & jambon', repas: 'diner', minutes: 20, image: IMG('1626500155537-93690c24099e'),
    ingredients: [{ nom: 'Petits pois, cuits', grammes: 250, detail: 'surgelés' }, { nom: 'Crème fraîche légère 15 %', grammes: 20 }, { nom: 'Jambon blanc', grammes: 60, detail: 'en dés' }, { nom: 'Pain complet', grammes: 35, detail: '1 tranche' }, { nom: 'Fromage blanc 0 %', grammes: 150, detail: 'en dessert' }],
    etapes: ['Cuis les petits pois 10 min dans un bouillon.', 'Mixe avec la crème, sel et poivre.', 'Sers avec les dés de jambon et le pain grillé.'],
  },
];

const parNom = new Map(ALIMENTS_DE_BASE.map((a) => [a.nom, a]));
export function macrosRecette(r: Recette, portions = 1) {
  const t = { kcal: 0, proteines: 0, glucides: 0, lipides: 0, fibres: 0, grammes: 0 };
  for (const i of r.ingredients) {
    const a = parNom.get(i.nom);
    if (!a) continue;
    const m = pour(a, i.grammes * portions);
    t.kcal += m.kcal; t.proteines += m.proteines; t.glucides += m.glucides; t.lipides += m.lipides; t.fibres += m.fibres; t.grammes += i.grammes * portions;
  }
  return t;
}
