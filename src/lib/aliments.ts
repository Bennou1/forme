// Recherche d'aliments, quatre sources :
//  - une petite base d'aliments simples (ci-dessous, utilisée aussi par les recettes) ;
//  - la table Ciqual 2025 de l'Anses (≈ 3 200 aliments génériques, 33 nutriments), chargée à la demande ;
//  - les cartes des fast-foods et chaînes françaises (valeurs par portion vendue), chargées à la demande ;
//  - Open Food Facts pour les produits de marque (supermarché, nutrition sportive…), en ligne.
import type { Aliment, CleNutriment, Nutriments } from './types';
import { multiplier } from './nutriments';

const CHAMPS = 'code,product_name,product_name_fr,brands,nutriments,serving_quantity,nutriscore_grade,nova_group,unique_scans_n,categories_tags';

interface ProduitOFF {
  code?: string;
  product_name?: string;
  product_name_fr?: string;
  brands?: string | string[];
  serving_quantity?: number | string;
  nutriments?: Record<string, number>;
  nutriscore_grade?: string;
  nova_group?: number;
  unique_scans_n?: number;
}

function marque(b: ProduitOFF['brands']) {
  const liste = Array.isArray(b) ? b : (b ?? '').split(',');
  const m = liste.map((x) => x.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').trim()).filter(Boolean)[0];
  return m ? m.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : undefined;
}

// Open Food Facts donne tout en g pour 100 g : facteur vers l'unité de l'appli.
const OFF_DETAIL: [CleNutriment, string, number][] = [
  ['sucres', 'sugars', 1], ['amidon', 'starch', 1], ['satures', 'saturated-fat', 1], ['mono', 'monounsaturated-fat', 1], ['poly', 'polyunsaturated-fat', 1],
  ['ala', 'alpha-linolenic-acid', 1], ['epa', 'eicosapentaenoic-acid', 1], ['dha', 'docosahexaenoic-acid', 1], ['cholesterol', 'cholesterol', 1000],
  ['sel', 'salt', 1], ['sodium', 'sodium', 1000], ['potassium', 'potassium', 1000], ['calcium', 'calcium', 1000], ['magnesium', 'magnesium', 1000],
  ['phosphore', 'phosphorus', 1000], ['fer', 'iron', 1000], ['zinc', 'zinc', 1000], ['iode', 'iodine', 1e6], ['selenium', 'selenium', 1e6],
  ['vitA', 'vitamin-a', 1e6], ['vitD', 'vitamin-d', 1e6], ['vitE', 'vitamin-e', 1000], ['vitK', 'vitamin-k', 1e6], ['vitC', 'vitamin-c', 1000],
  ['b1', 'vitamin-b1', 1000], ['b2', 'vitamin-b2', 1000], ['b3', 'vitamin-pp', 1000], ['b5', 'pantothenic-acid', 1000], ['b6', 'vitamin-b6', 1000],
  ['b9', 'vitamin-b9', 1e6], ['b12', 'vitamin-b12', 1e6], ['alcool', 'alcohol', 0.789],
];

function depuisOFF(p: ProduitOFF): Aliment | null {
  const n = p.nutriments ?? {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : undefined);
  const nom = (p.product_name_fr || p.product_name || '').trim();
  if (!p.code || !nom || kcal === undefined) return null;
  const portion = Number(p.serving_quantity);
  const det: Nutriments = {};
  for (const [cle, champ, f] of OFF_DETAIL) {
    const v = n[`${champ}_100g`];
    if (typeof v === 'number' && isFinite(v) && v >= 0) det[cle] = Math.round(v * f * 1000) / 1000;
  }
  return {
    id: p.code,
    nom,
    marque: marque(p.brands),
    source: 'openfoodfacts',
    kcal: Math.round(kcal),
    proteines: n['proteins_100g'] ?? 0,
    glucides: n['carbohydrates_100g'] ?? 0,
    lipides: n['fat_100g'] ?? 0,
    fibres: n['fiber_100g'] ?? 0,
    n: Object.keys(det).length ? det : undefined,
    nutriscore: p.nutriscore_grade && /^[a-e]$/.test(p.nutriscore_grade) ? p.nutriscore_grade : undefined,
    nova: p.nova_group || undefined,
    populaire: p.unique_scans_n || 0,
    portions: portion > 0 ? [{ nom: `1 portion (${portion} g)`, grammes: portion }] : undefined,
    maj: Date.now(),
  };
}

/** Écarte les fiches visiblement fausses : calories incohérentes avec les macros (hors alcool). */
function plausible(a: Aliment, p: ProduitOFF) {
  const n = p.nutriments ?? {};
  if (n['proteins_100g'] == null || n['carbohydrates_100g'] == null || n['fat_100g'] == null) return false;
  if (a.kcal > 900 || a.proteines + a.glucides + a.lipides > 101) return false;
  const calc = 4 * a.proteines + 4 * a.glucides + 9 * a.lipides + 2 * (a.fibres ?? 0) + 7 * (a.n?.alcool ?? 0);
  return Math.abs(calc - a.kcal) <= Math.max(25, a.kcal * 0.2);
}

/** « jambon pâturages » : chaque mot peut aussi être la marque (marques distributeur Lidl, Intermarché, Monoprix…). */
function requeteOFF(texte: string) {
  const mots = texte.replace(/[():"\\]/g, ' ').split(/\s+/).filter(Boolean);
  if (mots.length < 2) return mots.join(' ');
  return mots.map((m) => (m.length < 3 ? m : `(${m} OR brands:"xx:${sansAccents(m).toLowerCase()}")`)).join(' ');
}

export async function chercherOFF(texte: string, signal?: AbortSignal): Promise<Aliment[]> {
  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(requeteOFF(texte))}&page_size=60&langs=fr&fields=${CHAMPS}`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('Open Food Facts ne répond pas');
  const d = await r.json();
  const vus = new Set<string>();
  const liste = (d.hits as ProduitOFF[]).flatMap((p, rang) => {
    const a = depuisOFF(p);
    if (!a || !plausible(a, p)) return [];
    const cle = `${sansAccents(a.nom)}|${sansAccents(a.marque ?? '')}|${a.kcal}`;
    if (vus.has(cle)) return [];
    vus.add(cle);
    // pertinence d'Open Food Facts, remontée pour les produits très scannés et les fiches détaillées
    const score = rang - 4 * Math.log10(1 + (a.populaire ?? 0)) - (a.n?.sucres != null && a.n?.sel != null ? 2 : 0) + (a.marque ? 0 : 8);
    return [{ a, score }];
  });
  return liste.sort((x, y) => x.score - y.score).slice(0, 30).map((x) => x.a);
}

/** Variantes d'un même produit : UPC-A (12 chiffres) est souvent rangé en EAN-13 avec un 0 devant, et inversement. */
const variantes = (code: string) => [...new Set([code, code.length === 12 ? `0${code}` : '', code.length === 13 && code.startsWith('0') ? code.slice(1) : ''].filter(Boolean))];

/** Fiche Open Food Facts d'un code-barres. Lève une erreur si le réseau ne répond pas (8 s max). */
export async function produitParCode(code: string): Promise<Aliment | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    for (const c of variantes(code)) {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${c}?fields=${CHAMPS}`, { signal: ctl.signal });
      if (!r.ok) continue;
      const d = await r.json();
      const a = d.product ? depuisOFF({ ...d.product, code: c }) : null;
      if (a) return a;
    }
    return null;
  } finally {
    clearTimeout(t);
  }
}
export const memeProduit = (id: string, code: string) => variantes(code).includes(id);

// ---------- Ciqual (Anses) ----------
interface FichierCiqual { source: string; cles: CleNutriment[]; groupes: string[]; aliments: [number, string, number, number, number, number, number, number | null, (number | null)[]][] }
let ciqual: Promise<Aliment[]> | null = null;
export const SOURCE_CIQUAL = 'Anses, table Ciqual 2025';
export function chargerCiqual() {
  return (ciqual ??= fetch(`${import.meta.env.BASE_URL}aliments/ciqual.json`).then((r) => r.json()).then((f: FichierCiqual) =>
    f.aliments.map(([code, nom, g, kcal, p, gl, l, fib, det]) => {
      const n: Nutriments = {};
      det.forEach((v, i) => { if (v != null) n[f.cles[i]] = v; });
      return { id: `ciqual:${code}`, nom, categorie: f.groupes[g], source: 'ciqual', kcal, proteines: p, glucides: gl, lipides: l, fibres: fib ?? 0, n, maj: 0 } as Aliment;
    }),
  ).catch((e) => { ciqual = null; throw e; }));
}

// ---------- Fast-foods et chaînes ----------
interface FichierFF { chaines: { nom: string; source: string }[]; aliments: [number, string, string, number, number, number, number][] }
let fastfood: Promise<{ chaines: FichierFF['chaines']; aliments: Aliment[] }> | null = null;
const slug = (s: string) => sansAccents(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function chargerFastFood() {
  return (fastfood ??= fetch(`${import.meta.env.BASE_URL}aliments/fastfood.json`).then((r) => r.json()).then((f: FichierFF) => ({
    chaines: f.chaines,
    aliments: f.aliments.map(([c, nom, section, kcal, p, g, l]) => ({
      id: `ff:${slug(f.chaines[c].nom)}:${slug(nom)}`, nom, marque: f.chaines[c].nom, categorie: section.includes(':') ? undefined : section || undefined,
      source: 'fastfood', unite: 'portion', kcal, proteines: p, glucides: g, lipides: l, fibres: 0, maj: 0,
    }) as Aliment),
  })).catch((e) => { fastfood = null; throw e; }));
}

/** Recherche texte avec classement : début de nom, mots entiers, noms courts d'abord. */
export function chercherDans(liste: Aliment[], texte: string, max = 50) {
  const mots = sansAccents(texte).split(/\s+/).filter(Boolean);
  if (!mots.length) return [];
  const res: { a: Aliment; s: number }[] = [];
  for (const a of liste) {
    const nom = sansAccents(a.nom);
    const t = `${nom} ${sansAccents(a.marque ?? '')} ${sansAccents(a.categorie ?? '')}`;
    if (!mots.every((m) => t.includes(m))) continue;
    let s = nom.length / 20;
    if (nom.startsWith(mots[0])) s -= 6;
    const premier = nom.split(',')[0];
    if (mots.every((m) => premier.includes(m))) s -= 3;
    for (const m of mots) if (new RegExp(`(^|[^a-z])${m.replace(/[.*+?^${}()|[\]\\]/g, '')}([^a-z]|$)`).test(t)) s -= 1.5;
    if (/\bcru\b|\bcuit|nature|entier/.test(nom)) s -= 0.5;
    res.push({ a, s });
  }
  return res.sort((x, y) => x.s - y.s).slice(0, max).map((x) => x.a);
}

// nom, kcal, protéines, glucides, lipides, fibres (pour 100 g), portions éventuelles
type Ligne = [string, number, number, number, number, number, [string, number][]?];
const BASE: Ligne[] = [
  ['Blanc de poulet, cru', 110, 23, 0, 1.5, 0],
  ['Blanc de poulet, cuit', 150, 31, 0, 2.5, 0],
  ['Steak haché 5 % MG, cru', 125, 21, 0, 5, 0, [['1 steak (100 g)', 100]]],
  ['Jambon blanc', 110, 20, 1, 3, 0, [['1 tranche (40 g)', 40]]],
  ['Thon au naturel, égoutté', 110, 25, 0, 1, 0],
  ['Saumon, cru', 200, 20, 0, 13, 0],
  ['Œuf entier', 140, 12.5, 0.7, 10, 0, [['1 œuf (55 g)', 55]]],
  ['Blanc d’œuf', 48, 11, 0.7, 0.2, 0],
  ['Skyr nature', 63, 11, 4, 0.2, 0],
  ['Fromage blanc 0 %', 47, 7.5, 4, 0.1, 0],
  ['Yaourt nature', 55, 4, 5, 1.5, 0, [['1 pot (125 g)', 125]]],
  ['Lait demi-écrémé', 46, 3.3, 4.8, 1.6, 0, [['1 verre (200 ml)', 200]]],
  ['Emmental', 380, 28, 0, 30, 0],
  ['Mozzarella', 250, 18, 1, 19, 0],
  ['Whey protéine (moyenne)', 380, 78, 6, 5, 0, [['1 dose (30 g)', 30]]],
  ['Flocons d’avoine', 375, 13.5, 58.7, 7, 10],
  ['Riz basmati, cuit', 130, 2.8, 28.5, 0.3, 0.4],
  ['Riz, cru', 355, 7.5, 78, 1, 1.4],
  ['Pâtes, cuites', 140, 5, 28, 0.9, 1.7],
  ['Pâtes, crues', 355, 12.5, 71, 1.5, 3],
  ['Quinoa, cuit', 120, 4.4, 21, 1.9, 2.8],
  ['Pain complet', 245, 9, 43, 3, 7, [['1 tranche (35 g)', 35]]],
  ['Baguette', 270, 9, 55, 1.3, 3, [['1/4 de baguette (60 g)', 60]]],
  ['Pomme de terre, cuite', 80, 2, 17, 0.1, 1.8],
  ['Patate douce, cuite', 85, 1.5, 18, 0.2, 3],
  ['Lentilles, cuites', 115, 9, 16, 0.5, 8],
  ['Pois chiches, cuits', 140, 7.5, 18, 2.5, 7],
  ['Banane', 90, 1.1, 20, 0.3, 2.6, [['1 banane (120 g)', 120]]],
  ['Pomme', 53, 0.3, 11.6, 0.2, 2, [['1 pomme (150 g)', 150]]],
  ['Fruits rouges surgelés', 45, 1, 7.5, 0.4, 4],
  ['Avocat', 160, 2, 2, 15, 7],
  ['Tomate', 20, 0.8, 3, 0.2, 1.2],
  ['Carotte, crue', 36, 0.8, 7, 0.2, 2.7],
  ['Brocoli, cuit', 30, 2.5, 3, 0.4, 2.8],
  ['Haricots verts, cuits', 30, 1.8, 4, 0.2, 3],
  ['Courgette, cuite', 17, 1.2, 2, 0.3, 1],
  ['Huile d’olive', 900, 0, 0, 100, 0, [['1 c. à soupe (10 g)', 10]]],
  ['Beurre', 745, 0.7, 0.6, 82, 0, [['1 noisette (10 g)', 10]]],
  ['Amandes', 600, 21, 9, 52, 12, [['1 poignée (25 g)', 25]]],
  ['Beurre de cacahuète', 610, 25, 13, 50, 6, [['1 c. à soupe (15 g)', 15]]],
  ['Chocolat noir 70 %', 570, 8, 35, 42, 11, [['1 carré (10 g)', 10]]],
  ['Miel', 330, 0.4, 82, 0, 0, [['1 c. à café (7 g)', 7]]],
  ['Lait de coco', 170, 1.7, 2.7, 17, 0],
  ['Crème fraîche légère 15 %', 160, 2.5, 4, 15, 0],
  ['Sauce tomate nature', 45, 1.5, 7, 1, 1.5],
  ['Tortilla de blé', 300, 8.5, 50, 7, 3, [['1 tortilla (60 g)', 60]]],
  ['Petits pois, cuits', 80, 5.5, 10, 0.4, 5],
  ['Cacao en poudre non sucré', 360, 20, 12, 21, 30, [['1 c. à soupe (8 g)', 8]]],
  ['Granola', 450, 9, 62, 17, 6],
  ['Kiwi', 58, 1, 10.5, 0.6, 3, [['1 kiwi (75 g)', 75]]],
  ['Haricots rouges, cuits', 115, 8, 15, 0.5, 7],
  ['Poivron', 28, 1, 4.6, 0.3, 2],
  ['Oignon', 40, 1.2, 7.5, 0.2, 1.7],
  ['Nouilles de blé, cuites', 140, 4.5, 28, 1, 1.5],
  ['Sauce soja', 60, 8, 5.5, 0.5, 0, [['1 c. à soupe (15 g)', 15]]],
  ['Salade verte', 15, 1.3, 1.5, 0.3, 1.3],
  ['Parmesan', 400, 33, 0, 29, 0],
  ['Pain à burger', 280, 9, 50, 5, 2.5, [['1 pain (75 g)', 75]]],
  ['Galette de riz soufflé', 385, 8, 80, 3, 3, [['1 galette (8 g)', 8]]],
  ['Cottage cheese', 100, 12, 3, 4.5, 0],
  ['Ananas', 50, 0.5, 11, 0.2, 1.4],
  ['Yaourt grec 0 %', 55, 10, 3.5, 0.2, 0, [['1 pot (170 g)', 170]]],
  ['Noix', 700, 15, 7, 65, 6],
  ['Fromage frais léger', 150, 8, 5, 11, 0],
  ['Champignons de Paris', 25, 3, 1, 0.3, 2],
  ['Crevettes cuites décortiquées', 100, 22, 0, 1.5, 0],
  ['Épinards, cuits', 25, 3, 1, 0.5, 2.5],
];

export const ALIMENTS_DE_BASE: Aliment[] = BASE.map(([nom, kcal, p, g, l, f, portions], i) => ({
  id: `base:${i}`, nom, marque: 'Valeur moyenne', source: 'perso', kcal, proteines: p, glucides: g, lipides: l, fibres: f,
  portions: portions?.map(([n, gr]) => ({ nom: n, grammes: gr })), maj: 0,
}));

/**
 * Vitamines et minéraux des aliments de base : fiche Ciqual équivalente (code, facteur éventuel quand la fiche
 * est donnée pour l'aliment cru ou moins dense). Pas d'équivalent sérieux pour la whey : elle reste sans détail.
 */
const CIQUAL_DE_BASE: Record<string, [number, number?]> = {
  'Blanc de poulet, cru': [36017], 'Blanc de poulet, cuit': [36017, 1.32], 'Steak haché 5 % MG, cru': [6250], 'Jambon blanc': [28900],
  'Thon au naturel, égoutté': [26181], 'Saumon, cru': [26036], 'Œuf entier': [22000], 'Blanc d’œuf': [22001], 'Skyr nature': [19663],
  'Fromage blanc 0 %': [19644], 'Yaourt nature': [19593], 'Lait demi-écrémé': [19041], 'Emmental': [12115], 'Mozzarella': [19590],
  'Flocons d’avoine': [32140], 'Riz basmati, cuit': [9125], 'Riz, cru': [9100], 'Pâtes, cuites': [9811, 0.84], 'Pâtes, crues': [9810],
  'Quinoa, cuit': [9341, 0.8], 'Pain complet': [7110], 'Baguette': [7001], 'Pomme de terre, cuite': [4003], 'Patate douce, cuite': [4102],
  'Lentilles, cuites': [20587], 'Pois chiches, cuits': [20507], 'Banane': [13005], 'Pomme': [13039], 'Fruits rouges surgelés': [13015],
  'Avocat': [13004], 'Tomate': [20584], 'Carotte, crue': [20009], 'Brocoli, cuit': [20302], 'Haricots verts, cuits': [20030],
  'Courgette, cuite': [20021], 'Huile d’olive': [17270], 'Beurre': [16400], 'Amandes': [15000], 'Beurre de cacahuète': [15202],
  'Chocolat noir 70 %': [31074], 'Miel': [31008], 'Lait de coco': [18041, 0.88], 'Crème fraîche légère 15 %': [19431], 'Sauce tomate nature': [25525],
  'Tortilla de blé': [7815], 'Petits pois, cuits': [20326], 'Cacao en poudre non sucré': [18100], 'Granola': [32145], 'Kiwi': [13021],
  'Haricots rouges, cuits': [20503], 'Poivron': [20041], 'Oignon': [20034], 'Nouilles de blé, cuites': [9811, 0.84], 'Sauce soja': [11104],
  'Salade verte': [20031], 'Parmesan': [12120], 'Pain à burger': [7259], 'Galette de riz soufflé': [7352], 'Cottage cheese': [19641],
  'Ananas': [13002], 'Yaourt grec 0 %': [19663], 'Noix': [15005], 'Fromage frais léger': [12069], 'Champignons de Paris': [20056],
  'Crevettes cuites décortiquées': [10033], 'Épinards, cuits': [20336],
};
/** Détail pour 100 g d'un aliment de base, pris dans la table Ciqual chargée. */
export function detailDeBase(nom: string, ciq: Aliment[]): Nutriments | undefined {
  const c = CIQUAL_DE_BASE[nom];
  return c && multiplier(ciq.find((a) => a.id === `ciqual:${c[0]}`)?.n, c[1] ?? 1);
}

const sansAccents = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export function chercherLocal(texte: string, connus: Aliment[]) {
  const mots = sansAccents(texte).split(/\s+/).filter(Boolean);
  const vus = new Set<string>();
  return [...connus, ...ALIMENTS_DE_BASE].filter((a) => {
    if (vus.has(a.id)) return false;
    const t = sansAccents(`${a.nom} ${a.marque ?? ''}`);
    const ok = mots.every((m) => t.includes(m));
    if (ok) vus.add(a.id);
    return ok;
  }).slice(0, 8);
}

/** Valeurs pour une quantité : grammes, ou nombre de portions pour un aliment compté en portions. */
export function pour(a: Aliment, quantite: number) {
  const k = a.unite === 'portion' ? quantite : quantite / 100;
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return { kcal: Math.round(a.kcal * k), proteines: r1(a.proteines * k), glucides: r1(a.glucides * k), lipides: r1(a.lipides * k), fibres: r1((a.fibres ?? 0) * k), n: multiplier(a.n, k) };
}
