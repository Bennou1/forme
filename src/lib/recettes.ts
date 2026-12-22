// Vue commune des recettes : celles de l'appli et les tiennes (« Mes recettes »).
import { RECETTES, type Recette } from '../data/recettes';
import { ALIMENTS_DE_BASE, chargerCiqual, detailDeBase, pour } from './aliments';
import { additionner, multiplier } from './nutriments';
import type { Aliment, Macros100, RecettePerso, Repas } from './types';

export interface RecetteVue {
  id: string;
  lien: string;
  titre: string;
  repas: Repas;
  minutes: number;
  rendement: number;
  image: string | null;
  ingredients: { nom: string; grammes: number; detail?: string; m: Macros100 }[];
  etapes: string[];
  perso?: RecettePerso;
}

const base = new Map(ALIMENTS_DE_BASE.map((a) => [a.nom, a]));
const VIDE: Macros100 = { kcal: 0, proteines: 0, glucides: 0, lipides: 0, fibres: 0 };
export const urlImage = (src?: string) => (!src ? null : /^(https?:|blob:|data:)/.test(src) ? src : `${import.meta.env.BASE_URL}${src}`);

export function vueIntegree(r: Recette): RecetteVue {
  return {
    id: r.id, lien: `#/recettes/${r.id}`, titre: r.titre, repas: r.repas, minutes: r.minutes, rendement: 1, image: urlImage(r.image),
    ingredients: r.ingredients.map((i) => ({ nom: i.nom, grammes: i.grammes, detail: i.detail, m: base.get(i.nom) ?? VIDE })),
    etapes: r.etapes,
  };
}

export function vuePerso(r: RecettePerso, image: string | null): RecetteVue {
  return {
    id: r.id, lien: `#/recettes/perso/${r.id}`, titre: r.titre, repas: r.repas, minutes: r.minutes, rendement: Math.max(1, r.rendement), image,
    ingredients: r.ingredients.map((i) => ({ nom: i.nom, grammes: i.grammes, m: i })), etapes: r.etapes, perso: r,
  };
}

export const VUES_INTEGREES = RECETTES.map(vueIntegree);

/** Valeurs pour `portions` portions (la recette en donne `rendement`). */
export function macrosVue(v: { ingredients: { grammes: number; m: Macros100 }[]; rendement: number }, portions = 1) {
  const k = portions / Math.max(1, v.rendement);
  const t = { kcal: 0, proteines: 0, glucides: 0, lipides: 0, fibres: 0, grammes: 0 };
  for (const i of v.ingredients) {
    const m = pour({ ...i.m, fibres: i.m.fibres ?? 0 } as Aliment, i.grammes * k);
    t.kcal += m.kcal; t.proteines += m.proteines; t.glucides += m.glucides; t.lipides += m.lipides; t.fibres += m.fibres; t.grammes += i.grammes * k;
  }
  return t;
}

/** La recette vue comme un aliment (valeurs pour 100 g), pour l'ajouter au journal. */
export function commeAliment(v: RecetteVue): Aliment {
  const un = macrosVue(v, 1);
  const g = Math.max(1, un.grammes);
  return {
    id: `recette:${v.perso ? 'perso:' : ''}${v.id}`, nom: v.titre, source: 'recette', maj: Date.now(),
    kcal: (un.kcal / g) * 100, proteines: (un.proteines / g) * 100, glucides: (un.glucides / g) * 100, lipides: (un.lipides / g) * 100, fibres: (un.fibres / g) * 100,
    portions: [{ nom: '1 portion', grammes: Math.round(un.grammes) }],
    n: v.ingredients.some((i) => i.m.n) ? multiplier(additionner(v.ingredients.map((i) => multiplier(i.m.n, i.grammes / 100))), 100 / Math.max(1, v.ingredients.reduce((s, i) => s + i.grammes, 0))) : undefined,
  };
}

/** La même recette avec les vitamines et minéraux de chaque ingrédient (table Ciqual pour les aliments de base). */
export async function avecDetail(v: RecetteVue): Promise<RecetteVue> {
  if (v.ingredients.every((i) => i.m.n)) return v;
  const ciq = await chargerCiqual().catch(() => []);
  return { ...v, ingredients: v.ingredients.map((i) => (i.m.n ? i : { ...i, m: { ...i.m, n: detailDeBase(i.nom, ciq) } })) };
}
