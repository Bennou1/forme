// Comment installer Forme, selon le téléphone et le navigateur.
import { useEffect, useState } from 'preact/hooks';
import { LIEN_PUBLIC, appareil, dansUneAppli, installer, invitePrete, suivreInvite } from '../lib/partage';

export function EtapesInstallation() {
  const [pret, setPret] = useState(invitePrete());
  const [copie, setCopie] = useState('');
  useEffect(() => suivreInvite(() => setPret(invitePrete())), []);
  const type = appareil();
  if (dansUneAppli()) return (
    <>
      <div class="muted">Tu es dans le navigateur d’une autre appli : l’installation n’y marche pas. Ouvre ce lien dans <b>{type === 'android' ? 'Chrome' : 'Safari'}</b>.</div>
      <button class="btn" onClick={async () => { try { await navigator.clipboard.writeText(LIEN_PUBLIC); setCopie('Lien copié : ouvre ton navigateur et colle-le.'); } catch { setCopie(LIEN_PUBLIC); } }}>Copier le lien</button>
      {copie && <div class="petit" role="status">{copie}</div>}
    </>
  );
  if (pret) return <button class="btn" onClick={() => installer()}>Installer Forme</button>;
  const etapes = type === 'iphone'
    ? [<>Touche <b>Partager</b> <IconePartager /> dans Safari (sur les iPhone récents, il est derrière les <b>⋯</b> en bas à droite).</>, <>Fais défiler et choisis <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</>, <>Ferme cette page et ouvre <b>Forme</b> depuis ton écran d’accueil.</>]
    : [<>Ouvre le menu <b>⋮</b> de Chrome, en haut à droite.</>, <>Choisis <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b>.</>, <>Ouvre <b>Forme</b> depuis ton écran d’accueil.</>];
  return (
    <ol class="etapes">
      {etapes.map((x, i) => <li key={i}><span class="numero">{i + 1}</span><span>{x}</span></li>)}
    </ol>
  );
}

const IconePartager = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px" aria-hidden="true">
    <path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2" />
  </svg>
);
