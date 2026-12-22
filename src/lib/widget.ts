// Résumé du jour pour le widget iPhone (widget de l'appli Claude). Il ne peut contenir aucune clé : Forme écrit donc
// ces quelques chiffres, sans nom, dans un gist secret (adresse non listée) dont l'identifiant est rangé dans le dépôt privé.
import { entreesDuJour, jour, toutesPesees } from './db';
import { objectifsCourants, poidsActuel } from './etat';
import { totaux } from './objectifs';
import { pasParDate } from './pas';

export async function resumeWidget() {
  const auj = jour();
  const [entrees, obj, pesees, pas] = await Promise.all([entreesDuJour(auj), objectifsCourants(), toutesPesees(), pasParDate()]);
  const t = totaux(entrees), p = poidsActuel(pesees), r = Math.round;
  const cibles = (o: typeof obj.objectifs) => ({ kcal: o.kcal, proteines: o.proteines, glucides: o.glucides, lipides: o.lipides });
  return {
    v: 1, jour: auj,
    mange: { kcal: r(t.kcal), proteines: r(t.proteines), glucides: r(t.glucides), lipides: r(t.lipides) },
    objectif: cibles(obj.objectifs), objectifBase: cibles(obj.sansSport),
    poids: p ? { kg: p.kg, date: p.date } : null,
    pas: pas[auj] ?? null, pasHabituel: obj.profil.pasParJour,
  };
}
