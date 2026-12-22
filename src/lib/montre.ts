// Import automatique des courses de la montre : Garmin Connect → intervals.icu (gratuit) → Forme.
// Une seule clé API, copiée par Ben depuis intervals.icu › Settings › Developer Settings.
// Elle voyage chiffrée par la synchro (une connexion suffit pour l'iPhone et le Mac), jamais dans un fichier de sauvegarde.
import { db, ecrire, lire, signaler } from './db';
import { ecrirePasMontre, lirePasMontre, type ReglagesGarmin } from './pas';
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
  importerPas();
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

let pasEnCours = false;

interface JourBienEtre { id: string; steps?: number | string | null; updated?: string }

/** Réglages Garmin du compte intervals.icu : ils disent pourquoi les pas n'arrivent pas. */
async function lireReglagesGarmin(r: ReglagesMontre): Promise<ReglagesGarmin | undefined> {
  const rep = await fetch(`${API}/athlete/${encodeURIComponent(r.athlete)}`, { headers: entetes(r), cache: 'no-store' });
  if (!rep.ok) return undefined;
  const a = await rep.json();
  const oui = (x: unknown) => (typeof x === 'boolean' ? x : undefined);
  const cles: unknown = a.icu_garmin_wellness_keys;
  return {
    relie: oui(a.icu_garmin_health),
    bienEtre: oui(a.icu_garmin_download_wellness),
    pasCoches: Array.isArray(cles) && cles.length ? cles.some((c) => /steps/i.test(String(c))) : undefined,
  };
}

/**
 * Relit les pas : 3 mois tant qu'aucun n'est arrivé, puis depuis le dernier jour reçu (une semaine au moins).
 * Si ceux du jour manquent, lit aussi les réglages Garmin pour pouvoir dire pourquoi.
 */
export async function importerPas() {
  if (pasEnCours || !navigator.onLine) return;
  const r = await lireMontre();
  if (!r?.cle) return;
  pasEnCours = true;
  const avant = await lirePasMontre();
  try {
    const auj = jourLocal(new Date());
    const dernier = Object.keys(avant?.jours ?? {}).sort().pop();
    const ecart = dernier ? Math.round((Date.parse(auj) - Date.parse(dernier)) / 86400000) + 2 : 90;
    const lireJours = async (jours: number, champs: string) => {
      const depuis = jourLocal(new Date(Date.now() - jours * 86400000));
      const rep = await fetch(`${API}/athlete/${encodeURIComponent(r.athlete)}/wellness?oldest=${depuis}&newest=${auj}${champs}`, { headers: entetes(r), cache: 'no-store' });
      if (!rep.ok) throw new Error(erreurHttp(rep.status));
      return (await rep.json()) as JourBienEtre[];
    };
    const nbPas = (x: JourBienEtre) => (x.steps === null || x.steps === undefined || x.steps === '' ? NaN : Number(x.steps));
    let lus = await lireJours(Math.min(90, Math.max(7, ecart)), '&fields=id,steps,updated');
    // Aucun pas : on redemande une fois sans filtre, au cas où le filtre cacherait la valeur.
    if (!dernier && !lus.some((x) => nbPas(x) >= 0)) lus = await lireJours(14, '');
    const jours = { ...avant?.jours };
    let envoyeLe: number | undefined;
    for (const x of lus) {
      const n = nbPas(x);
      if (!(n >= 0)) continue;
      jours[x.id] = n;
      if (x.id === auj) envoyeLe = Date.parse(x.updated ?? '') || undefined;
    }
    const garmin = jours[auj] === undefined ? await lireReglagesGarmin(r).catch(() => undefined) : undefined;
    if ((await lireMontre())?.cle !== r.cle) return;   // montre déconnectée entre-temps
    await ecrirePasMontre({ jours, envoyeLe, verifieLe: Date.now(), recus: lus.length, garmin });
  } catch (e) {
    const erreur = e instanceof TypeError ? 'Pas de connexion à intervals.icu pour l’instant.' : (e as Error).message;
    if (avant?.erreur !== erreur) await ecrirePasMontre({ jours: {}, verifieLe: 0, ...avant, erreur });
  } finally {
    pasEnCours = false;
  }
}

/** Vérifie courses et pas à l'ouverture, au retour dans l'appli et toutes les 5 minutes quand elle est affichée. */
export function demarrerMontre() {
  const essayer = () => { if (document.visibilityState === 'visible' && Date.now() - dernierEssai > 45000) { importerMontre(); importerPas(); } };
  essayer();
  document.addEventListener('visibilitychange', essayer);
  addEventListener('online', essayer);
  setInterval(essayer, 300000);
}
