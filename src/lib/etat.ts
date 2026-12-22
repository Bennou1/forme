// Ce qui relie les rubriques : profil, poids actuel, objectifs du jour, ajustement hebdo, débrief, séries.
import { baseMetabolique, calculerObjectifs, depenseEstimee, depenseReelle, kcalCourse, kcalMuscu, tendancePoids, totaux, type Sport } from './objectifs';
import { coursesEntre, entreesEntre, jour, lire, lireProfil, toutesPesees, toutesRoutines, toutesSeances, ecrire } from './db';
import type { Course, Objectifs, Pesee, Profil, Seance } from './types';

export const PROFIL_DEFAUT: Profil = {
  prenom: '', sexe: 'homme', age: 25, tailleCm: 175, masseGrassePct: 20, pasParJour: 8000,
  seancesMuscuParSemaine: 3, sortiesCourseParSemaine: 0, journeeAssise: true, objectif: 'maintien', rythme: 'doux', maj: 0,
};

export const decaler = (date: string, jours: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + jours);
  return jour(d);
};
/** Lundi de la semaine qui contient `date`. */
export const lundi = (date: string) => {
  const d = new Date(`${date}T12:00:00`);
  return decaler(date, -((d.getDay() + 6) % 7));
};

export function poidsActuel(pesees: Pesee[]) {
  const t = tendancePoids(pesees);
  if (!t.length) return null;
  const der = t[t.length - 1];
  return { kg: der.kg, tendance: der.tendance, date: der.date };
}

/** `depense` : dépense d'un jour sans sport (`sansSport`). Les anciens ajustements comptaient le sport en moyenne. */
interface Ajustement { depense: number; ajusteLe: string; ancienne?: number; sansSport?: boolean }

const NOM_COURSE: Record<Course['type'], string> = {
  footing: 'Footing', fractionne: 'Fractionné', tempo: 'Tempo', longue: 'Sortie longue', competition: 'Course', trail: 'Trail', tapis: 'Tapis',
};
export const nomCourse = (c: Course) => NOM_COURSE[c.type];

/** Sport de chaque jour d'une période : séances de muscu terminées + courses. */
export async function sportParJour(debut: string, fin: string, poids: number, bmr: number) {
  const [seances, courses] = await Promise.all([toutesSeances(), coursesEntre(debut, fin)]);
  const parJour = new Map<string, Sport>();
  const ajouter = (d: string, nom: string, kcal: number) => {
    const x = parJour.get(d) ?? { kcal: 0, detail: [] };
    parJour.set(d, { kcal: x.kcal + kcal, detail: [...x.detail, { nom, kcal }] });
  };
  for (const s of seances) {
    const d = jour(new Date(s.debut));
    if (s.fin && d >= debut && d <= fin) ajouter(d, `Muscu ${seriesFaites(s)} séries`, kcalMuscu(s, poids));
  }
  for (const c of courses) ajouter(c.date, `${nomCourse(c)} ${String(Math.round(c.distanceKm * 10) / 10).replace('.', ',')} km`, kcalCourse(c, poids, bmr));
  return parJour;
}

/** Dépense d'un jour sans sport : mesurée par l'ajustement hebdo si disponible, sinon estimée. */
function reposMesure(ajust: Ajustement | undefined, profil: Profil, poids: number) {
  if (!ajust) return undefined;
  if (ajust.sansSport) return ajust.depense;
  const est = depenseEstimee(profil, poids);
  return ajust.depense - (est.muscu + est.course) / 0.9;
}

/**
 * Objectifs d'un jour (aujourd'hui par défaut) : base d'un jour sans sport + calories des séances du jour.
 * Chaque lundi, la dépense de base est recalculée sur 3 semaines (apport réel, poids, sport noté).
 */
export async function objectifsCourants(date = jour()): Promise<{ profil: Profil; poids: number; objectifs: Objectifs; sansSport: Objectifs; complet: boolean }> {
  const profil = (await lireProfil()) ?? PROFIL_DEFAUT;
  const pesees = await toutesPesees();
  const poids = poidsActuel(pesees)?.tendance ?? 75;
  const ajust = await lire<Ajustement>('ajustement');
  const sport = (await sportParJour(date, date, poids, baseMetabolique(profil, poids).bmr)).get(date);
  const repos = reposMesure(ajust, profil, poids);
  const objectifs = calculerObjectifs(profil, poids, repos, sport);
  const sansSport = calculerObjectifs(profil, poids, repos);
  if (ajust) objectifs.ajusteLe = sansSport.ajusteLe = ajust.ajusteLe;
  return { profil, poids, objectifs, sansSport, complet: !!profil.prenom && pesees.length > 0 };
}

export async function ajusterSiBesoin() {
  const auj = jour();
  const ajust = await lire<Ajustement>('ajustement');
  const ceLundi = lundi(auj);
  if (ajust && ajust.ajusteLe >= ceLundi) return null;
  const debut = decaler(ceLundi, -21), fin = decaler(ceLundi, -1);
  const [entrees, pesees, { profil, poids }] = await Promise.all([entreesEntre(debut, fin), toutesPesees(), objectifsCourants()]);
  const mesuree = depenseReelle(entrees, pesees, debut, fin);
  if (mesuree === null) return null;
  // La dépense mesurée comprend le sport fait sur la période : on le retire pour obtenir un jour sans sport.
  const sport = await sportParJour(debut, fin, poids, baseMetabolique(profil, poids).bmr);
  const sportMoyen = [...sport.values()].reduce((a, x) => a + x.kcal, 0) / 21;
  const avant = reposMesure(ajust, profil, poids) ?? depenseEstimee(profil, poids).repos;
  const depense = Math.round(Math.max(avant - 150, Math.min(avant + 150, mesuree - sportMoyen)));
  await ecrire('ajustement', { depense, ajusteLe: auj, ancienne: Math.round(avant), sansSport: true } satisfies Ajustement);
  return { avant, depense };
}

/** Débrief d'une semaine (lundi → dimanche). */
export async function debrief(lundiSemaine: string) {
  const dimanche = decaler(lundiSemaine, 6);
  const [entrees, pesees, seances, courses, { objectifs, profil, poids }] = await Promise.all([
    entreesEntre(lundiSemaine, dimanche), toutesPesees(), toutesSeances(), coursesEntre(lundiSemaine, dimanche), objectifsCourants(),
  ]);
  const sport = await sportParJour(lundiSemaine, dimanche, poids, baseMetabolique(profil, poids).bmr);
  const cible = (d: string) => objectifs.base + Math.round((sport.get(d)?.kcal ?? 0) / 10) * 10;
  const parJour = new Map<string, typeof entrees>();
  entrees.forEach((e) => parJour.set(e.date, [...(parJour.get(e.date) ?? []), e]));
  const jours = [...parJour.entries()].map(([d, l]) => ({ d, ...totaux(l) })).filter((t) => t.kcal > 800);
  const moy = (f: (t: (typeof jours)[number]) => number) => (jours.length ? jours.reduce((a, t) => a + f(t), 0) / jours.length : 0);
  const t = tendancePoids(pesees);
  const tendanceA = (date: string) => [...t].reverse().find((p) => p.date <= date)?.tendance ?? null;
  const debutKg = tendanceA(decaler(lundiSemaine, -1)), finKg = tendanceA(dimanche);
  const debutMs = new Date(`${lundiSemaine}T00:00:00`).getTime(), finMs = debutMs + 7 * 86400000;
  const muscu = seances.filter((s) => s.debut >= debutMs && s.debut < finMs);
  return {
    lundi: lundiSemaine, dimanche, joursNotes: jours.length,
    kcal: Math.round(moy((x) => x.kcal)), proteines: Math.round(moy((x) => x.proteines)), fibres: Math.round(moy((x) => x.fibres)),
    cibleMoyenne: Math.round(jours.length ? moy((x) => cible(x.d)) : objectifs.base),
    joursDansCible: jours.filter((x) => Math.abs(x.kcal - cible(x.d)) <= 150).length,
    joursProteines: jours.filter((x) => x.proteines >= objectifs.proteines * 0.9).length,
    variationKg: debutKg !== null && finKg !== null ? finKg - debutKg : null,
    seances: muscu.length, volume: muscu.reduce((a, s) => a + volumeSeance(s), 0), objectifs,
    courses: courses.length, km: courses.reduce((a, c) => a + c.distanceKm, 0),
    kcalSport: [...sport.values()].reduce((a, x) => a + x.kcal, 0),
  };
}

/** Jours d'affilée avec au moins un repas noté (aujourd'hui compte s'il est commencé). */
export async function serieJours() {
  const auj = jour();
  const entrees = await entreesEntre(decaler(auj, -120), auj);
  const jours = new Set(entrees.map((e) => e.date));
  let n = 0, d = jours.has(auj) ? auj : decaler(auj, -1);
  while (jours.has(d)) { n++; d = decaler(d, -1); }
  return n;
}

// ---------- Muscu ----------
export const volumeSeance = (s: Seance) =>
  s.exercices.reduce((a, e) => a + e.series.filter((x) => x.faite).reduce((b, x) => b + (x.kg || 0) * (x.reps || 0), 0), 0);
export const seriesFaites = (s: Seance) => s.exercices.reduce((a, e) => a + e.series.filter((x) => x.faite).length, 0);

/** Estimation du max sur 1 répétition (formule d'Epley), utilisée pour repérer les records. */
export const unRM = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30));

/** Prochaine routine : celle qui n'a pas été faite depuis le plus longtemps (hors routines abandonnées > 90 j). */
export async function prochaineRoutine() {
  const [routines, seances] = await Promise.all([toutesRoutines(), toutesSeances()]);
  if (!routines.length) return null;
  const derniere = (id: string) => seances.find((s) => s.routineId === id)?.debut ?? 0;
  const actives = routines.filter((r) => Date.now() - Math.max(derniere(r.id), r.creee ?? 0) < 90 * 86400000);
  const liste = (actives.length ? actives : routines).sort((a, b) => derniere(a.id) - derniere(b.id));
  return { routine: liste[0], derniere: derniere(liste[0].id) };
}
