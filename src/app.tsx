import { useEffect, useState } from 'preact/hooks';
import { chargerDonneesDeDepart } from './lib/import';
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

export function App() {
  const { morceaux, params } = useRoute();
  const [pret, setPret] = useState(false);
  const profil = useDonnees(lireProfil);
  useEffect(() => { chargerDonneesDeDepart().then(ajusterSiBesoin).finally(() => setPret(true)); }, []);
  if (!pret) return null;

  const [a, b, c, d] = morceaux;
  let page, onglet: string | null = null;
  switch (a) {
    case undefined: page = <Accueil />; onglet = 'accueil'; break;
    case 'nutrition': page = <Nutrition date={params.get('date') ?? undefined} />; onglet = 'nutrition'; break;
    case 'ajout': page = <AjoutAliment repas={params.get('repas') ?? 'dejeuner'} date={params.get('date') ?? undefined} />; break;
    case 'photo': page = <PhotoPlat repas={params.get('repas') ?? 'dejeuner'} date={params.get('date') ?? undefined} />; break;
    case 'muscu': page = <Muscu />; onglet = 'muscu'; break;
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
    case 'profil': page = <Profil />; break;
    default: page = <Accueil />; onglet = 'accueil';
  }
  return (
    <>
      <main class={`app${onglet ? '' : ' sans-nav'}${a === undefined ? ' large' : ''}`}>{page}</main>
      {onglet && <Nav actif={onglet} />}
      <BarreCote actif={onglet} initiales={(profil?.prenom || 'Moi').slice(0, 2).toUpperCase()} />
    </>
  );
}
