import { Component, type ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useGlisser } from './ui/glisser';
import { chargerDonneesDeDepart } from './lib/import';
import { chargerPaquetPerso } from './lib/sauvegarde';
import { demarrerSynchro } from './lib/synchro';
import { demarrerMontre } from './lib/montre';
import { ajusterSiBesoin } from './lib/etat';
import { chargerExercicesPerso } from './lib/exercicesPerso';
import { garderImages } from './lib/images';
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
import { Physique } from './pages/Physique';
import { Bienvenue } from './pages/Bienvenue';
import { EditeurRoutine, Programmes } from './pages/Routines';
import { EtapesInstallation } from './ui/Installation';
import { appareil, installee } from './lib/partage';
import { CLE_LOCALE } from './lib/sauvegarde';

export function App() {
  const { morceaux, params } = useRoute();
  const [pret, setPret] = useState(false);
  const profil = useDonnees(async () => (await lireProfil()) ?? null); // null : aucun profil ; undefined : en lecture
  useEffect(() => { chargerPaquetPerso().then(chargerDonneesDeDepart).then(chargerExercicesPerso).then(ajusterSiBesoin).catch(() => {}).finally(() => { setPret(true); demarrerSynchro(); demarrerMontre(); garderImages(); }); }, []);
  const [a, b, c, d] = morceaux;
  const zone = useRef<HTMLElement>(null);
  const ongletActuel = !a ? 'accueil' : ['nutrition', 'muscu', 'bilan'].includes(a) ? a : a === 'recettes' && !b ? 'recettes' : null;
  useGlisser(zone, ongletActuel, pret ? morceaux.join('/') || 'accueil' : '');
  if (!pret || profil === undefined) return null;
  // Première ouverture : on guide. (Avec un lien perso, le profil arrive tout seul, éventuellement après la synchro.)
  if (!profil?.prenom && !localStorage.getItem(CLE_LOCALE)) return <main ref={zone} class="app sans-nav"><Protection cle="bienvenue"><Bienvenue /></Protection></main>;

  let page, onglet: string | null = null;
  switch (a) {
    case undefined: page = <Accueil />; onglet = 'accueil'; break;
    case 'nutrition': page = <Nutrition date={params.get('date') ?? undefined} />; onglet = 'nutrition'; break;
    case 'ajout': page = <AjoutAliment repas={params.get('repas') ?? 'dejeuner'} date={params.get('date') ?? undefined} />; break;
    case 'photo': page = <PhotoPlat repas={params.get('repas') ?? 'dejeuner'} date={params.get('date') ?? undefined} />; break;
    case 'muscu': page = <Muscu vue={params.get('vue') ?? undefined} />; onglet = 'muscu'; break;
    case 'seance': page = <SeanceEnCours id={b} />; break;
    case 'programmes': page = <Programmes />; break;
    case 'routine': page = <EditeurRoutine key={b} id={b ?? 'nouvelle'} />; break;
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
    case 'physique': page = <Physique />; break;
    case 'profil': page = <Profil />; break;
    default: page = <Accueil />; onglet = 'accueil';
  }
  return (
    <>
      <main ref={zone} class={`app${onglet ? '' : ' sans-nav'}${a === undefined ? ' large' : ''}`}>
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

/** Sur téléphone, dans le navigateur : rappel pour installer l'appli (plein écran, hors ligne). */
function Installer() {
  const [vu, setVu] = useState(localStorage.getItem('installer-vu') === '1');
  if (appareil() === 'ordinateur' || installee() || vu) return null;
  return (
    <section class="card col" style="gap:8px">
      <div class="between"><b>Installe Forme sur ton téléphone</b><button class="lien petit" style="min-height:0" onClick={() => { localStorage.setItem('installer-vu', '1'); setVu(true); }}>Plus tard</button></div>
      <div class="petit"><EtapesInstallation /></div>
      <div class="muted petit">{appareil() === 'iphone' ? 'Fais d’abord une sauvegarde dans Profil : l’appli installée démarre vide, tu la restaureras dedans.' : 'Forme s’ouvrira en plein écran, même sans réseau.'}</div>
    </section>
  );
}
