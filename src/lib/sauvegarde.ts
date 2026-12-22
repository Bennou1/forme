// Sauvegardes et « lien perso » : l'appli s'ouvre directement avec tes données, sans import manuel.
// Le paquet (public/d/*.bin) est chiffré en AES-GCM 256 : sans la clé contenue dans le lien, il est illisible.
import { db, ecrire, lire, signaler } from './db';
import { appliquerFond } from './fond';
import { FICHE, IMAGE, type PhotoPhysique } from './physique';

const CLE_REGLAGES = 'ia'; // réglages photo (clé API) : jamais exportés ni écrasés
export const CLE_LOCALE = 'forme-cle';
/** Réglages propres à chaque appareil : jamais exportés ni synchronisés. */
const LOCAL_SEULEMENT = new Set([CLE_REGLAGES, 'fond', 'paquet', 'seed-charge', 'synchro', 'pas', 'photos-en-ligne', 'widget-envoye', 'widget-gist']);
/** Connexion à la montre (clé intervals.icu) : voyage chiffrée par la synchro, jamais dans un fichier de sauvegarde. */
const SECRETS = new Set(['montre', 'strava']);
const STORES = ['aliments', 'entrees', 'seances', 'routines', 'pesees', 'courses'] as const;

export const enTexte = (b: Blob) => new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.readAsDataURL(b); });

export async function exporterDonnees(avecFond = true, avecSecrets = false) {
  const base = await db();
  const kv: Record<string, unknown> = Object.fromEntries(await Promise.all((await base.getAllKeys('kv')).map(async (k) => [k, await base.get('kv', k)])));
  const fond = avecFond && kv.fond instanceof Blob ? await enTexte(kv.fond) : null;
  // Photos du physique : dans le fichier de sauvegarde complet seulement (la synchro les envoie à part)
  const photos: Record<string, string> = {};
  for (const k of Object.keys(kv)) if (k.startsWith(IMAGE)) { if (avecFond) photos[k.slice(IMAGE.length)] = await enTexte(kv[k] as Blob); delete kv[k]; }
  for (const k of LOCAL_SEULEMENT) delete kv[k]; // la clé API ne sort jamais de l'appareil
  if (!avecSecrets) for (const k of SECRETS) delete kv[k];
  return {
    version: 1, exporteLe: new Date().toISOString(), kv, fond, ...(avecFond ? { photos } : {}),
    aliments: await base.getAll('aliments'), entrees: await base.getAll('entrees'), seances: await base.getAll('seances'),
    routines: await base.getAll('routines'), pesees: await base.getAll('pesees'), courses: await base.getAll('courses'),
    recettes: await Promise.all((await base.getAll('recettes')).map(async (r) => ({ ...r, photo: r.photo ? await enTexte(r.photo) : undefined }))),
  };
}

/** Date de la dernière sauvegarde en fichier : sert au rappel de l'accueil quand il n'y a pas de synchro. */
export const noterSauvegarde = () => localStorage.setItem('sauvegarde-le', String(Date.now()));

type Horodate = { maj?: number; ajusteLe?: string };
const plusRecent = (nouveau: unknown, ancien: unknown) => {
  const n = nouveau as Horodate, a = ancien as Horodate;
  if (n?.maj !== undefined || a?.maj !== undefined) return (n?.maj ?? 0) > (a?.maj ?? 0);
  if (n?.ajusteLe !== undefined) return (n.ajusteLe ?? '') > (a?.ajusteLe ?? '');
  return false;
};

/** Fusionne une sauvegarde : pour chaque élément, la version la plus récente gagne. Renvoie le nombre de changements. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function restaurerDonnees(data: any) {
  const base = await db();
  let changes = 0;
  for (const [k, v] of Object.entries(data.kv ?? {})) {
    if (LOCAL_SEULEMENT.has(k) || k.startsWith(IMAGE)) continue;
    const local = await base.get('kv', k);
    if (local === undefined || plusRecent(v, local)) { await base.put('kv', v, k); changes++; }
  }
  for (const [id, texte] of Object.entries((data.photos ?? {}) as Record<string, string>)) {
    const fiche = (await base.get('kv', FICHE + id)) as PhotoPhysique | undefined;
    if (!fiche || fiche.supprime || (await base.get('kv', IMAGE + id))) continue;
    const image = await (await fetch(texte)).blob();
    await base.put('kv', image, IMAGE + id); changes++;
  }
  if (data.fond) { await ecrire('fond', await (await fetch(data.fond)).blob()); await appliquerFond(); }
  for (const r of data.recettes ?? []) {
    const exist = await base.get('recettes', r.id);
    if (!exist || exist.maj < r.maj) { await base.put('recettes', { ...r, photo: r.photo ? await (await fetch(r.photo)).blob() : undefined }); changes++; }
  }
  for (const store of STORES) {
    for (const x of data[store] ?? []) {
      const cle = store === 'pesees' ? x.date : x.id;
      const exist = await base.get(store, cle);
      if (!exist || (exist.maj ?? 0) < (x.maj ?? 0)) { await base.put(store, x); changes++; }
    }
  }
  if (changes) signaler();
  return changes;
}

export const depuisB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));

/** Lien perso (#/?cle=…) : charge une seule fois le paquet chiffré correspondant. */
export async function chargerPaquetPerso() {
  const depuisLien = new URLSearchParams(location.hash.split('?')[1] ?? '').get('cle');
  if (depuisLien) localStorage.setItem(CLE_LOCALE, depuisLien);
  const cle = depuisLien ?? localStorage.getItem(CLE_LOCALE);
  if (!cle) return;
  installerManifeste(cle);
  try {
    const brut = depuisB64u(cle);
    const empreinte = [...new Uint8Array(await crypto.subtle.digest('SHA-256', brut))].map((o) => o.toString(16).padStart(2, '0')).join('').slice(0, 20);
    if ((await lire<string>('paquet')) === empreinte) return;
    const r = await fetch(`${import.meta.env.BASE_URL}d/${empreinte}.bin`, { cache: 'no-store' });
    if (!r.ok) return;
    const buf = new Uint8Array(await r.arrayBuffer());
    const k = await crypto.subtle.importKey('raw', brut, 'AES-GCM', false, ['decrypt']);
    const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
    await restaurerDonnees(JSON.parse(new TextDecoder().decode(clair)));
    await ecrire('paquet', empreinte);
  } catch { /* lien incomplet ou paquet absent : l'appli reste utilisable */ }
}

/** L'icône ajoutée à l'écran d'accueil rouvre l'appli avec le lien perso (stockage séparé de Safari sur iPhone). */
function installerManifeste(cle: string) {
  const base = new URL('./', location.href).href;
  const m = {
    id: base, name: 'Forme', short_name: 'Forme', lang: 'fr', start_url: `${base}#/?cle=${cle}`, scope: base, display: 'standalone',
    background_color: '#1d2430', theme_color: '#1d2430',
    icons: [
      { src: `${base}icon-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${base}icon-512.png`, sizes: '512x512', type: 'image/png' },
    ],
  };
  const lien = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (lien) lien.href = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/manifest+json' }));
}
