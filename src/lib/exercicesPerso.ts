// Exercices créés par toi. Chacun est rangé séparément (clé « exo:… ») : la synchro et la sauvegarde les emportent,
// et deux exercices créés sur deux appareils ne s'écrasent pas. Supprimé = caché du choix, l'historique garde son nom.
import { definirPerso, type Exercice, type Muscle, type TypeCharge } from '../data/exercices';
import { db, ecrire, signaler, surChangement, uid } from './db';

export interface ExercicePerso { id: string; nom: string; principaux: Muscle[]; secondaires: Muscle[]; type: TypeCharge; conseils: string[]; photo?: string; maj: number; supprime?: boolean }

const PREFIXE = 'exo:';
const plage = () => IDBKeyRange.bound(PREFIXE, `${PREFIXE}\uffff`);
const tous = async () => (await (await db()).getAll('kv', plage())) as ExercicePerso[];

export async function exercicesPerso(): Promise<Exercice[]> {
  return (await tous()).filter((e) => !e.supprime).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((e) => ({ ...e, perso: true }));
}

/** Rend les exercices créés connus de toute l'appli, et suit les changements (synchro comprise). */
export async function chargerExercicesPerso() {
  let vu = '';
  const relire = async () => {
    const l = await tous();
    const signature = l.map((e) => `${e.id}${e.maj}`).join();
    if (signature === vu) return;
    vu = signature;
    definirPerso(l.map((e) => ({ ...e, perso: true })));
    signaler();
  };
  await relire();
  surChangement(relire);
}

export async function ecrireExercicePerso(e: Omit<ExercicePerso, 'maj' | 'id'> & { id?: string }): Promise<Exercice> {
  const x: ExercicePerso = { ...e, id: e.id ?? `perso-${uid()}`, maj: Date.now() };
  definirPerso([...(await tous()).filter((y) => y.id !== x.id), x].map((y) => ({ ...y, perso: true })));
  await ecrire(PREFIXE + x.id, x);
  return { ...x, perso: true };
}
