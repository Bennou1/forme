// Photos du physique. La fiche (date, vue) est une clé « physique:<id> » qui voyage avec le reste des données ;
// l'image est une clé « photo:<id> » gardée sur l'appareil et synchronisée à part, chiffrée, dans le dépôt privé.
// Rien de tout ça n'est jamais publié avec le site.
import { db, signaler, uid } from './db';
import { reduireImage } from './fond';

export type Vue = 'face' | 'dos' | 'gauche' | 'droite';
export const VUES: [Vue, string][] = [['face', 'Face'], ['dos', 'Dos'], ['gauche', 'Profil gauche'], ['droite', 'Profil droit']];
export interface PhotoPhysique { id: string; date: string; vue: Vue; maj: number; supprime?: boolean }

export const FICHE = 'physique:', IMAGE = 'photo:';
/** Une photo toutes les 2 semaines : avant, la différence ne se voit pas. */
export const JOURS_ENTRE_PHOTOS = 14;

/** Toutes les fiches, supprimées comprises (la synchro en a besoin). */
export async function fichesPhysique() {
  return (await (await db()).getAll('kv', IDBKeyRange.bound(FICHE, `${FICHE}\uffff`))) as PhotoPhysique[];
}
/** Photos visibles, de la plus ancienne à la plus récente. */
export const photosPhysique = async () => (await fichesPhysique()).filter((p) => !p.supprime).sort((a, b) => a.date.localeCompare(b.date) || a.maj - b.maj);

export const lireImage = async (id: string) => (await (await db()).get('kv', IMAGE + id)) as Blob | undefined;

export async function ajouterPhoto(f: Blob, date: string, vue: Vue) {
  const image = await reduireImage(f, 1400);
  const p: PhotoPhysique = { id: uid(), date, vue, maj: Date.now() };
  const base = await db();
  await base.put('kv', image, IMAGE + p.id);
  await base.put('kv', p, FICHE + p.id);
  signaler();
  return p;
}
export async function supprimerPhoto(p: PhotoPhysique) {
  const base = await db();
  await base.delete('kv', IMAGE + p.id);
  await base.put('kv', { ...p, supprime: true, maj: Date.now() }, FICHE + p.id);
  signaler();
}
