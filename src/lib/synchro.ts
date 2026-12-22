// Synchro iPhone ↔ Mac : un seul fichier chiffré (AES-GCM 256, clé du lien perso) dans le dépôt GitHub privé
// Bennou1/forme-donnees. GitHub ne voit que des octets illisibles. À chaque synchro : on récupère la copie en ligne,
// on fusionne (la version la plus récente de chaque élément gagne), puis on renvoie si quelque chose a changé.
import { db, signaler, surChangement } from './db';
import { FICHE, IMAGE, fichesPhysique } from './physique';
import { resumeWidget } from './widget';
import { CLE_LOCALE, depuisB64u, exporterDonnees, restaurerDonnees } from './sauvegarde';

export const DEPOT = 'Bennou1/forme-donnees';
const FICHIER = 'donnees.bin';
export const LIEN_CREER_CLE = 'https://github.com/settings/personal-access-tokens/new?name=Forme%20synchro'
  + '&description=Synchro%20chiffr%C3%A9e%20de%20l%E2%80%99appli%20Forme%20(d%C3%A9p%C3%B4t%20forme-donnees)&expires_in=none&contents=write&gists=write';

/** widgetRefuse : la clé GitHub n'a pas encore le droit d'écrire le résumé du widget. */
export interface EtatSynchro { jeton?: string; derniere?: number; erreur?: string; widgetRefuse?: boolean }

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
/** Format de tous les fichiers en ligne : 12 octets d'IV, puis le contenu chiffré (AES-GCM). */
async function chiffrer(clair: Uint8Array<ArrayBuffer>) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cleAES(), clair));
  const octets = new Uint8Array(12 + chiffre.length); octets.set(iv); octets.set(chiffre, 12);
  return octets;
}
const dechiffrer = async (octets: Uint8Array<ArrayBuffer>) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: octets.slice(0, 12) }, await cleAES(), octets.slice(12));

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
  return { sha: meta.sha, data: JSON.parse(new TextDecoder().decode(await dechiffrer(depuisB64(b64)))) };
}

async function envoyer(jeton: string, clair: Uint8Array<ArrayBuffer>, sha?: string, fichier = FICHIER) {
  const r = await api(jeton, `/contents/${fichier}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'synchro', content: versB64(await chiffrer(clair)), ...(sha ? { sha } : {}) }),
  });
  if (r.status === 409 || r.status === 422) return false; // l'autre appareil a écrit entre-temps : on recommence
  if (r.status === 401) throw new ErreurSynchro('Clé GitHub refusée : expirée ou mal copiée.');
  if (r.status === 403 || r.status === 404) throw new ErreurSynchro('La clé doit avoir « Contents : Read and write » sur forme-donnees.');
  if (!r.ok) throw new ErreurSynchro(`GitHub indisponible (${r.status}), nouvel essai bientôt.`);
  return true;
}

/**
 * Photos du physique : un fichier chiffré par photo, envoyé ou reçu une seule fois.
 * GitHub n'est interrogé que s'il manque une image ici ou en ligne.
 */
async function synchroniserPhotos(jeton: string) {
  const base = await db();
  const fiches = await fichesPhysique();
  const ici = new Set((await base.getAllKeys('kv', IDBKeyRange.bound(IMAGE, `${IMAGE}\uffff`))).map((k) => k.slice(IMAGE.length)));
  const connues = new Set(((await base.get('kv', 'photos-en-ligne')) ?? []) as string[]);
  if (!fiches.some((p) => (p.supprime ? ici.has(p.id) || connues.has(p.id) : !ici.has(p.id) || !connues.has(p.id)))) return;
  const r = await api(jeton, '/contents/photos');
  if (!r.ok && r.status !== 404) return;
  const enLigne = new Map(r.ok ? ((await r.json()) as { name: string; sha: string }[]).map((f) => [f.name.replace(/\.bin$/, ''), f.sha]) : []);
  let recues = 0;
  for (const p of fiches) {
    const chemin = `photos/${p.id}.bin`, sha = enLigne.get(p.id);
    if (p.supprime) {
      if (ici.has(p.id)) await base.delete('kv', IMAGE + p.id);
      if (sha && (await api(jeton, `/contents/${chemin}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'synchro', sha }) })).ok) enLigne.delete(p.id);
    } else if (!ici.has(p.id) && sha) {
      const f = await api(jeton, `/contents/${chemin}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
      if (!f.ok) continue;
      const image = new Blob([await dechiffrer(new Uint8Array(await f.arrayBuffer()))], { type: 'image/jpeg' });
      const fiche = (await base.get('kv', FICHE + p.id)) as { supprime?: boolean } | undefined;
      if (!fiche?.supprime) { await base.put('kv', image, IMAGE + p.id); recues++; }
    } else if (ici.has(p.id) && !sha) {
      const image = (await base.get('kv', IMAGE + p.id)) as Blob | undefined;
      if (image && await envoyer(jeton, new Uint8Array(await image.arrayBuffer()), undefined, chemin)) enLigne.set(p.id, '');
    }
  }
  await base.put('kv', [...enLigne.keys()], 'photos-en-ligne');
  if (recues) signaler();
}

/** Identifiant du gist secret lu par le widget : rangé dans le dépôt privé, jamais dans le code (public). */
async function gistWidget(jeton: string) {
  const base = await db();
  const connu = (await base.get('kv', 'widget-gist')) as string | undefined;
  if (connu) return connu;
  const r = await api(jeton, '/contents/widget-gist.txt', { headers: { Accept: 'application/vnd.github.raw+json' } });
  const id = r.ok ? (await r.text()).trim() : '';
  if (!/^[0-9a-f]{20,40}$/.test(id)) return;
  await base.put('kv', id, 'widget-gist');
  return id;
}

/** Résumé du jour pour le widget, envoyé seulement quand il a changé. Renvoie true si la clé n'a pas le droit « Gists ». */
async function publierWidget(jeton: string): Promise<boolean | undefined> {
  const base = await db();
  const resume = await resumeWidget();
  const empreinte = JSON.stringify(resume);
  if ((await base.get('kv', 'widget-envoye')) === empreinte) return false;
  const id = await gistWidget(jeton);
  if (!id) return;
  const gist = (init: RequestInit = {}) => fetch(`https://api.github.com/gists/${id}`, {
    ...init, cache: 'no-store', headers: { Authorization: `Bearer ${jeton}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  let pas = resume.pas;
  if (pas === null) { // cet appareil n'a pas les pas du jour : on garde ceux que l'autre a déjà envoyés
    try {
      const avant = JSON.parse(((await (await gist()).json()) as { files: Record<string, { content: string }> }).files['w.json'].content);
      if (avant.jour === resume.jour) pas = avant.pas ?? null;
    } catch { /* rien d'exploitable en ligne */ }
  }
  const r = await gist({ method: 'PATCH', body: JSON.stringify({ files: { 'w.json': { content: JSON.stringify({ ...resume, pas, maj: Date.now() }) } } }) });
  if (r.ok) { await base.put('kv', empreinte, 'widget-envoye'); return false; }
  return r.status === 403 || r.status === 404 ? true : undefined;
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
        if (await envoyer(etat.jeton, new TextEncoder().encode(JSON.stringify(local)), enLigne.sha)) break;
      }
      await synchroniserPhotos(etat.jeton);
      const refus = await publierWidget(etat.jeton);
      const avant = await lireEtat();
      await ecrireEtat({ ...avant, derniere: Date.now(), erreur: undefined, widgetRefuse: refus ?? avant.widgetRefuse });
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
  surChangement(() => { clearTimeout(minuteur); minuteur = setTimeout(() => { minuteur = undefined; synchroniser(); }, 2000); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') synchroniser();
    else if (minuteur) { clearTimeout(minuteur); minuteur = undefined; synchroniser(); } // appli quittée juste après une saisie : on envoie tout de suite
  });
  addEventListener('online', () => synchroniser());
  setInterval(() => { if (document.visibilityState === 'visible') synchroniser(); }, 60000);
  synchroniser();
}
