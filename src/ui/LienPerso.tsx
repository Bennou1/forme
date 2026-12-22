import { useState } from 'preact/hooks';
import { lireProfil } from '../lib/db';
import { useDonnees } from './base';

/** Appli ouverte sans le lien perso : le coller suffit pour retrouver ses données, ou pour pouvoir activer la synchro. */
export function LienPerso({ pourSynchro = false }: { pourSynchro?: boolean }) {
  const profil = useDonnees(async () => (await lireProfil()) ?? null); // null = aucun profil, undefined = en chargement
  const [lien, setLien] = useState('');
  const [erreur, setErreur] = useState(false);
  if (localStorage.getItem('forme-cle') || profil === undefined || (profil?.prenom && !pourSynchro)) return null;
  function valider() {
    const cle = lien.match(/cle=([\w-]{20,})/)?.[1];
    if (!cle) { setErreur(true); return; }
    localStorage.setItem('forme-cle', cle);
    location.hash = `/?cle=${cle}`;
    location.reload();
  }
  return (
    <section class="card col" style="gap:10px">
      {pourSynchro ? <h2>Synchronisation</h2> : <b>Tu as déjà des données ?</b>}
      <div class="muted petit">{pourSynchro
        ? 'Pour sauvegarder tes données en ligne, colle d’abord ton lien perso (celui qui contient « cle= ») : c’est lui qui les chiffre.'
        : 'Colle ton lien perso (celui qui contient « cle= ») : ton profil, tes séances et ta photo reviennent tout de suite.'}</div>
      <input class="champ" style="text-align:left;font-weight:400" placeholder="https://bennou1.github.io/forme/#/?cle=…" aria-label="Lien perso"
        value={lien} onInput={(e) => { setLien(e.currentTarget.value); setErreur(false); }} />
      {erreur && <div class="petit" role="status">Ce lien ne contient pas de clé. Copie le lien perso en entier.</div>}
      <button class="btn petit" disabled={!lien.trim()} onClick={valider}>{pourSynchro ? 'Continuer' : 'Retrouver mes données'}</button>
    </section>
  );
}
