// Ce qui relie les rubriques : profil, poids actuel, objectifs du jour, ajustement hebdo, débrief, séries.
import { calculerObjectifs, depenseReelle, tendancePoids, totaux } from './objectifs';
import { entreesEntre, jour, lire, lireProfil, toutesPesees, toutesRoutines, toutesSeances, ecrire } from './db';
import type { Objectifs, Pesee, Profil, Seance } from './types';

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

interface Ajustement { depense: number; ajusteLe: string; ancienne?: number }

/**
 * Objectifs du moment. Chaque lundi, la dépense est recalculée sur les 3 dernières semaines
 * (apport réel + évolution du poids). Le changement est limité à ±150 kcal par semaine pour éviter
 * les à-coups dus à l'eau ou au transit.
 */
export async function objectifsCourants(): Promise<{ profil: Profil; poids: number; objectifs: Objectifs; complet: boolean }> {
  const profil = (await lireProfil()) ?? PROFIL_DEFAUT;
  const pesees = await toutesPesees();
  const poids = poidsActuel(pesees)?.tendance ?? 75;
  const ajust = await lire<Ajustement>('ajustement');
  const objectifs = calculerObjectifs(profil, poids, ajust?.depense);
  if (ajust) objectifs.ajusteLe = ajust.ajusteLe;
  return { profil, poids, objectifs, complet: !!profil.prenom && pesees.length > 0 };
}

export async function ajusterSiBesoin() {
  const auj = jour();
  const ajust = await lire<Ajustement>('ajustement');
  const ceLundi = lundi(auj);
  if (ajust && ajust.ajusteLe >= ceLundi) return null;
  const debut = decaler(ceLundi, -21), fin = decaler(ceLundi, -1);
  const [entrees, pesees, { objectifs }] = await Promise.all([entreesEntre(debut, fin), toutesPesees(), objectifsCourants()]);
  const mesuree = depenseReelle(entrees, pesees, debut, fin);
  if (mesuree === null) return null;
  const avant = ajust?.depense ?? objectifs.depense;
  const depense = Math.round(Math.max(avant - 150, Math.min(avant + 150, mesuree)));
  await ecrire('ajustement', { depense, ajusteLe: auj, ancienne: avant } satisfies Ajustement);
  return { avant, depense };
}

/** Débrief d'une semaine (lundi → dimanche). */
export async function debrief(lundiSemaine: string) {
  const dimanche = decaler(lundiSemaine, 6);
  const [entrees, pesees, seances, { objectifs }] = await Promise.all([
    entreesEntre(lundiSemaine, dimanche), toutesPesees(), toutesSeances(), objectifsCourants(),
  ]);
  const parJour = new Map<string, typeof entrees>();
  entrees.forEach((e) => parJour.set(e.date, [...(parJour.get(e.date) ?? []), e]));
  const jours = [...parJour.values()].map(totaux).filter((t) => t.kcal > 800);
  const moy = (f: (t: ReturnType<typeof totaux>) => number) => (jours.length ? jours.reduce((a, t) => a + f(t), 0) / jours.length : 0);
  const t = tendancePoids(pesees);
  const tendanceA = (date: string) => [...t].reverse().find((p) => p.date <= date)?.tendance ?? null;
  const debutKg = tendanceA(decaler(lundiSemaine, -1)), finKg = tendanceA(dimanche);
  const debutMs = new Date(`${lundiSemaine}T00:00:00`).getTime(), finMs = debutMs + 7 * 86400000;
  const muscu = seances.filter((s) => s.debut >= debutMs && s.debut < finMs);
  return {
    lundi: lundiSemaine, dimanche, joursNotes: jours.length,
    kcal: Math.round(moy((x) => x.kcal)), proteines: Math.round(moy((x) => x.proteines)), fibres: Math.round(moy((x) => x.fibres)),
    joursDansCible: jours.filter((x) => Math.abs(x.kcal - objectifs.kcal) <= 150).length,
    joursProteines: jours.filter((x) => x.proteines >= objectifs.proteines * 0.9).length,
    variationKg: debutKg !== null && finKg !== null ? finKg - debutKg : null,
    seances: muscu.length, volume: muscu.reduce((a, s) => a + volumeSeance(s), 0), objectifs,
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
  s.exercices.reduce((a, e) => a + e.series.filter((x) => x.faite).reduce((b, x) => b + (x.kg ?? 0) * (x.reps ?? 0), 0), 0);
export const seriesFaites = (s: Seance) => s.exercices.reduce((a, e) => a + e.series.filter((x) => x.faite).length, 0);

/** Estimation du max sur 1 répétition (formule d'Epley), utilisée pour repérer les records. */
export const unRM = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30));

/** Prochaine routine : celle qui n'a pas été faite depuis le plus longtemps (hors routines abandonnées > 90 j). */
export async function prochaineRoutine() {
  const [routines, seances] = await Promise.all([toutesRoutines(), toutesSeances()]);
  if (!routines.length) return null;
  const derniere = (id: string) => seances.find((s) => s.routineId === id)?.debut ?? 0;
  const actives = routines.filter((r) => Date.now() - derniere(r.id) < 90 * 86400000);
  const liste = (actives.length ? actives : routines).sort((a, b) => derniere(a.id) - derniere(b.id));
  return { routine: liste[0], derniere: derniere(liste[0].id) };
}
