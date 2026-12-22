// Pas quotidiens. Deux sources :
//  - la montre (Garmin Connect → intervals.icu), relue toutes les 5 minutes quand l'appli est affichée ;
//  - la saisie à la main, utilisée seulement les jours où la montre n'a rien envoyé.
// Les pas de la montre restent sur l'appareil (chaque appareil les relit lui-même) : la synchro n'a rien à renvoyer.
import { ecrire, lire } from './db';

export interface PasMontre {
  jours: Record<string, number>;
  verifieLe: number;       // dernière lecture réussie d'intervals.icu
  envoyeLe?: number;       // dernier envoi de Garmin pour aujourd'hui
  erreur?: string;
  recus?: number;          // jours renvoyés par intervals.icu à la dernière lecture (avec ou sans pas)
  garmin?: ReglagesGarmin; // relu seulement quand les pas du jour manquent
}
/** Réglages Garmin côté intervals.icu ; undefined = intervals.icu ne l'a pas dit. */
export interface ReglagesGarmin { relie?: boolean; bienEtre?: boolean; pasCoches?: boolean }
interface PasSaisis { jours: Record<string, number>; maj: number }

export const lirePasMontre = () => lire<PasMontre>('pas');
export const ecrirePasMontre = (p: PasMontre) => ecrire('pas', p);

export async function saisirPas(date: string, pas: number) {
  const s = await lire<PasSaisis>('pas-saisis');
  await ecrire('pas-saisis', { jours: { ...s?.jours, [date]: Math.round(pas) }, maj: Date.now() } satisfies PasSaisis);
}

/** Pas par jour (AAAA-MM-JJ → nombre), la montre d'abord. */
export async function pasParDate(): Promise<Record<string, number>> {
  const [montre, saisis] = await Promise.all([lirePasMontre(), lire<PasSaisis>('pas-saisis')]);
  return { ...saisis?.jours, ...montre?.jours };
}

/** Mêmes hypothèses que le calcul de la dépense : foulée ≈ 0,72 m, ≈ 0,5 kcal par kg et par km. */
export const kmPas = (pas: number) => pas * 0.00072;
export const kcalPas = (pas: number, poids: number) => kmPas(pas) * poids * 0.5;

export type CausePas = 'recus' | 'erreur' | 'jamais-lu' | 'garmin-non-relie' | 'bien-etre-coupe' | 'pas-decoches' | 'sans-pas' | 'retard';

/** Pourquoi les pas de la montre manquent aujourd'hui. */
export function causePas(e: PasMontre | undefined | null, auj: string): { cause: CausePas; dernier?: string } {
  const dernier = Object.keys(e?.jours ?? {}).sort().pop();
  if (e?.erreur) return { cause: 'erreur', dernier };
  if (!e?.verifieLe) return { cause: 'jamais-lu' };
  if (e.jours[auj] !== undefined) return { cause: 'recus', dernier };
  if (e.garmin?.relie === false) return { cause: 'garmin-non-relie', dernier };
  if (e.garmin?.bienEtre === false) return { cause: 'bien-etre-coupe', dernier };
  if (e.garmin?.pasCoches === false) return { cause: 'pas-decoches', dernier };
  return { cause: dernier ? 'retard' : 'sans-pas', dernier };
}
