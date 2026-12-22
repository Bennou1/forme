import { Component, type ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useGlisser } from './ui/glisser';
import { chargerDonneesDeDepart } from './lib/import';
import { chargerPaquetPerso } from './lib/sauvegarde';
import { demarrerSynchro } from './lib/synchro';
import { demarrerMontre } from './lib/montre';
import { ajusterSiBesoin } from './lib/etat';
import { BarreCote, Nav, useDonnees, useRoute } from './ui/base';
import { lireProfil } from './lib/db';
import { Accueil } from './pages/Accueil';
import { Nutrition } from './pages/Nutrition';
import { AjoutAliment } from './pages/AjoutAliment';
import { Muscu } from './pages/Muscu';
import { SeanceEnCours } from './pages/Seance';
import { FicheExercice } from './pages/Exercice';
import { Recap } from './pages/Recap';
import { EditeurRecette, RecetteIntegree, RecettePersoPage, Recettes } from './pages/Recettes';
import { Bilan } from './pages/Bilan';
import { Profil } from './pages/Profil';
import { PhotoPlat } from './pages/PhotoPlat';
import { Pas } from './pages/Pas';

export function App() {
  const { morceaux, params } = useRoute();
  const [pret, setPret] = useState(false);
  const profil = useDonnees(lireProfil);
  useEffect(() => { chargerPaquetPerso().then(chargerDonneesDeDepart).then(ajusterSiBesoin).catch(() => {}).finally(() => { setPret(true); demarrerSynchro(); demarrerMontre(); }); }, []);
  const [a, b, c, d] = morceaux;
  const zone = useRef<HTMLElement>(null);
  const ongletActuel = !a ? 'accueil' : ['nutrition', 'muscu', 'bilan'].includes(a) ? a : a === 'recettes' && !b ? 'recettes' : null;
  useGlisser(zone, ongletActuel, pret ? morceaux.join('/') || 'accueil' : '');
  if (!pret) return null;

  let page, onglet: string | null = null;
  switch (a) {
    case undefined: page = <Accueil />; onglet = 'accueil'; break;
    case 'nutrition': page = <Nutrition date={params.get('date') ?? undefined} />; onglet = 'nutrition'; break;
    case 'ajout': page = <AjoutAliment repas={params.get('repas') ?? 'dejeuner'} date={params.get('date') ?? undefined} />; break;
    case 'photo': page = <PhotoPlat repas={params.get('repas') ?? 'dejeuner'} date={params.get('date') ?? undefined} />; break;
    case 'muscu': page = <Muscu vue={params.get('vue') ?? undefined} />; onglet = 'muscu'; break;
    case 'seance': page = <SeanceEnCours id={b} />; break;
    case 'exercice': page = <FicheExercice id={decodeURIComponent(b)} seance={params.get('seance') ?? undefined} />; break;
    case 'recap': page = <Recap id={b} />; break;
    case 'recettes':
      if (!b) { page = <Recettes />; onglet = 'recettes'; }
      else if (b === 'nouvelle') page = <EditeurRecette />;
      else if (b === 'perso' && c) page = d === 'modifier' ? <EditeurRecette id={c} /> : <RecettePersoPage id={c} />;
      else page = <RecetteIntegree id={b} />;
      break;
    case 'bilan': page = <Bilan />; onglet = 'bilan'; break;
    case 'pas': page = <Pas />; break;
    case 'profil': page = <Profil />; break;
    default: page = <Accueil />; onglet = 'accueil';
  }
  return (
    <>
      <main ref={zone} class={`app${onglet ? '' : ' sans-nav'}${a === undefined ? ' large' : ''}`}>
        {a === undefined && <LienPerso />}
        {a === undefined && <Installer />}
        <Protection cle={morceaux.join('/')}>{page}</Protection>
      </main>
      {onglet && <Nav actif={onglet} />}
      <BarreCote actif={onglet} initiales={(profil?.prenom || 'Moi').slice(0, 2).toUpperCase()} />
    </>
  );
}

/** Si un écran plante, on affiche un message au lieu d'une page blanche ; les données ne sont pas touchées. */
class Protection extends Component<{ cle: string; children: ComponentChildren }, { erreur: boolean }> {
  state = { erreur: false };
  componentDidCatch() { this.setState({ erreur: true }); }
  componentDidUpdate(avant: { cle: string }) { if (avant.cle !== this.props.cle && this.state.erreur) this.setState({ erreur: false }); }
  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <section class="card col" style="margin-top:40px">
        <h2>Petit souci sur cet écran</h2>
        <div class="muted petit">Tes données sont intactes. Recharge l’appli pour continuer.</div>
        <button class="btn" onClick={() => location.reload()}>Recharger</button>
        <a class="btn contour" href="#/">Retour à l’accueil</a>
      </section>
    );
  }
}

/** Dans Safari sur iPhone : rappel pour installer l'appli (plein écran, hors ligne). */
function Installer() {
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installee = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  const [vu, setVu] = useState(localStorage.getItem('installer-vu') === '1');
  if (!iphone || installee || vu) return null;
  return (
    <section class="card col" style="gap:8px">
      <div class="between"><b>Installe Forme sur ton iPhone</b><button class="lien petit" style="min-height:0" onClick={() => { localStorage.setItem('installer-vu', '1'); setVu(true); }}>Plus tard</button></div>
      <div class="muted petit">Touche <b>Partager</b> en bas de Safari, puis <b>« Sur l’écran d’accueil »</b>. Forme s’ouvrira en plein écran, même sans réseau.</div>
    </section>
  );
}

/** Appli vide (ouverte sans le lien perso) : coller le lien suffit pour retrouver toutes ses données. */
function LienPerso() {
  const profil = useDonnees(async () => (await lireProfil()) ?? null); // null = aucun profil, undefined = en chargement
  const [lien, setLien] = useState('');
  const [erreur, setErreur] = useState(false);
  if (localStorage.getItem('forme-cle') || profil === undefined || profil?.prenom) return null;
  function valider() {
    const cle = lien.match(/cle=([\w-]{20,})/)?.[1];
    if (!cle) { setErreur(true); return; }
    localStorage.setItem('forme-cle', cle);
    location.hash = `/?cle=${cle}`;
    location.reload();
  }
  return (
    <section class="card col" style="gap:10px">
      <b>Tu as déjà des données ?</b>
      <div class="muted petit">Colle ton lien perso (celui qui contient « cle= ») : ton profil, tes séances et ta photo reviennent tout de suite.</div>
      <input class="champ" style="text-align:left;font-weight:400" placeholder="https://bennou1.github.io/forme/#/?cle=…" aria-label="Lien perso"
        value={lien} onInput={(e) => { setLien(e.currentTarget.value); setErreur(false); }} />
      {erreur && <div class="petit" role="status">Ce lien ne contient pas de clé. Copie le lien perso en entier.</div>}
      <button class="btn petit" disabled={!lien.trim()} onClick={valider}>Retrouver mes données</button>
    </section>
  );
}
