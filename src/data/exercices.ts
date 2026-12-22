// Catalogue d'exercices. Les identifiants reprennent ceux de Hevy pour que l'historique importé
// retombe sur les bons exercices. Images : free-exercise-db (domaine public, licence Unlicense).

export type Muscle =
  | 'pecs' | 'dorsaux' | 'trapezes' | 'epaules' | 'arriere-epaules' | 'biceps' | 'triceps' | 'avant-bras'
  | 'abdos' | 'quadriceps' | 'ischios' | 'fessiers' | 'adducteurs' | 'mollets' | 'cardio';

export const NOM_MUSCLE: Record<Muscle, string> = {
  pecs: 'Pectoraux', dorsaux: 'Dos', trapezes: 'Trapèzes', epaules: 'Épaules', 'arriere-epaules': 'Arrière d’épaules',
  biceps: 'Biceps', triceps: 'Triceps', 'avant-bras': 'Avant-bras', abdos: 'Abdos', quadriceps: 'Quadriceps',
  ischios: 'Ischios', fessiers: 'Fessiers', adducteurs: 'Adducteurs', mollets: 'Mollets', cardio: 'Cardio',
};

export type TypeCharge = 'charge' | 'pdc' | 'leste' | 'duree';

export interface Exercice {
  id: string;
  nom: string;
  principaux: Muscle[];
  secondaires: Muscle[];
  type: TypeCharge;
  image?: string;          // dossier dans free-exercise-db
  conseils: string[];
  perso?: boolean;         // créé par toi
  photo?: string;          // image choisie par toi (data:…)
}

const IMG = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
/** Photo de départ et photo d'arrivée du mouvement (une seule pour un exercice à toi, ou aucune). */
export const imagesExercice = (e: Exercice) => (e.photo ? [e.photo] : e.image ? [`${IMG}${e.image}/0.jpg`, `${IMG}${e.image}/1.jpg`] : []);
export const lienVideo = (e: Exercice) => `https://www.youtube.com/results?search_query=${encodeURIComponent(e.nom + ' technique')}`;

const E = (id: string, nom: string, principaux: Muscle[], secondaires: Muscle[], type: TypeCharge, image: string | undefined, conseils: string[]): Exercice =>
  ({ id, nom, principaux, secondaires, type, image, conseils });

export const EXERCICES: Exercice[] = [
  // --- Pecs & triceps
  E('392887AA', 'Pompes', ['pecs'], ['triceps', 'epaules'], 'pdc', 'Pushups', [
    'Mains un peu plus larges que les épaules, corps gainé de la tête aux talons.',
    'Descends la poitrine près du sol, coudes à environ 45° du corps.',
    'Pousse fort en gardant le bassin aligné.']),
  E('0FBF7195', 'Développé couché (Smith)', ['pecs'], ['triceps', 'epaules'], 'charge', 'Smith_Machine_Bench_Press', [
    'Omoplates serrées et basses, pieds bien à plat.',
    'Descends la barre au bas des pecs en 2 secondes, coudes à 45–60°.',
    'Pousse sans décoller les fesses du banc.']),
  E('3A6FA3D1', 'Développé incliné (Smith)', ['pecs'], ['epaules', 'triceps'], 'charge', 'Smith_Machine_Incline_Bench_Press', [
    'Banc à 30° environ : plus haut, ce sont surtout les épaules qui travaillent.',
    'Barre vers le haut des pecs, omoplates serrées.',
    'Contrôle la descente, ne rebondis pas.']),
  E('78683336', 'Écarté (machine)', ['pecs'], [], 'charge', 'Butterfly', [
    'Dos collé au dossier, coudes légèrement fléchis et fixes.',
    'Ramène les bras en « serrant » la poitrine, marque 1 seconde.',
    'Reviens lentement jusqu’à sentir l’étirement.']),
  E('94B7239B', 'Extension triceps à la corde', ['triceps'], [], 'charge', 'Triceps_Pushdown_-_Rope_Attachment', [
    'Coudes collés au corps, seuls les avant-bras bougent.',
    'En bas, écarte la corde et tends complètement les bras.',
    'Remonte lentement sans laisser les coudes avancer.']),
  E('28BB4A95', 'Dips triceps', ['triceps'], ['pecs', 'epaules'], 'pdc', 'Dips_-_Triceps_Version', [
    'Buste droit pour cibler les triceps.',
    'Descends jusqu’à ce que les bras fassent environ 90°.',
    'Pousse sans verrouiller brutalement les coudes.']),
  // --- Dos & biceps
  E('D2387AB1', 'Tirage bras tendus (poulie)', ['dorsaux'], [], 'charge', 'Straight-Arm_Pulldown', [
    'Bras presque tendus, léger penché vers l’avant.',
    'Ramène la barre ou la corde vers les cuisses en serrant le dos.',
    'Remonte lentement jusqu’au niveau des yeux.']),
  E('1B2B1E7C', 'Tractions', ['dorsaux'], ['biceps', 'arriere-epaules'], 'pdc', 'Pullups', [
    'Mains un peu plus larges que les épaules, bras tendus en bas.',
    'Tire les coudes vers les hanches, poitrine vers la barre.',
    'Redescends lentement (2–3 s), sans balancer.']),
  E('729237D1', 'Tractions lestées', ['dorsaux'], ['biceps', 'arriere-epaules'], 'leste', 'Weighted_Pull_Ups', [
    'Même technique que les tractions : amplitude complète.',
    'Ajoute du poids seulement si tu fais 8 tractions propres.',
    'Ceinture ou haltère entre les pieds, sans balancer.']),
  E('1DF4A847', 'Rowing assis (machine)', ['dorsaux', 'trapezes'], ['biceps', 'arriere-epaules'], 'charge', 'Seated_Cable_Rows', [
    'Poitrine contre l’appui ou buste droit, épaules basses.',
    'Tire les coudes vers l’arrière et serre les omoplates 1 seconde.',
    'Reviens bras tendus sans arrondir le dos.']),
  E('23E92538', 'Rowing penché (haltère)', ['dorsaux', 'trapezes'], ['biceps', 'arriere-epaules'], 'charge', 'Bent_Over_Two-Dumbbell_Row', [
    'Buste penché à 45°, dos plat, genoux légèrement fléchis.',
    'Tire les haltères vers les hanches, coudes près du corps.',
    'Redescends lentement sans arrondir le bas du dos.']),
  E('455064bc-cde1-4e70-bacc-0bb5d79f3478', 'Biceps banc debout', ['biceps'], ['avant-bras'], 'charge', 'Preacher_Curl', [
    'Bras bien posés sur le pupitre, aisselles calées.',
    'Monte sans décoller les coudes, serre en haut.',
    'Descends lentement jusqu’à presque tendre les bras.']),
  E('ADA8623C', 'Curl biceps (poulie)', ['biceps'], ['avant-bras'], 'charge', 'Standing_Biceps_Cable_Curl', [
    'Coudes fixes le long du corps.',
    'Monte en tournant légèrement les poignets vers l’extérieur.',
    'Garde la tension en bas, ne laisse pas la charge tomber.']),
  // --- Épaules
  E('B09A1304', 'Développé militaire (Smith)', ['epaules'], ['triceps'], 'charge', 'Smith_Machine_Overhead_Shoulder_Press', [
    'Assis, dos contre le dossier, barre devant le visage.',
    'Pousse jusqu’au-dessus de la tête sans cambrer.',
    'Redescends au niveau du menton.']),
  E('422B08F1', 'Élévation latérale (haltère)', ['epaules'], [], 'charge', 'Side_Lateral_Raise', [
    'Léger penché en avant, coudes un peu fléchis.',
    'Monte les bras sur les côtés jusqu’aux épaules, pas plus haut.',
    'Pense « écarter » plutôt que « monter », redescends lentement.']),
  E('BE289E45', 'Élévation latérale (poulie)', ['epaules'], [], 'charge', 'Cable_Seated_Lateral_Raise', [
    'Poulie basse, câble qui passe devant le corps.',
    'Monte jusqu’à hauteur d’épaule, coude légèrement fléchi.',
    'Tension continue : pas de pause en bas.']),
  E('9264ADA1', 'Oiseau un bras (poulie)', ['arriere-epaules'], ['trapezes'], 'charge', 'Cable_Rear_Delt_Fly', [
    'Poulie à hauteur d’épaule, bras presque tendu.',
    'Ouvre le bras vers l’arrière en gardant l’épaule basse.',
    'Charge légère, mouvement lent et contrôlé.']),
  // --- Jambes
  E('213AB238', 'Vélo (échauffement)', ['cardio'], ['quadriceps'], 'duree', 'Recumbent_Bike', [
    '5 minutes à allure facile pour chauffer les genoux.',
    'Tu dois pouvoir parler en pédalant.']),
  E('75A4F6C4', 'Leg extension', ['quadriceps'], [], 'charge', 'Leg_Extensions', [
    'Genou aligné avec l’axe de la machine.',
    'Tends complètement et serre 1 seconde en haut.',
    'Redescends lentement.']),
  E('B8127AD1', 'Leg curl allongé', ['ischios'], [], 'charge', 'Lying_Leg_Curls', [
    'Hanches collées au banc pendant tout le mouvement.',
    'Ramène les talons vers les fesses.',
    'Redescends en 2–3 secondes.']),
  E('1E42FD5F', 'Hack squat', ['quadriceps'], ['fessiers', 'ischios'], 'charge', 'Hack_Squat', [
    'Dos et tête collés au dossier, pieds largeur d’épaules.',
    'Descends jusqu’à ce que les cuisses soient au moins parallèles.',
    'Pousse dans tout le pied, genoux dans l’axe des orteils.']),
  E('C7973E0E', 'Presse à cuisses', ['quadriceps'], ['fessiers', 'ischios'], 'charge', 'Leg_Press', [
    'Bas du dos collé au siège tout le long.',
    'Descends jusqu’à 90° aux genoux sans décoller les fesses.',
    'Ne verrouille pas les genoux en haut.']),
  E('8BEBFED6', 'Adducteurs (machine)', ['adducteurs'], [], 'charge', 'Thigh_Adductor', [
    'Dos contre le dossier, mouvement lent.',
    'Serre 1 seconde quand les jambes se rejoignent.']),
  // --- Extras utiles
  E('lat-pulldown', 'Tirage vertical', ['dorsaux'], ['biceps'], 'charge', 'Wide-Grip_Lat_Pulldown', [
    'Poitrine sortie, tire la barre vers le haut des pecs.',
    'Coudes vers le bas et l’arrière.',
    'Remonte lentement bras tendus.']),
  E('rdl', 'Soulevé de terre roumain', ['ischios'], ['fessiers', 'trapezes'], 'charge', 'Romanian_Deadlift', [
    'Jambes presque tendues, dos plat.',
    'Recule les hanches, barre le long des cuisses jusqu’à mi-tibias.',
    'Remonte en poussant les hanches vers l’avant.']),
  E('calf', 'Mollets debout', ['mollets'], [], 'charge', 'Standing_Calf_Raises', [
    'Monte le plus haut possible, pause 1 seconde.',
    'Descends sous le niveau de la marche pour étirer.']),
  E('plank', 'Gainage', ['abdos'], [], 'duree', 'Plank', [
    'Coudes sous les épaules, corps aligné.',
    'Serre les fesses et le ventre, respire normalement.']),
  E('cable-crunch', 'Crunch à la poulie', ['abdos'], [], 'charge', 'Cable_Crunch', [
    'À genoux, corde derrière la tête.',
    'Enroule le buste vers les genoux en contractant les abdos.']),
  E('hammer', 'Curl marteau', ['biceps', 'avant-bras'], [], 'charge', 'Hammer_Curls', [
    'Paumes face à face, coudes fixes.',
    'Monte sans balancer le buste.']),
  E('db-bench', 'Développé couché haltères', ['pecs'], ['triceps', 'epaules'], 'charge', 'Dumbbell_Bench_Press', [
    'Omoplates serrées, haltères au-dessus de la poitrine.',
    'Descends sur les côtés des pecs, coudes à 45°.']),
  E('run', 'Course à pied', ['cardio'], [], 'duree', undefined, [
    'Footing : allure où tu peux parler.',
    'Augmente le volume de 10 % par semaine maximum.']),
];

const parId = new Map(EXERCICES.map((e) => [e.id, e]));
/** Exercices créés dans l'appli, chargés au démarrage (voir lib/exercicesPerso.ts). */
let perso = new Map<string, Exercice>();
export const definirPerso = (liste: Exercice[]) => { perso = new Map(liste.map((e) => [e.id, e])); };
export const vignette = (e: Exercice) => { const i = imagesExercice(e); return i[1] ?? i[0]; };
export function exercice(id: string, nomSecours = 'Exercice'): Exercice {
  return parId.get(id) ?? perso.get(id) ?? { id, nom: nomSecours, principaux: [], secondaires: [], type: 'charge', conseils: [] };
}

/** Retrouve un exercice à partir d'un nom Hevy (français ou anglais) quand l'id n'est pas connu. */
const ALIAS: Record<string, string> = {
  'push up': '392887AA', pompes: '392887AA',
  'bench press (smith machine)': '0FBF7195', 'développé couché (machine smith)': '0FBF7195',
  'incline bench press (smith machine)': '3A6FA3D1', 'développé couché incliné (machine smith)': '3A6FA3D1',
  'chest fly (machine)': '78683336', 'écarté (machine)': '78683336',
  'triceps rope pushdown': '94B7239B', 'extension triceps corde': '94B7239B',
  'triceps dip': '28BB4A95', 'dips triceps': '28BB4A95',
  'straight arm lat pulldown (cable)': 'D2387AB1', 'tirage poitrine bras tendus (poulie)': 'D2387AB1',
  'pull up': '1B2B1E7C', tractions: '1B2B1E7C',
  'pull up (weighted)': '729237D1', 'tractions (lesté)': '729237D1',
  'seated row (machine)': '1DF4A847', 'rowing assis (machine)': '1DF4A847',
  'bent over row (dumbbell)': '23E92538', 'rowing penché (haltère)': '23E92538',
  'biceps banc debout': '455064bc-cde1-4e70-bacc-0bb5d79f3478',
  'bicep curl (cable)': 'ADA8623C', 'curl biceps (poulie)': 'ADA8623C',
  'overhead press (smith machine)': 'B09A1304', 'développé militaire (machine smith)': 'B09A1304',
  'lateral raise (dumbbell)': '422B08F1', 'élévation latérale (haltère)': '422B08F1',
  'lateral raise (cable)': 'BE289E45', 'élévation latérale (poulie)': 'BE289E45',
  'reverse fly single arm (cable)': '9264ADA1', 'oiseau un bras (poulie)': '9264ADA1',
  spinning: '213AB238', 'leg extension (machine)': '75A4F6C4', 'lying leg curl (machine)': 'B8127AD1',
  'hack squat (machine)': '1E42FD5F', 'leg press (machine)': 'C7973E0E', 'hip adduction (machine)': '8BEBFED6',
  'lat pulldown (cable)': 'lat-pulldown', 'romanian deadlift (barbell)': 'rdl', plank: 'plank', 'hammer curl (dumbbell)': 'hammer',
};
export function idDepuisNom(nom: string) {
  const n = nom.trim().toLowerCase();
  return ALIAS[n] ?? EXERCICES.find((e) => e.nom.toLowerCase() === n)?.id ?? `hevy:${n}`;
}
