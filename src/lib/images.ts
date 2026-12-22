// Images des exercices et des recettes : hébergées ailleurs, donc gardées sur l'appareil une bonne fois pour toutes
// dans un cache à part, que les mises à jour de l'appli n'effacent pas (même nom dans public/sw.js).
import { EXERCICES, imagesExercice } from '../data/exercices';
import { VUES_INTEGREES } from './recettes';

const CACHE_IMAGES = 'forme-images';

/** En arrière-plan, une image à la fois : celles qui manquent sont prises maintenant, pour s'afficher sans réseau. */
export async function garderImages() {
  if (!('caches' in window) || !('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  await new Promise((ok) => setTimeout(ok, 4000));   // l'écran d'abord
  const urls = [...EXERCICES.flatMap(imagesExercice), ...VUES_INTEGREES.map((v) => v.image)].filter((u): u is string => !!u && u.startsWith('https:'));
  try {
    const c = await caches.open(CACHE_IMAGES);
    for (const u of urls) {
      if (!navigator.onLine) return;
      if (!(await c.match(u, { ignoreVary: true }))) await c.add(u).catch(() => {});
    }
  } catch { /* pas de place ou cache refusé : les images restent en ligne */ }
}
