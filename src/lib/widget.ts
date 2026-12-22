// Résumé du jour pour le widget iPhone (script Scriptable « Forme ») : un petit fichier chiffré, widget.bin, posé dans
// le dépôt privé à côté de la synchro. Le widget le déchiffre lui-même, et relit les pas directement chez intervals.icu.
import { ecrire, entreesDuJour, jour, lire, toutesPesees } from './db';
import { objectifsCourants, poidsActuel, prochaineRoutine } from './etat';
import { lireMontre } from './montre';
import { totaux } from './objectifs';
import { pasParDate } from './pas';

/** Activé une fois depuis l'iPhone ; suit la synchro pour que le Mac tienne aussi le widget à jour. */
export const widgetActif = async () => !!(await lire<{ actif: boolean }>('widget'))?.actif;
export const activerWidget = () => ecrire('widget', { actif: true, maj: Date.now() });

export async function resumeWidget() {
  const auj = jour();
  const [entrees, obj, pesees, pas, montre, suite] = await Promise.all([entreesDuJour(auj), objectifsCourants(), toutesPesees(), pasParDate(), lireMontre(), prochaineRoutine()]);
  const t = totaux(entrees), p = poidsActuel(pesees), r = Math.round;
  const cibles = (o: typeof obj.objectifs) => ({ kcal: o.kcal, proteines: o.proteines, glucides: o.glucides, lipides: o.lipides });
  return {
    v: 1, jour: auj,
    mange: { kcal: r(t.kcal), proteines: r(t.proteines), glucides: r(t.glucides), lipides: r(t.lipides) },
    objectif: cibles(obj.objectifs), objectifBase: cibles(obj.sansSport), sport: r(obj.objectifs.sport.kcal),
    poids: p ? { kg: p.kg, date: p.date } : null,
    pas: pas[auj] ?? null, pasHabituel: obj.profil.pasParJour,
    prochaine: suite?.routine.titre ?? null,
    montre: montre?.cle ? { cle: montre.cle, athlete: montre.athlete } : null,
  };
}
