// Import automatique des courses depuis Strava (Garmin Connect → Strava → Forme).
// Ben crée sa propre « appli API » Strava (identifiant + secret) : ils restent dans ses données chiffrées
// et passent d'un appareil à l'autre par la synchro, pour qu'une seule connexion suffise.
import { db, ecrire, lire, signaler } from './db';
import type { Course, TypeCourse } from './types';

export interface ReglagesStrava {
  clientId: string;
  secret: string;
  acces?: string;
  rafraichir?: string;
  expire?: number;        // secondes epoch
  athlete?: string;
  erreur?: string;
  maj: number;
}

const CLE = 'strava';
const API = 'https://www.strava.com/api/v3';
export const LIEN_CREER_APPLI = 'https://www.strava.com/settings/api';

export const lireStrava = () => lire<ReglagesStrava>(CLE);
const enregistrer = (r: Omit<ReglagesStrava, 'maj'> & { maj?: number }) => ecrire(CLE, { ...r, maj: Date.now() });

/** Adresse de retour : la page de l'appli, sans le #. Strava exige le même domaine que celui déclaré. */
const retour = () => `${location.origin}${location.pathname}`;

export async function connecterStrava(clientId: string, secret: string) {
  await enregistrer({ clientId: clientId.trim(), secret: secret.trim() });
  const p = new URLSearchParams({
    client_id: clientId.trim(), response_type: 'code', redirect_uri: retour(), approval_prompt: 'auto', scope: 'activity:read_all', state: 'strava',
  });
  location.href = `https://www.strava.com/oauth/authorize?${p}`;
}

export async function deconnecterStrava() {
  const r = await lireStrava();
  if (r?.acces) fetch('https://www.strava.com/oauth/deauthorize', { method: 'POST', headers: { Authorization: `Bearer ${r.acces}` } }).catch(() => {});
  await enregistrer({ clientId: r?.clientId ?? '', secret: r?.secret ?? '' });
}

async function jetons(r: ReglagesStrava, corps: Record<string, string>) {
  const rep = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: r.clientId, client_secret: r.secret, ...corps }),
  });
  if (!rep.ok) throw new Error(rep.status === 400 || rep.status === 401 ? 'Strava refuse la connexion : vérifie l’identifiant et le secret, puis reconnecte-toi.' : `Strava ne répond pas (${rep.status}).`);
  const j = await rep.json();
  const suite: ReglagesStrava = {
    ...r, acces: j.access_token, rafraichir: j.refresh_token, expire: j.expires_at, erreur: undefined,
    athlete: j.athlete ? [j.athlete.firstname, j.athlete.lastname].filter(Boolean).join(' ') : r.athlete, maj: Date.now(),
  };
  await enregistrer(suite);
  return suite;
}

/** Au retour de Strava (…/forme/?state=strava&code=…) : échange le code contre les jetons. */
export async function retourStrava() {
  const q = new URLSearchParams(location.search);
  if (q.get('state') !== 'strava') return;
  history.replaceState(null, '', `${location.pathname}#/muscu?vue=course`);
  const r = await lireStrava();
  if (!r?.clientId) return;
  if (q.get('error') || !q.get('code')) { await enregistrer({ ...r, erreur: 'Connexion Strava annulée.' }); return; }
  if (!(q.get('scope') ?? '').includes('activity:read')) { await enregistrer({ ...r, erreur: 'Coche « voir tes activités » sur Strava pour que les courses arrivent.' }); return; }
  try { await jetons(r, { code: q.get('code')!, grant_type: 'authorization_code' }); await importerStrava(true); }
  catch (e) { await enregistrer({ ...r, erreur: (e as Error).message }); }
}

async function accesValide(r: ReglagesStrava) {
  if (r.acces && r.expire && r.expire - 120 > Date.now() / 1000) return r;
  return jetons(r, { refresh_token: r.rafraichir!, grant_type: 'refresh_token' });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function typeCourse(a: any): TypeCourse {
  if (a.sport_type === 'TrailRun') return 'trail';
  if (a.sport_type === 'VirtualRun' || a.trainer) return 'tapis';
  return ({ 1: 'competition', 2: 'longue', 3: 'fractionne' } as Record<number, TypeCourse>)[a.workout_type] ?? 'footing';
}

let enCours = false;
let dernierEssai = 0;

/** Ramène les courses Strava récentes absentes de l'appli. Renvoie le nombre de courses ajoutées. */
export async function importerStrava(premiereFois = false) {
  if (enCours || !navigator.onLine) return 0;
  let r = await lireStrava();
  if (!r?.rafraichir) return 0;
  enCours = true; dernierEssai = Date.now();
  try {
    r = await accesValide(r);
    const depuis = Math.floor(Date.now() / 1000) - (premiereFois ? 90 : 14) * 86400;
    const rep = await fetch(`${API}/athlete/activities?after=${depuis}&per_page=100`, { headers: { Authorization: `Bearer ${r.acces}` } });
    if (rep.status === 401) throw new Error('Accès Strava expiré : reconnecte-toi.');
    if (!rep.ok) throw new Error(`Strava ne répond pas (${rep.status}).`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const activites: any[] = await rep.json();
    const base = await db();
    let ajoutees = 0;
    for (const a of activites) {
      if (!['Run', 'TrailRun', 'VirtualRun'].includes(a.sport_type ?? a.type) || !a.distance || !a.moving_time) continue;
      const id = `strava:${a.id}`;
      if (await base.get('courses', id)) continue;   // déjà là, modifiée ou supprimée par toi : on n'y touche plus
      let kcal: number | undefined;
      try {
        const d = await fetch(`${API}/activities/${a.id}`, { headers: { Authorization: `Bearer ${r.acces}` } });
        if (d.ok) kcal = Math.round((await d.json()).calories) || undefined;
      } catch { /* calories facultatives */ }
      const c: Course = {
        id, date: String(a.start_date_local).slice(0, 10), type: typeCourse(a),
        distanceKm: Math.round(a.distance / 10) / 100, dureeMin: Math.round((a.moving_time / 60) * 100) / 100,
        fcMoy: a.average_heartrate ? Math.round(a.average_heartrate) : undefined, kcalMontre: kcal,
        note: a.name || undefined, source: 'strava', maj: Date.now(),
      };
      await base.put('courses', c);
      ajoutees++;
    }
    if (r.erreur) await enregistrer({ ...r, erreur: undefined });
    if (ajoutees) { signaler(); navigator.vibrate?.(20); }
    return ajoutees;
  } catch (e) {
    const actuel = await lireStrava();
    if (actuel && actuel.erreur !== (e as Error).message) await enregistrer({ ...actuel, erreur: (e as Error).message });
    return 0;
  } finally {
    enCours = false;
  }
}

/** Vérifie Strava à l'ouverture, au retour dans l'appli et toutes les 3 minutes quand elle est affichée. */
export function demarrerStrava() {
  const essayer = () => { if (document.visibilityState === 'visible' && Date.now() - dernierEssai > 45000) importerStrava(); };
  essayer();
  document.addEventListener('visibilitychange', essayer);
  addEventListener('online', essayer);
  setInterval(essayer, 180000);
}
