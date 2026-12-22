/** Lit un nombre tapé au clavier : « 8,5 », « 8,,5 » ou « 8.5 kg » donnent 8.5 ; sans chiffre, null. Jamais NaN. */
export function lireNombre(v: string): number | null {
  const n = parseFloat(v.replace(/[^\d.,]/g, '').replace(/[.,]+/g, '.'));
  return Number.isFinite(n) ? n : null;
}
