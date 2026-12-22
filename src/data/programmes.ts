// Programmes de muscu prêts à l'emploi : chaque programme crée des routines modifiables, faites à tour de rôle.
import { exercice } from './exercices';
import { ecrireRoutine } from '../lib/db';
import type { Routine } from '../lib/types';

/** [exercice, séries, répétitions] ; pour un exercice en durée, le dernier nombre est en minutes. */
type Ligne = [string, number, number];
export interface Programme { id: string; nom: string; lieu: 'salle' | 'maison'; rythme: string; pour: string; seances: { titre: string; exos: Ligne[] }[] }

export const PROGRAMMES: Programme[] = [
  {
    id: 'maison', nom: 'Maison, sans matériel', lieu: 'maison', rythme: '2 à 4 séances par semaine', pour: 'Pour commencer chez soi, au poids du corps.',
    seances: [
      { titre: 'Maison A', exos: [['squat-pdc', 3, 15], ['pompes-inclinees', 3, 10], ['pont-fessier', 3, 15], ['superman', 3, 12], ['plank', 3, 1]] },
      { titre: 'Maison B', exos: [['fentes-pdc', 3, 10], ['392887AA', 3, 8], ['dips-banc', 3, 10], ['crunch', 3, 15], ['mountain', 3, 1]] },
    ],
  },
  {
    id: 'full', nom: 'Corps entier en salle', lieu: 'salle', rythme: '2 à 3 séances par semaine', pour: 'Idéal pour débuter ou reprendre : tout le corps à chaque séance.',
    seances: [
      { titre: 'Corps entier A', exos: [['C7973E0E', 3, 10], ['db-bench', 3, 10], ['lat-pulldown', 3, 10], ['leg-curl-assis', 3, 12], ['422B08F1', 3, 12], ['plank', 3, 1]] },
      { titre: 'Corps entier B', exos: [['goblet', 3, 10], ['1DF4A847', 3, 10], ['militaire-halteres', 3, 10], ['rdl', 3, 10], ['curl-halteres', 3, 12], ['94B7239B', 3, 12]] },
    ],
  },
  {
    id: 'hautbas', nom: 'Haut / bas du corps', lieu: 'salle', rythme: '4 séances par semaine', pour: 'Pour progresser quand tu t’entraînes déjà régulièrement.',
    seances: [
      { titre: 'Haut du corps A', exos: [['couche-barre', 4, 8], ['rowing-barre', 4, 8], ['militaire-halteres', 3, 10], ['lat-pulldown', 3, 10], ['curl-halteres', 3, 12], ['94B7239B', 3, 12]] },
      { titre: 'Bas du corps A', exos: [['squat-barre', 4, 8], ['rdl', 3, 10], ['75A4F6C4', 3, 12], ['calf', 3, 15], ['plank', 3, 1]] },
      { titre: 'Haut du corps B', exos: [['incline-halteres', 4, 10], ['1DF4A847', 4, 10], ['422B08F1', 4, 12], ['face-pull', 3, 15], ['hammer', 3, 12], ['28BB4A95', 3, 10]] },
      { titre: 'Bas du corps B', exos: [['hip-thrust', 4, 10], ['C7973E0E', 3, 12], ['leg-curl-assis', 3, 12], ['fentes-halteres', 3, 10], ['cable-crunch', 3, 15]] },
    ],
  },
  {
    id: 'ppl', nom: 'Pousser / tirer / jambes', lieu: 'salle', rythme: '3, 5 ou 6 séances par semaine', pour: 'Plus de volume par muscle, pour les habitués.',
    seances: [
      { titre: 'Pousser', exos: [['couche-barre', 4, 8], ['incline-halteres', 3, 10], ['militaire-halteres', 3, 10], ['422B08F1', 4, 12], ['94B7239B', 3, 12]] },
      { titre: 'Tirer', exos: [['1B2B1E7C', 3, 8], ['rowing-barre', 3, 8], ['1DF4A847', 3, 10], ['face-pull', 3, 15], ['curl-barre', 3, 10], ['hammer', 3, 12]] },
      { titre: 'Jambes et abdos', exos: [['squat-barre', 4, 8], ['rdl', 3, 10], ['C7973E0E', 3, 12], ['leg-curl-assis', 3, 12], ['calf', 4, 15], ['cable-crunch', 3, 15]] },
    ],
  },
];

/** Programme conseillé selon le nombre de séances visées. */
export const programmeConseille = (lieu: 'salle' | 'maison', seances: number) => (lieu === 'maison' ? 'maison' : seances >= 5 ? 'ppl' : seances >= 4 ? 'hautbas' : 'full');

export async function ajouterProgramme(p: Programme) {
  const maintenant = Date.now();
  for (const [i, s] of p.seances.entries()) {
    await ecrireRoutine({
      id: `prog-${p.id}-${i}`, titre: s.titre, creee: maintenant, maj: maintenant,
      exercices: s.exos.map(([id, series, reps]) => {
        const x = exercice(id), duree = x.type === 'duree';
        return { exerciceId: id, nom: x.nom, series: Array.from({ length: series }, () => ({ kg: null, reps: duree ? null : reps, duree: duree ? reps * 60 : null })) };
      }),
    } satisfies Routine);
  }
}
