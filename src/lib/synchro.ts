// Synchro iPhone ↔ Mac : un seul fichier chiffré (AES-GCM 256, clé du lien perso) dans le dépôt GitHub privé
// Bennou1/forme-donnees. GitHub ne voit que des octets illisibles. À chaque synchro : on récupère la copie en ligne,
// on fusionne (la version la plus récente de chaque élément gagne), puis on renvoie si quelque chose a changé.
import { db, surChangement } from './db';
import { CLE_LOCALE, depuisB64u, exporterDonnees, restaurerDonnees } from './sauvegarde';

export const DEPOT = 'Bennou1/forme-donnees';
const FICHIER = 'donnees.bin';
export const LIEN_CREER_CLE = 'https://github.com/settings/personal-access-tokens/new?name=Forme%20synchro'
  + '&description=Synchro%20chiffr%C3%A9e%20de%20l%E2%80%99appli%20Forme%20(d%C3%A9p%C3%B4t%20forme-donnees)&expires_in=none&contents=write';

export interface EtatSynchro { jeton?: string; derniere?: number; erreur?: string }

// L'état est écrit sans prévenir les écrans (sinon chaque synchro en relancerait une autre).
const lireEtat = async () => ((await (await db()).get('kv', 'synchro')) ?? {}) as EtatSynchro;
const ecrireEtat = async (e: EtatSynchro) => { await (await db()).put('kv', e, 'synchro'); ecouteurs.forEach((f) => f(e)); };
const ecouteurs = new Set<(e: EtatSynchro) => void>();
export const suivreSynchro = (f: (e: EtatSynchro) => void) => { ecouteurs.add(f); lireEtat().then(f); return () => { ecouteurs.delete(f); }; };

const lienPerso = () => localStorage.getItem(CLE_LOCALE);
export const synchroPossible = () => !!lienPerso();

async function cleAES() {
  return crypto.subtle.importKey('raw', depuisB64u(lienPerso()!), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const versB64 = (o: Uint8Array) => { let s = ''; for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000)); return btoa(s); };
const depuisB64 = (s: string) => Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0));

class ErreurSynchro extends Error {}

async function api(jeton: string, chemin: string, init: RequestInit = {}) {
  return fetch(`https://api.github.com/repos/${DEPOT}${chemin}`, {
    ...init, cache: 'no-store',
    headers: { Authorization: `Bearer ${jeton}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(init.headers ?? {}) },
  });
}

async function lireEnLigne(jeton: string): Promise<{ sha?: string; data?: Record<string, unknown> }> {
  const r = await api(jeton, `/contents/${FICHIER}`);
  if (r.status === 401) throw new ErreurSynchro('Clé GitHub refusée : expirée ou mal copiée.');
  if (r.status === 404) {
    const depot = await api(jeton, '');
    if (!depot.ok) throw new ErreurSynchro('La clé n’a pas accès au dépôt forme-donnees (choisis-le dans « Only select repositories »).');
    return {}; // première synchro : rien en ligne
  }
  if (!r.ok) throw new ErreurSynchro(`GitHub indisponible (${r.status}), nouvel essai bientôt.`);
  const meta = await r.json() as { sha: string; content?: string };
  let b64 = meta.content ?? '';
  if (!b64) { // fichier > 1 Mo : on passe par le blob
    const blob = await api(jeton, `/git/blobs/${meta.sha}`);
    b64 = ((await blob.json()) as { content: string }).content;
  }
  const octets = depuisB64(b64);
  const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: octets.slice(0, 12) }, await cleAES(), octets.slice(12));
  return { sha: meta.sha, data: JSON.parse(new TextDecoder().decode(clair)) };
}

async function envoyer(jeton: string, data: Record<string, unknown>, sha?: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cleAES(), new TextEncoder().encode(JSON.stringify(data))));
  const octets = new Uint8Array(12 + chiffre.length); octets.set(iv); octets.set(chiffre, 12);
  const r = await api(jeton, `/contents/${FICHIER}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'synchro', content: versB64(octets), ...(sha ? { sha } : {}) }),
  });
  if (r.status === 409 || r.status === 422) return false; // l'autre appareil a écrit entre-temps : on recommence
  if (r.status === 401) throw new ErreurSynchro('Clé GitHub refusée : expirée ou mal copiée.');
  if (r.status === 403 || r.status === 404) throw new ErreurSynchro('La clé doit avoir « Contents : Read and write » sur forme-donnees.');
  if (!r.ok) throw new ErreurSynchro(`GitHub indisponible (${r.status}), nouvel essai bientôt.`);
  return true;
}

const signature = (d: Record<string, unknown>) => { const { exporteLe: _e, ...reste } = d; return JSON.stringify(reste); };

let enCours: Promise<void> | null = null;
let encore = false;

/** Une synchro complète. Plusieurs appels rapprochés n'en lancent qu'une à la fois. */
export function synchroniser(): Promise<void> {
  if (enCours) { encore = true; return enCours; }
  enCours = (async () => {
    const etat = await lireEtat();
    if (!etat.jeton || !synchroPossible() || !navigator.onLine) return;
    try {
      for (let essai = 0; essai < 4; essai++) {
        const enLigne = await lireEnLigne(etat.jeton);
        if (enLigne.data) await restaurerDonnees(enLigne.data);
        const local = await exporterDonnees(false, true);
        if (enLigne.data && signature(local) === signature(enLigne.data)) break;
        if (await envoyer(etat.jeton, local, enLigne.sha)) break;
      }
      await ecrireEtat({ ...(await lireEtat()), derniere: Date.now(), erreur: undefined });
    } catch (e) {
      const message = e instanceof ErreurSynchro ? e.message : 'Pas de réseau : la synchro reprendra toute seule.';
      await ecrireEtat({ ...(await lireEtat()), erreur: message });
    }
  })().finally(() => {
    enCours = null;
    if (encore) { encore = false; setTimeout(synchroniser, 500); }
  });
  return enCours;
}

export async function enregistrerJeton(jeton: string | undefined) {
  await ecrireEtat({ ...(await lireEtat()), jeton: jeton?.trim() || undefined, erreur: undefined });
  if (jeton) await synchroniser();
}

/** Synchro automatique : au lancement, au retour dans l'appli, 2 s après chaque modification, et chaque minute. */
export function demarrerSynchro() {
  if (!synchroPossible()) return;
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  surChangement(() => { clearTimeout(minuteur); minuteur = setTimeout(synchroniser, 2000); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') synchroniser(); });
  addEventListener('online', () => synchroniser());
  setInterval(() => { if (document.visibilityState === 'visible') synchroniser(); }, 60000);
  synchroniser();
}
