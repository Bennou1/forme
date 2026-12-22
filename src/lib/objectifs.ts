// Calcul des objectifs nutritionnels.
// Références :
//  - Métabolisme de base : Mifflin-St Jeor (1990) et Katch-McArdle (masse maigre), moyenne des deux
//    car la masse grasse est une estimation.
//  - Dépense d'activité : pas quotidiens, effet thermique des aliments ≈ 10 %.
//  - Sport, ajouté le jour même : course = équation ACSM (coût net ≈ 1 kcal/kg/km), ou calories de la montre
//    moins le repos ; muscu = travail mécanique des séries faites (voir bilanMuscu), pas la durée.
//  - Rythme de sèche : 0,5 à 1 % du poids par semaine pour préserver le muscle (Helms et al., 2014).
//  - Protéines : 1,6–2,2 g/kg (Morton et al., 2018 ; ISSN) ; en déficit on vise le haut (≈ 2,1 g/kg).
//  - Lipides : ≥ 0,8 g/kg (≈ 25–30 % des calories) ; fibres : 14 g / 1 000 kcal, au moins 30 g (ANSES).
//  - Ajustement : chaque semaine la dépense réelle est recalculée à partir de l'apport moyen et de la
//    tendance du poids (≈ 7 700 kcal par kg), comme le font les applis de suivi « adaptatives ».
import type { Course, EntreeRepas, Objectifs, Pesee, Profil, Seance } from './types';
import { exercice, type TypeCharge } from '../data/exercices';

const KCAL_PAR_KG = 7700;
const arrondi = (x: number, pas: number) => Math.round(x / pas) * pas;

export function baseMetabolique(p: Profil, poids: number) {
  const mifflin = 10 * poids + 6.25 * p.tailleCm - 5 * p.age + (p.sexe === 'homme' ? 5 : -161);
  const masseMaigre = poids * (1 - p.masseGrassePct / 100);
  const katch = 370 + 21.6 * masseMaigre;
  return { mifflin, katch, masseMaigre, bmr: (mifflin + katch) / 2 };
}

export function depenseEstimee(p: Profil, poids: number) {
  const { bmr } = baseMetabolique(p, poids);
  const pas = p.pasParJour * 0.00072 * poids * 0.5;                // ≈ 0,5 kcal/kg/km net, foulée ≈ 0,72 m
  const muscu = ((5 - 1) * poids * 1.0 * p.seancesMuscuParSemaine) / 7;        // moyenne prévue (pour info)
  const course = ((9.8 - 1) * poids * 0.6 * p.sortiesCourseParSemaine) / 7;
  const bouger = bmr * (p.journeeAssise ? 0.05 : 0.12);            // petits mouvements hors pas
  const repos = (bmr + pas + bouger) / 0.9;                        // journée sans sport, digestion comprise
  return { bmr, pas, muscu, course, bouger, repos, total: (bmr + pas + bouger + muscu + course) / 0.9 };
}

/** Course : équation ACSM (coût net ≈ 1 kcal par kg et par km). Avec les calories de la montre, on retire le repos. */
export function kcalCourse(c: Course, poids: number, bmr: number) {
  if (c.kcalMontre) return Math.max(0, Math.round(c.kcalMontre - (bmr / 1440) * c.dureeMin));
  return Math.round(poids * c.distanceKm);
}

// ---------- Muscu : dépense calculée sur la performance (charges × répétitions), pas sur la durée ----------
// Chaque répétition déplace une charge sur une certaine hauteur : c'est un travail mécanique (kg × 9,81 × m).
// Le corps n'en convertit qu'une petite part en mouvement : en musculation, en comptant la récupération après
// la série, il dépense environ 20 fois ce travail (rendement ≈ 5 %). On ajoute un coût par série (gainage,
// essoufflement après l'effort ≈ 3 kcal pour 77 kg). Les temps de repos ne comptent pas.
// Calage : une séance type de 20 séries tombe vers 150–200 kcal, comme les mesures en laboratoire (MET ≈ 3,5).
const RENDEMENT_MUSCU = 0.05;
const KCAL_SERIE_PAR_KG = 0.04;

/** amp : hauteur parcourue par la charge (m) ; corps : part du poids du corps déplacée ; mult : nombre de charges (2 haltères) ; met : exercices en durée. */
interface Meca { amp: number; corps?: number; mult?: number; met?: number }
const MECA: Record<string, Meca> = {
  '392887AA': { amp: 0.35, corps: 0.65 },          // pompes
  '0FBF7195': { amp: 0.4 },                        // développé couché
  '3A6FA3D1': { amp: 0.45 },                       // développé incliné
  '78683336': { amp: 0.4 },                        // écarté machine
  '94B7239B': { amp: 0.35 },                       // extension triceps corde
  '28BB4A95': { amp: 0.4, corps: 0.95 },           // dips
  'D2387AB1': { amp: 0.6 },                        // tirage bras tendus
  '1B2B1E7C': { amp: 0.55, corps: 1 },             // tractions
  '729237D1': { amp: 0.55, corps: 1 },             // tractions lestées (poids du corps + lest)
  '1DF4A847': { amp: 0.4 },                        // rowing assis
  '23E92538': { amp: 0.4 },                        // rowing haltère
  'ADA8623C': { amp: 0.35 },                       // curl poulie
  'B09A1304': { amp: 0.45 },                       // développé militaire
  '422B08F1': { amp: 0.5, mult: 2 },               // élévations latérales : un haltère dans chaque main
  'BE289E45': { amp: 0.5 },                        // élévation latérale poulie
  '9264ADA1': { amp: 0.45 },                       // oiseau poulie
  '213AB238': { amp: 0, met: 6 },                  // vélo
  '75A4F6C4': { amp: 0.4 },                        // leg extension
  'B8127AD1': { amp: 0.4 },                        // leg curl
  '1E42FD5F': { amp: 0.4, corps: 0.8 },            // hack squat : la charge et le corps montent
  'C7973E0E': { amp: 0.35 },                       // presse à 45°
  '8BEBFED6': { amp: 0.3 },                        // adducteurs
  // Bases ajoutées pour les programmes. mult 2 : un haltère dans chaque main ou chaque jambe à son tour.
  'squat-barre': { amp: 0.55, corps: 0.8 }, 'goblet': { amp: 0.5, corps: 0.8 }, 'squat-pdc': { amp: 0.5, corps: 0.8 },
  'fentes-halteres': { amp: 0.45, corps: 1.6, mult: 4 }, 'fentes-pdc': { amp: 0.45, corps: 1.6 },
  'souleve': { amp: 0.55, corps: 0.5 }, 'hip-thrust': { amp: 0.35, corps: 0.4 }, 'pont-fessier': { amp: 0.25, corps: 0.5 },
  'couche-barre': { amp: 0.4 }, 'incline-halteres': { amp: 0.45, mult: 2 }, 'militaire-halteres': { amp: 0.5, mult: 2 },
  'rowing-un-bras': { amp: 0.45, mult: 2 }, 'curl-halteres': { amp: 0.4, mult: 2 }, 'leg-curl-assis': { amp: 0.4 },
  'pompes-inclinees': { amp: 0.35, corps: 0.45 }, 'dips-banc': { amp: 0.3, corps: 0.6 },
  'superman': { amp: 0.15, corps: 0.4 }, 'crunch': { amp: 0.2, corps: 0.3 }, 'mountain': { amp: 0, met: 8 },
};
const MECA_DEFAUT: Record<TypeCharge, Meca> = { charge: { amp: 0.45 }, pdc: { amp: 0.4, corps: 0.7 }, leste: { amp: 0.5, corps: 1 }, duree: { amp: 0, met: 4 } };

export interface BilanMuscu { kcal: number; series: number; tonnage: number }

/** Dépense d'une séance d'après les séries faites : charges, répétitions et poids du corps déplacé. */
export function bilanMuscu(s: Seance, poids: number): BilanMuscu {
  let joules = 0, kcalFixe = 0, series = 0, tonnage = 0;
  for (const ex of s.exercices) {
    const type = exercice(ex.exerciceId).type;
    const m = MECA[ex.exerciceId] ?? MECA_DEFAUT[type];
    for (const x of ex.series) {
      if (!x.faite) continue;
      series++;
      kcalFixe += KCAL_SERIE_PAR_KG * poids;
      if (m.met) { kcalFixe += (m.met - 1) * poids * Math.min(3600, Math.max(0, x.duree || 0)) / 3600; continue; }
      const reps = Math.min(100, Math.max(0, x.reps || 0));
      const kg = Math.min(500, Math.max(0, x.kg || 0)) * (m.mult ?? 1);
      tonnage += kg * reps;
      joules += (kg + (m.corps ?? 0) * poids) * 9.81 * m.amp * reps;
    }
  }
  return { kcal: Math.min(1000, Math.round(joules / RENDEMENT_MUSCU / 4184 + kcalFixe)), series, tonnage: Math.round(tonnage) };
}

export const kcalMuscu = (s: Seance, poids: number) => (s.fin ? bilanMuscu(s, poids).kcal : 0);

export type Sport = Objectifs['sport'];
export const SANS_SPORT: Sport = { kcal: 0, detail: [] };

export const imc = (p: Profil, poids: number) => poids / (p.tailleCm / 100) ** 2;

/** Garde-fous : pas de déficit avant 18 ans ni en dessous d'un IMC de 18,5, et jamais moins qu'un minimum par jour. */
export const secheBloquee = (p: Profil, poids: number) => (p.age < 18 ? 'mineur' : imc(p, poids) < 18.5 ? 'maigreur' : null);
const PLANCHER = { homme: 1500, femme: 1200 };

export function deficitVise(p: Profil, poids: number) {
  if (p.objectif === 'maintien' || (p.objectif === 'seche' && secheBloquee(p, poids))) return 0;
  const pctSemaine = { doux: 0.005, moyen: 0.0075, rapide: 0.01 }[p.rythme];
  const kgSemaine = poids * pctSemaine;
  const kcalJour = (kgSemaine * KCAL_PAR_KG) / 7;
  return p.objectif === 'seche' ? kcalJour : -Math.min(kcalJour, 300) * 0.6;
}

/** Perte de poids attendue par semaine (kg), une fois les plafonds appliqués. */
export function perteParSemaine(p: Profil, poids: number) {
  const { repos } = depenseEstimee(p, poids);
  return (Math.max(0, Math.min(deficitVise(p, poids), repos * 0.25, repos - PLANCHER[p.sexe])) * 7) / KCAL_PAR_KG;
}

/**
 * Objectifs d'un jour. `reposMesure` : dépense d'un jour sans sport mesurée par l'ajustement hebdo.
 * Les calories du sport du jour s'ajoutent à l'objectif (surtout en glucides, le carburant de l'effort).
 */
export function calculerObjectifs(p: Profil, poids: number, reposMesure?: number, sport: Sport = SANS_SPORT): Objectifs {
  const est = depenseEstimee(p, poids);
  const repos = reposMesure ?? est.repos;
  const deficit = Math.min(deficitVise(p, poids), repos * 0.25); // jamais plus d'un quart de la dépense
  const voulu = arrondi(repos - deficit, 50);
  const base = deficit > 0 ? Math.max(voulu, PLANCHER[p.sexe]) : voulu;
  const bloque = p.objectif === 'seche' ? secheBloquee(p, poids) : null;
  // Protéines et lipides : au-delà d'un IMC de 27, on compte sur le poids correspondant (le gras en plus n'en demande pas).
  const poidsUtile = Math.min(poids, 27 * (p.tailleCm / 100) ** 2);
  const kcal = base + arrondi(sport.kcal, 10);
  const proteines = arrondi(poidsUtile * (p.objectif === 'seche' ? 2.1 : 1.8), 5);
  const lipides = arrondi(Math.max(poidsUtile * 0.85, (base * 0.25) / 9), 5);
  const glucides = arrondi(Math.max(0, (kcal - proteines * 4 - lipides * 9) / 4), 5);
  const fibres = Math.max(30, arrondi((base / 1000) * 14, 1));
  const r = (x: number) => Math.round(x).toLocaleString('fr-FR');
  return {
    kcal, base, sport, proteines, lipides, glucides, fibres, depense: Math.round(repos + sport.kcal),
    explication: [
      `Métabolisme de base ≈ ${r(est.bmr)} kcal (moyenne Mifflin-St Jeor et Katch-McArdle).`,
      reposMesure
        ? `Jour sans sport : dépense mesurée sur tes 3 dernières semaines ≈ ${r(reposMesure)} kcal (ta balance corrige l’estimation chaque lundi).`
        : `Jour sans sport : pas ≈ ${r(est.pas)} kcal · petits mouvements ≈ ${r(est.bouger)} · digestion ≈ 10 % → ≈ ${r(est.repos)} kcal.`,
      `Sport ajouté le jour même : course ≈ 1 kcal par kg et par km (${r(poids)} kcal pour 1 km à ton poids), muscu calculée sur ce que tu soulèves (charges × répétitions, poids du corps compris), ≈ 150 à 200 kcal pour une séance de 20 séries.`,
      bloque ? (bloque === 'mineur'
        ? 'Avant 18 ans, Forme ne propose pas de manger moins : l’objectif stabilise ton poids. Parles-en à un médecin si tu veux en perdre.'
        : 'Ton poids est déjà bas pour ta taille : Forme ne propose pas de manger moins, l’objectif stabilise ton poids.')
      : base > voulu ? `Ton objectif est remonté à ${r(base)} kcal : en dessous, il est difficile de couvrir ses besoins sans suivi médical. La perte sera plus lente.`
      : p.objectif === 'seche'
        ? `Perte de gras, rythme ${p.rythme} : −${r(deficit)} kcal / jour, soit ≈ ${((deficit * 7) / KCAL_PAR_KG).toFixed(2).replace('.', ',')} kg par semaine.`
        : p.objectif === 'masse' ? `Prise de muscle : +${r(-deficit)} kcal / jour pour construire sans prendre trop de gras.`
        : 'Objectif : stabiliser le poids.',
      `Protéines ${proteines} g (≈ ${(proteines / poids).toFixed(1).replace('.', ',')} g/kg), lipides ${lipides} g, fibres ${fibres} g ; le sport ajoute des glucides.`,
    ],
  };
}

/** Poids moyen lissé (moyenne mobile exponentielle, 10 % par jour écoulé : après 3 jours sans pesée, la suivante compte plus). */
export function tendancePoids(pesees: Pesee[]) {
  const tri = [...pesees].sort((a, b) => a.date.localeCompare(b.date));
  let t: number | null = null, avant = '';
  return tri.map((p) => {
    const ecart = avant ? Math.max(1, Math.round((Date.parse(p.date) - Date.parse(avant)) / 86400000)) : 1;
    t = t === null ? p.kg : t + (1 - 0.9 ** ecart) * (p.kg - t);
    avant = p.date;
    return { date: p.date, kg: p.kg, tendance: t };
  });
}

/**
 * Dépense réelle sur une période : apport moyen + (perte de poids tendance × 7 700) / jours.
 * Renvoie null si les données ne suffisent pas (au moins 10 jours notés et 6 pesées).
 */
export function depenseReelle(entrees: EntreeRepas[], pesees: Pesee[], debut: string, fin: string) {
  const jours = new Map<string, number>();
  entrees.filter((e) => e.date >= debut && e.date <= fin).forEach((e) => jours.set(e.date, (jours.get(e.date) ?? 0) + e.kcal));
  const notes = [...jours.values()].filter((k) => k > 800);   // on ignore les jours visiblement incomplets
  const t = tendancePoids(pesees).filter((p) => p.date >= debut && p.date <= fin);
  if (notes.length < 10 || t.length < 6) return null;
  const apport = notes.reduce((a, b) => a + b, 0) / notes.length;
  const nbJours = (Date.parse(t[t.length - 1].date) - Date.parse(t[0].date)) / 86400000;
  if (nbJours < 7) return null;
  const variation = t[t.length - 1].tendance - t[0].tendance;
  return Math.round(apport - (variation * KCAL_PAR_KG) / nbJours);
}

export function totaux(entrees: EntreeRepas[]) {
  return entrees.reduce(
    (t, e) => ({ kcal: t.kcal + e.kcal, proteines: t.proteines + e.proteines, glucides: t.glucides + e.glucides, lipides: t.lipides + e.lipides, fibres: t.fibres + e.fibres }),
    { kcal: 0, proteines: 0, glucides: 0, lipides: 0, fibres: 0 },
  );
}
