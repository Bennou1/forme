// Photo de fond : stockée uniquement sur l'appareil (IndexedDB), jamais publiée.
import { ecrire, lire } from './db';

let urlActuelle: string | null = null;

export async function appliquerFond() {
  let blob = await lire<Blob>('fond');
  if (!blob) {
    // En local seulement : photo de départ fournie dans perso/ (absente du build publié).
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}perso/fond.png`, { cache: 'no-store' });
      if (r.ok && (r.headers.get('content-type') ?? '').startsWith('image/')) { blob = await r.blob(); await ecrire('fond', blob); }
    } catch { /* pas de photo */ }
  }
  if (urlActuelle) URL.revokeObjectURL(urlActuelle);
  urlActuelle = blob ? URL.createObjectURL(blob) : null;
  document.documentElement.style.setProperty('--photo', urlActuelle ? `url("${urlActuelle}")` : 'none');
}

/** Réduit une image (côté max en px) et la renvoie en JPEG, pour qu'elle reste légère. */
export async function reduireImage(f: Blob, max: number) {
  const img = await createImageBitmap(f);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.86));
}

/** Change la photo de fond (2 000 px max). */
export async function changerFond(f: File) {
  const blob = await reduireImage(f, 2000);
  await ecrire('fond', blob);
  await appliquerFond();
}
