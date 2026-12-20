// Import automatique des courses de la montre : Garmin Connect → intervals.icu (gratuit) → Forme.
// Une seule clé API, copiée par Ben depuis intervals.icu › Settings › Developer Settings.
// Elle voyage chiffrée par la synchro (une connexion suffit pour l'iPhone et le Mac), jamais dans un fichier de sauvegarde.
import { db, ecrire, lire, signaler } from './db';
import type { Course, TypeCourse } from './types';

export interface ReglagesMontre {
  cle: string;
  athlete: string;        // « 0 » = l'athlète de la clé
  nom?: string;
  erreur?: string;
  maj: number;
}

const CLE = 'montre';
const API = 'https://intervals.icu/api/v1';
export const LIEN_INTERVALS = 'https://intervals.icu/settings';

export const lireMontre = () => lire<ReglagesMontre>(CLE);
const enregistrer = (r: Omit<ReglagesMontre, 'maj'>) => ecrire(CLE, { ...r, maj: Date.now() });
const entetes = (r: Pick<ReglagesMontre, 'cle'>) => ({ Authorization: `Basic ${btoa(`API_KEY:${r.cle.trim()}`)}` });
const jourLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function erreurHttp(statut: number) {
  if (statut === 401) return 'Clé refusée par intervals.icu : recopie la clé API (Settings › Developer Settings).';
  if (statut === 403 || statut === 404) return 'intervals.icu ne trouve pas ton profil : ajoute ton ID athlète (il commence par « i »).';
  return `intervals.icu ne répond pas (${statut}).`;
}

/** Vérifie la clé, l'enregistre et lance un premier import (3 derniers mois). */
export async function connecterMontre(cle: string, athlete: string) {
  const r = { cle: cle.trim(), athlete: athlete.trim() || '0' };
  const rep = await fetch(`${API}/athlete/${encodeURIComponent(r.athlete)}`, { headers: entetes(r) });
  if (!rep.ok) throw new Error(erreurHttp(rep.status));
  const a = await rep.json();
  await enregistrer({ ...r, nom: a.name || [a.firstname, a.lastname].filter(Boolean).join(' ') || undefined });
  return importerMontre(true);
}

export const deconnecterMontre = async () => { const r = await lireMontre(); if (r) await enregistrer({ cle: '', athlete: r.athlete }); };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function typeCourse(a: any): TypeCourse {
  if (a.race || a.sub_type === 'RACE') return 'competition';
  if (a.type === 'TrailRun') return 'trail';
  if (a.type === 'VirtualRun' || a.trainer) return 'tapis';
  return a.distance >= 15000 ? 'longue' : 'footing';
}

let enCours = false;
let dernierEssai = 0;

/** Ramène les courses récentes absentes de l'appli. Renvoie le nombre de courses ajoutées. */
export async function importerMontre(premiereFois = false) {
  if (enCours || !navigator.onLine) return 0;
  const r = await lireMontre();
  if (!r?.cle) return 0;
  enCours = true; dernierEssai = Date.now();
  try {
    const depuis = jourLocal(new Date(Date.now() - (premiereFois ? 90 : 14) * 86400000));
    const rep = await fetch(`${API}/athlete/${encodeURIComponent(r.athlete)}/activities?oldest=${depuis}`, { headers: entetes(r) });
    if (!rep.ok) throw new Error(erreurHttp(rep.status));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const activites: any[] = await rep.json();
    const base = await db();
    let ajoutees = 0;
    for (const a of activites) {
      if (!['Run', 'TrailRun', 'VirtualRun'].includes(a.type) || !a.distance || !a.moving_time) continue;
      const id = `montre:${a.id}`;
      if (await base.get('courses', id)) continue;   // déjà là, modifiée ou supprimée par toi : on n'y touche plus
      const c: Course = {
        id, date: String(a.start_date_local).slice(0, 10), type: typeCourse(a),
        distanceKm: Math.round(a.distance / 10) / 100, dureeMin: Math.round((a.moving_time / 60) * 100) / 100,
        fcMoy: a.average_heartrate ? Math.round(a.average_heartrate) : undefined,
        kcalMontre: a.calories ? Math.round(a.calories) : undefined,
        note: a.name || undefined, source: 'montre', maj: Date.now(),
      };
      await base.put('courses', c);
      ajoutees++;
    }
    if (r.erreur) await enregistrer({ ...r, erreur: undefined });
    if (ajoutees) { signaler(); navigator.vibrate?.(20); }
    return ajoutees;
  } catch (e) {
    const msg = e instanceof TypeError ? 'Pas de connexion à intervals.icu pour l’instant.' : (e as Error).message;
    const actuel = await lireMontre();
    if (actuel?.cle && actuel.erreur !== msg) await enregistrer({ ...actuel, erreur: msg });
    return 0;
  } finally {
    enCours = false;
  }
}

/** Vérifie à l'ouverture, au retour dans l'appli et toutes les 3 minutes quand elle est affichée. */
export function demarrerMontre() {
  const essayer = () => { if (document.visibilityState === 'visible' && Date.now() - dernierEssai > 45000) importerMontre(); };
  essayer();
  document.addEventListener('visibilitychange', essayer);
  addEventListener('online', essayer);
  setInterval(essayer, 180000);
}
