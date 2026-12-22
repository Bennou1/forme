// Modèle de données de l'appli. Chaque enregistrement porte `maj` (horodatage ms)
// pour que la future synchro iPhone ↔ Mac garde toujours la version la plus récente.

export type Repas = 'petitdej' | 'dejeuner' | 'gouter' | 'diner';
export const REPAS: { id: Repas; nom: string }[] = [
  { id: 'petitdej', nom: 'Petit-déjeuner' },
  { id: 'dejeuner', nom: 'Déjeuner' },
  { id: 'gouter', nom: 'Goûter' },
  { id: 'diner', nom: 'Dîner' },
];

/** Nutriments détaillés (unités : voir lib/nutriments.ts). */
export type CleNutriment =
  | 'sucres' | 'amidon' | 'satures' | 'mono' | 'poly' | 'ala' | 'epa' | 'dha' | 'cholesterol' | 'sel' | 'sodium'
  | 'potassium' | 'calcium' | 'magnesium' | 'phosphore' | 'fer' | 'zinc' | 'iode' | 'selenium'
  | 'vitA' | 'vitD' | 'vitE' | 'vitK' | 'vitC' | 'b1' | 'b2' | 'b3' | 'b5' | 'b6' | 'b9' | 'b12' | 'eau' | 'alcool';
export type Nutriments = Partial<Record<CleNutriment, number>>;

/** Valeurs nutritionnelles pour 100 g (ou 100 ml), ou pour 1 portion quand `unite` vaut 'portion'. */
export interface Macros100 {
  kcal: number;
  proteines: number;
  glucides: number;
  lipides: number;
  fibres?: number;
  n?: Nutriments;
}

export interface Aliment extends Macros100 {
  id: string;              // code-barres, ou "perso:<uuid>"
  nom: string;
  marque?: string;
  source: 'openfoodfacts' | 'perso' | 'recette' | 'ciqual' | 'fastfood' | 'photo';
  portions?: { nom: string; grammes: number }[];
  /** 'portion' : valeurs données pour 1 portion vendue (fast-food), la quantité se compte en portions. */
  unite?: 'portion';
  categorie?: string;
  nutriscore?: string;     // a à e
  nova?: number;           // 1 à 4
  populaire?: number;      // nombre de scans Open Food Facts
  maj: number;
}

export interface EntreeRepas {
  id: string;
  date: string;            // AAAA-MM-JJ (jour local)
  repas: Repas;
  alimentId: string;
  nom: string;
  grammes: number;
  // Valeurs figées au moment de l'ajout (pour la quantité saisie)
  kcal: number;
  proteines: number;
  glucides: number;
  lipides: number;
  fibres: number;
  n?: Nutriments;          // détail figé pour la quantité saisie
  unite?: 'portion';       // grammes = nombre de portions
  maj: number;
  supprime?: boolean;
}

export interface Serie {
  kg: number | null;       // null = poids du corps
  reps: number | null;
  duree?: number | null;   // secondes (cardio)
  faite: boolean;
}

export interface ExerciceSeance {
  exerciceId: string;      // id du catalogue (voir data/exercices.ts)
  nom: string;
  series: Serie[];
  note?: string;
}

export interface Seance {
  id: string;
  titre: string;
  routineId?: string;
  debut: number;           // ms
  fin?: number;            // ms ; absent = en cours
  exercices: ExerciceSeance[];
  source: 'app' | 'hevy';
  maj: number;
  supprime?: boolean;
}

export interface Routine {
  id: string;
  titre: string;
  exercices: { exerciceId: string; nom: string; series: { kg: number | null; reps: number | null; duree?: number | null }[] }[];
  creee?: number;          // ms ; créée ou modifiée dans l'appli (absent : reprise de Hevy)
  maj: number;
  supprime?: boolean;
}

export type TypeCourse = 'footing' | 'fractionne' | 'tempo' | 'longue' | 'competition' | 'trail' | 'tapis';

export interface Course {
  id: string;
  date: string;            // AAAA-MM-JJ
  type: TypeCourse;
  distanceKm: number;
  dureeMin: number;
  fcMoy?: number;          // fréquence cardiaque moyenne (montre)
  kcalMontre?: number;     // calories affichées par la montre (brutes)
  ressenti?: number;       // 1 (facile) à 5 (à fond)
  note?: string;
  source?: 'montre' | 'strava';  // importée automatiquement (montre Garmin → intervals.icu)
  maj: number;
  supprime?: boolean;
}

export interface Pesee {
  date: string;            // AAAA-MM-JJ
  kg: number;
  maj: number;
}

export type Sexe = 'homme' | 'femme';
export type Rythme = 'doux' | 'moyen' | 'rapide';

export interface Profil {
  prenom: string;
  sexe: Sexe;
  age: number;
  tailleCm: number;
  masseGrassePct: number;  // estimation
  pasParJour: number;
  seancesMuscuParSemaine: number;
  sortiesCourseParSemaine: number;
  journeeAssise: boolean;
  objectif: 'seche' | 'maintien' | 'masse';
  rythme: Rythme;
  maj: number;
}

export interface Objectifs {
  kcal: number;
  proteines: number;
  glucides: number;
  lipides: number;
  fibres: number;
  depense: number;         // dépense totale estimée du jour (sport compris)
  base: number;            // objectif kcal d'un jour sans sport
  sport: { kcal: number; detail: { nom: string; kcal: number }[] };
  explication: string[];
  ajusteLe?: string;       // date du dernier ajustement automatique
}

/** Ingrédient d'une recette perso : valeurs pour 100 g recopiées au moment de l'ajout. */
export interface IngredientRecette extends Macros100 {
  alimentId: string;
  nom: string;
  grammes: number;
}

export interface RecettePerso {
  id: string;
  titre: string;
  repas: Repas;
  minutes: number;
  rendement: number;       // nombre de portions que donne la recette
  ingredients: IngredientRecette[];
  etapes: string[];
  photo?: Blob;
  maj: number;
  supprime?: boolean;
}
