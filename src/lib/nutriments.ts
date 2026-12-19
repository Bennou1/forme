// Les nutriments détaillés et leurs repères journaliers.
// Repères : Anses 2021 (références nutritionnelles, homme adulte 18-64 ans), OMS pour le sel.
import type { CleNutriment, Nutriments } from './types';

export type Groupe = 'Glucides' | 'Lipides' | 'Minéraux' | 'Vitamines' | 'Autres';
export interface InfoNutriment {
  cle: CleNutriment;
  nom: string;
  unite: 'g' | 'mg' | 'µg';
  groupe: Groupe;
  /** Repère journalier ; `max` : à ne pas dépasser plutôt qu'à atteindre. */
  repere?: number | ((kcal: number) => number);
  max?: boolean;
  note?: string;
}

export const NUTRIMENTS: InfoNutriment[] = [
  { cle: 'sucres', nom: 'Sucres', unite: 'g', groupe: 'Glucides', repere: 100, max: true, note: 'Anses : max 100 g de sucres par jour' },
  { cle: 'amidon', nom: 'Amidon', unite: 'g', groupe: 'Glucides' },
  { cle: 'satures', nom: 'AG saturés', unite: 'g', groupe: 'Lipides', repere: (k) => (k * 0.12) / 9, max: true, note: 'Anses : max 12 % des calories' },
  { cle: 'mono', nom: 'AG mono-insaturés', unite: 'g', groupe: 'Lipides' },
  { cle: 'poly', nom: 'AG polyinsaturés', unite: 'g', groupe: 'Lipides' },
  { cle: 'ala', nom: 'Oméga-3 (ALA)', unite: 'g', groupe: 'Lipides', repere: (k) => (k * 0.01) / 9, note: 'Anses : 1 % des calories' },
  { cle: 'epa', nom: 'Oméga-3 EPA', unite: 'g', groupe: 'Lipides' },
  { cle: 'dha', nom: 'Oméga-3 DHA', unite: 'g', groupe: 'Lipides', repere: 0.25, note: 'Anses : 250 mg par jour' },
  { cle: 'cholesterol', nom: 'Cholestérol', unite: 'mg', groupe: 'Lipides' },
  { cle: 'sel', nom: 'Sel', unite: 'g', groupe: 'Minéraux', repere: 5, max: true, note: 'OMS : max 5 g par jour' },
  { cle: 'sodium', nom: 'Sodium', unite: 'mg', groupe: 'Minéraux' },
  { cle: 'potassium', nom: 'Potassium', unite: 'mg', groupe: 'Minéraux', repere: 3500 },
  { cle: 'calcium', nom: 'Calcium', unite: 'mg', groupe: 'Minéraux', repere: 1000 },
  { cle: 'magnesium', nom: 'Magnésium', unite: 'mg', groupe: 'Minéraux', repere: 420 },
  { cle: 'phosphore', nom: 'Phosphore', unite: 'mg', groupe: 'Minéraux', repere: 700 },
  { cle: 'fer', nom: 'Fer', unite: 'mg', groupe: 'Minéraux', repere: 11 },
  { cle: 'zinc', nom: 'Zinc', unite: 'mg', groupe: 'Minéraux', repere: 11.7 },
  { cle: 'iode', nom: 'Iode', unite: 'µg', groupe: 'Minéraux', repere: 150 },
  { cle: 'selenium', nom: 'Sélénium', unite: 'µg', groupe: 'Minéraux', repere: 70 },
  { cle: 'vitA', nom: 'Vitamine A', unite: 'µg', groupe: 'Vitamines', repere: 750 },
  { cle: 'vitD', nom: 'Vitamine D', unite: 'µg', groupe: 'Vitamines', repere: 15 },
  { cle: 'vitE', nom: 'Vitamine E', unite: 'mg', groupe: 'Vitamines', repere: 10.5 },
  { cle: 'vitK', nom: 'Vitamine K1', unite: 'µg', groupe: 'Vitamines', repere: 79 },
  { cle: 'vitC', nom: 'Vitamine C', unite: 'mg', groupe: 'Vitamines', repere: 110 },
  { cle: 'b1', nom: 'Vitamine B1', unite: 'mg', groupe: 'Vitamines', repere: 1.5 },
  { cle: 'b2', nom: 'Vitamine B2', unite: 'mg', groupe: 'Vitamines', repere: 1.6 },
  { cle: 'b3', nom: 'Vitamine B3 (PP)', unite: 'mg', groupe: 'Vitamines', repere: 17 },
  { cle: 'b5', nom: 'Vitamine B5', unite: 'mg', groupe: 'Vitamines', repere: 5.8 },
  { cle: 'b6', nom: 'Vitamine B6', unite: 'mg', groupe: 'Vitamines', repere: 1.8 },
  { cle: 'b9', nom: 'Vitamine B9 (folates)', unite: 'µg', groupe: 'Vitamines', repere: 330 },
  { cle: 'b12', nom: 'Vitamine B12', unite: 'µg', groupe: 'Vitamines', repere: 4 },
  { cle: 'eau', nom: 'Eau', unite: 'g', groupe: 'Autres' },
  { cle: 'alcool', nom: 'Alcool', unite: 'g', groupe: 'Autres' },
];
export const INFO = Object.fromEntries(NUTRIMENTS.map((x) => [x.cle, x])) as Record<CleNutriment, InfoNutriment>;
export const GROUPES: Groupe[] = ['Glucides', 'Lipides', 'Minéraux', 'Vitamines', 'Autres'];

export function repere(x: InfoNutriment, kcal: number) {
  return typeof x.repere === 'function' ? x.repere(kcal) : x.repere;
}

export function multiplier(n: Nutriments | undefined, k: number): Nutriments | undefined {
  if (!n) return undefined;
  const r: Nutriments = {};
  for (const [c, v] of Object.entries(n) as [CleNutriment, number][]) if (v != null) r[c] = Math.round(v * k * 1000) / 1000;
  return r;
}

/** Somme de plusieurs détails (une clé absente partout reste absente). */
export function additionner(liste: (Nutriments | undefined)[]): Nutriments {
  const r: Nutriments = {};
  for (const n of liste) if (n) for (const [c, v] of Object.entries(n) as [CleNutriment, number][]) if (v != null) r[c] = (r[c] ?? 0) + v;
  return r;
}

export function formatNutriment(v: number, unite: string) {
  const d = v >= 100 ? 0 : v >= 10 ? 1 : v >= 1 ? 1 : 2;
  return `${v.toLocaleString('fr-FR', { maximumFractionDigits: d })} ${unite}`;
}
