// Résumé du jour pour le widget iPhone (widget de l'appli Claude). Il ne peut contenir aucune clé : Forme écrit donc
// ces quelques chiffres, sans nom, dans un gist secret (adresse non listée) dont l'identifiant est rangé dans le dépôt privé.
import { entreesDuJour, jour, toutesPesees } from './db';
import { decaler, objectifsCourants, poidsActuel, prochaineRoutine, sportParJour } from './etat';
import { baseMetabolique, totaux } from './objectifs';
import { pasParDate } from './pas';
import { REPAS } from './types';

export async function resumeWidget() {
  const auj = jour();
  const [entrees, obj, pesees, pas, suite] = await Promise.all([entreesDuJour(auj), objectifsCourants(), toutesPesees(), pasParDate(), prochaineRoutine()]);
  const debut = decaler(auj, -6);
  const sport = await sportParJour(debut, auj, obj.poids, baseMetabolique(obj.profil, obj.poids).bmr);
  const t = totaux(entrees), p = poidsActuel(pesees), r = Math.round;
  const cibles = (o: typeof obj.objectifs) => ({ kcal: o.kcal, proteines: o.proteines, glucides: o.glucides, lipides: o.lipides });
  return {
    v: 2, jour: auj,
    mange: { kcal: r(t.kcal), proteines: r(t.proteines), glucides: r(t.glucides), lipides: r(t.lipides) },
    objectif: cibles(obj.objectifs), objectifBase: cibles(obj.sansSport),
    poids: p ? { kg: p.kg, date: p.date } : null,
    pas: pas[auj] ?? null, pasHabituel: obj.profil.pasParJour,
    // Mini-Forme : calories par repas, prochaine séance, sport des 7 derniers jours, 30 dernières pesées. Pas d'aliment, de photo ni de nom.
    repas: REPAS.map((x) => ({ nom: x.nom, kcal: r(totaux(entrees.filter((e) => e.repas === x.id)).kcal) })),
    seance: suite ? {
      titre: suite.routine.titre,
      exos: suite.routine.exercices.slice(0, 12).map((e) => {
        const max = e.series.reduce((a, x) => ((x.kg ?? 0) > (a?.kg ?? 0) ? x : a), e.series[0]);
        return { nom: e.nom.slice(0, 60), series: e.series.length, reps: max?.reps ?? null, kg: max?.kg ?? null };
      }),
    } : null,
    sport: Array.from({ length: 7 }, (_, i) => decaler(debut, i)).map((d) => ({ jour: d, kcal: r(sport.get(d)?.kcal ?? 0) })),
    courbe: [...pesees].sort((a, b) => a.date.localeCompare(b.date)).slice(-30).map((x) => ({ jour: x.date, kg: x.kg })),
  };
}
