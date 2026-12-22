import { exercice, type Muscle } from '../data/exercices';
import { db, ecrireSeance, signaler, toutesSeances, uid } from './db';
import { unRM } from './etat';
import type { ExerciceSeance, Routine, Seance, Serie } from './types';

/** Séries faites la dernière fois pour cet exercice (avant `avant`, en ms). */
export function derniereFois(seances: Seance[], exerciceId: string, avant = Infinity) {
  for (const s of seances) {
    if (s.debut >= avant || !s.fin) continue;
    const e = s.exercices.find((x) => x.exerciceId === exerciceId && x.series.some((y) => y.faite));
    if (e) return { seance: s, series: e.series.filter((y) => y.faite) };
  }
  return null;
}

export async function demarrerSeance(routine?: Routine) {
  const seances = await toutesSeances();
  const enCours = seances.find((s) => !s.fin && s.source === 'app');
  if (enCours) return enCours.id;
  const exercices: ExerciceSeance[] = (routine?.exercices ?? []).map((e) => {
    const fois = derniereFois(seances, e.exerciceId), avant = fois?.series;
    const base = avant?.length ? avant : e.series;
    // Routine modifiée depuis : son nombre de séries compte. Sinon on reprend au moins autant que la dernière fois.
    const n = (routine?.creee ?? 0) > (fois?.seance.debut ?? 0) ? e.series.length : Math.max(e.series.length, avant?.length ?? 0);
    return {
      exerciceId: e.exerciceId, nom: exercice(e.exerciceId, e.nom).nom,
      series: Array.from({ length: n }, (_, i) => {
        const r = base[Math.min(i, base.length - 1)] as Partial<Serie>;
        return { kg: r.kg ?? null, reps: r.reps ?? null, duree: r.duree ?? null, faite: false };
      }),
    };
  });
  const s: Seance = { id: uid(), titre: routine?.titre ?? 'Séance libre', routineId: routine?.id, debut: Date.now(), exercices, source: 'app', maj: Date.now() };
  await ecrireSeance(s);
  return s.id;
}

export function meilleureSerie(series: Serie[]) {
  let best: { kg: number; reps: number; rm: number } | null = null;
  for (const s of series) {
    if (!s.faite || !s.reps) continue;
    const kg = s.kg || 0;
    const rm = unRM(kg, s.reps);
    if (!best || rm > best.rm || (rm === best.rm && s.reps > best.reps)) best = { kg, reps: s.reps, rm };
  }
  return best;
}

/** Historique d'un exercice, du plus ancien au plus récent. */
export function historique(seances: Seance[], exerciceId: string) {
  return seances
    .filter((s) => s.fin)
    .map((s) => ({ s, e: s.exercices.find((x) => x.exerciceId === exerciceId) }))
    .filter((x): x is { s: Seance; e: ExerciceSeance } => !!x.e && x.e.series.some((y) => y.faite))
    .map(({ s, e }) => {
      const faites = e.series.filter((y) => y.faite);
      return {
        date: s.debut, seanceId: s.id, series: faites, meilleure: meilleureSerie(faites),
        volume: faites.reduce((a, y) => a + (y.kg || 0) * (y.reps || 0), 0),
        reps: faites.reduce((a, y) => a + (y.reps || 0), 0),
        kgMax: Math.max(...faites.map((y) => y.kg || 0)),
      };
    })
    .sort((a, b) => a.date - b.date);
}

/** Records battus pendant une séance, comparés à tout ce qui précède. */
export function records(seances: Seance[], seance: Seance) {
  const out: { exerciceId: string; nom: string; type: string; valeur: string }[] = [];
  for (const e of seance.exercices) {
    const faites = e.series.filter((y) => y.faite);
    if (!faites.length) continue;
    const avant = historique(seances.filter((s) => s.debut < seance.debut), e.exerciceId);
    if (!avant.length) continue;
    const pdc = faites.every((y) => !y.kg);
    if (pdc) {
      const maxReps = Math.max(...faites.map((y) => y.reps || 0));
      const avantMax = Math.max(...avant.flatMap((h) => h.series.filter((y) => !y.kg).map((y) => y.reps || 0)), 0);
      if (maxReps > avantMax) out.push({ exerciceId: e.exerciceId, nom: e.nom, type: 'Reps', valeur: `${maxReps} reps (avant ${avantMax})` });
      continue;
    }
    const best = meilleureSerie(faites);
    const avantRM = Math.max(...avant.map((h) => h.meilleure?.rm ?? 0));
    const avantKg = Math.max(...avant.map((h) => h.kgMax));
    const kgMax = Math.max(...faites.map((y) => y.kg || 0));
    if (kgMax > avantKg) out.push({ exerciceId: e.exerciceId, nom: e.nom, type: 'Charge', valeur: `${kgMax} kg (avant ${avantKg})` });
    else if (best && best.rm > avantRM + 0.01) out.push({ exerciceId: e.exerciceId, nom: e.nom, type: '1RM estimé', valeur: `${best.kg} kg × ${best.reps} ≈ ${Math.round(best.rm)} kg` });
  }
  return out;
}

/** Séries par muscle (1 pour un muscle principal, 0,5 pour un secondaire). */
export function seriesParMuscle(seances: Seance[]) {
  const n: Partial<Record<Muscle, number>> = {};
  for (const s of seances) for (const e of s.exercices) {
    const faites = e.series.filter((y) => y.faite).length;
    if (!faites) continue;
    const ex = exercice(e.exerciceId);
    ex.principaux.forEach((m) => (n[m] = (n[m] ?? 0) + faites));
    ex.secondaires.forEach((m) => (n[m] = (n[m] ?? 0) + faites * 0.5));
  }
  delete n.cardio;
  return n;
}

export function normaliser(n: Partial<Record<Muscle, number>>) {
  const max = Math.max(1, ...Object.values(n).map((v) => v ?? 0));
  return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, (v ?? 0) / max])) as Partial<Record<Muscle, number>>;
}

export const duree = (s: Seance) => (s.fin ? Math.round((s.fin - s.debut) / 60000) : Math.round((Date.now() - s.debut) / 60000));
export const dateCourte = (ms: number) => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

/** Supprime une séance (elle disparaît de l'historique ; gardée marquée « supprimée » pour la synchro). */
export async function supprimerSeance(s: Seance) {
  await (await db()).put('seances', { ...s, supprime: true, maj: Date.now() });
  signaler();
}
