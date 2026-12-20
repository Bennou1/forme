// Calcul des objectifs nutritionnels.
// Références :
//  - Métabolisme de base : Mifflin-St Jeor (1990) et Katch-McArdle (masse maigre), moyenne des deux
//    car la masse grasse est une estimation.
//  - Dépense d'activité : pas quotidiens, effet thermique des aliments ≈ 10 %.
//  - Sport, ajouté le jour même : course = équation ACSM (coût net ≈ 1 kcal/kg/km), ou calories de la montre
//    moins le repos ; muscu = MET 5 du Compendium of Physical Activities moins le repos (≈ 4 kcal/kg/h).
//  - Rythme de sèche : 0,5 à 1 % du poids par semaine pour préserver le muscle (Helms et al., 2014).
//  - Protéines : 1,6–2,2 g/kg (Morton et al., 2018 ; ISSN) ; en déficit on vise le haut (≈ 2,1 g/kg).
//  - Lipides : ≥ 0,8 g/kg (≈ 25–30 % des calories) ; fibres : 14 g / 1 000 kcal, au moins 30 g (ANSES).
//  - Ajustement : chaque semaine la dépense réelle est recalculée à partir de l'apport moyen et de la
//    tendance du poids (≈ 7 700 kcal par kg), comme le font les applis de suivi « adaptatives ».
import type { Course, EntreeRepas, Objectifs, Pesee, Profil, Seance } from './types';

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

/** Muscu : MET 5 moins le repos, sur la durée réelle de la séance (plafonnée à 2 h). */
export function kcalMuscu(s: Seance, poids: number) {
  if (!s.fin) return 0;
  return Math.round((5 - 1) * poids * Math.min(2, Math.max(0, (s.fin - s.debut) / 3600000)));
}

export type Sport = Objectifs['sport'];
export const SANS_SPORT: Sport = { kcal: 0, detail: [] };

export function deficitVise(p: Profil, poids: number) {
  if (p.objectif === 'maintien') return 0;
  const pctSemaine = { doux: 0.005, moyen: 0.0075, rapide: 0.01 }[p.rythme];
  const kgSemaine = poids * pctSemaine;
  const kcalJour = (kgSemaine * KCAL_PAR_KG) / 7;
  return p.objectif === 'seche' ? kcalJour : -Math.min(kcalJour, 300) * 0.6;
}

/**
 * Objectifs d'un jour. `reposMesure` : dépense d'un jour sans sport mesurée par l'ajustement hebdo.
 * Les calories du sport du jour s'ajoutent à l'objectif (surtout en glucides, le carburant de l'effort).
 */
export function calculerObjectifs(p: Profil, poids: number, reposMesure?: number, sport: Sport = SANS_SPORT): Objectifs {
  const est = depenseEstimee(p, poids);
  const repos = reposMesure ?? est.repos;
  const base = arrondi(repos - deficitVise(p, poids), 50);
  const kcal = base + arrondi(sport.kcal, 10);
  const proteines = arrondi(poids * (p.objectif === 'seche' ? 2.1 : 1.8), 5);
  const lipides = arrondi(Math.max(poids * 0.85, (base * 0.25) / 9), 5);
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
      `Sport ajouté le jour même : course ≈ 1 kcal par kg et par km (${r(poids)} kcal pour 1 km à ton poids), muscu ≈ ${r(4 * poids)} kcal par heure de séance.`,
      p.objectif === 'seche'
        ? `Sèche ${p.rythme} : −${r(deficitVise(p, poids))} kcal / jour, soit ≈ ${(poids * { doux: 0.005, moyen: 0.0075, rapide: 0.01 }[p.rythme]).toFixed(2).replace('.', ',')} kg par semaine.`
        : 'Objectif : stabiliser le poids.',
      `Protéines ${proteines} g (≈ ${(proteines / poids).toFixed(1).replace('.', ',')} g/kg), lipides ${lipides} g, fibres ${fibres} g ; le sport ajoute des glucides.`,
    ],
  };
}

/** Poids moyen lissé (moyenne mobile exponentielle, comme une « tendance »). */
export function tendancePoids(pesees: Pesee[]) {
  const tri = [...pesees].sort((a, b) => a.date.localeCompare(b.date));
  let t: number | null = null;
  return tri.map((p) => {
    t = t === null ? p.kg : t + 0.1 * (p.kg - t);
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
