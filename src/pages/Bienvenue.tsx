// Premier lancement : installation, profil, objectif et programme de muscu. Rien n'est écrit avant le dernier bouton.
import { useState } from 'preact/hooks';
import { PROGRAMMES, ajouterProgramme, programmeConseille } from '../data/programmes';
import { ecrirePesee, ecrireProfil, jour } from '../lib/db';
import { PROFIL_DEFAUT } from '../lib/etat';
import { calculerObjectifs, imc, perteParSemaine, secheBloquee } from '../lib/objectifs';
import { lireNombre } from '../lib/nombre';
import { appareil, installee } from '../lib/partage';
import { restaurerDonnees } from '../lib/sauvegarde';
import type { Profil, Sexe } from '../lib/types';
import { MACROS, fmt } from '../ui/base';
import { EtapesInstallation } from '../ui/Installation';
import { LienPerso } from '../ui/LienPerso';

type Etape = 'installer' | 'toi' | 'activite' | 'objectif' | 'programme' | 'resultat';

/** Masse grasse estimée d'après la corpulence, l'âge et le sexe (formule de Deurenberg, 1991) : modifiable ensuite dans Profil. */
const masseGrasse = (sexe: Sexe, age: number, indice: number) =>
  Math.round(Math.max(sexe === 'homme' ? 8 : 15, Math.min(50, 1.2 * indice + 0.23 * age - (sexe === 'homme' ? 10.8 : 0) - 5.4)));

export function Bienvenue() {
  const surTelephone = appareil() !== 'ordinateur' && !installee();
  const [etape, setEtape] = useState<Etape>(surTelephone ? 'installer' : 'toi');
  const [prenom, setPrenom] = useState('');
  const [sexe, setSexe] = useState<Sexe | null>(null);
  const [age, setAge] = useState(''), [taille, setTaille] = useState(''), [poids, setPoids] = useState('');
  const [p, setP] = useState<Profil>({ ...PROFIL_DEFAUT, pasParJour: 6000 });
  const [lieu, setLieu] = useState<'salle' | 'maison'>('salle');
  const [programme, setProgramme] = useState<string | null | undefined>(); // undefined : le conseillé ; null : aucun
  const [erreur, setErreur] = useState('');
  const [deja, setDeja] = useState(false);
  const [attente, setAttente] = useState(false);
  const set = (x: Partial<Profil>) => setP({ ...p, ...x });

  const muscu = p.seancesMuscuParSemaine > 0;
  const suite: Etape[] = ['toi', 'activite', 'objectif', ...(muscu ? ['programme' as const] : []), 'resultat'];
  const rang = suite.indexOf(etape);
  const aller = (e: Etape) => { setErreur(''); setEtape(e); scrollTo(0, 0); };

  const kg = lireNombre(poids) ?? 0;
  const profil: Profil = { ...p, prenom: prenom.trim(), sexe: sexe ?? 'homme', age: Math.round(lireNombre(age) ?? 0), tailleCm: lireNombre(taille) ?? 0 };
  if (profil.tailleCm > 0 && profil.tailleCm < 3) profil.tailleCm = Math.round(profil.tailleCm * 100); // « 1,75 »
  if (kg && profil.tailleCm) profil.masseGrassePct = masseGrasse(profil.sexe, profil.age, imc(profil, kg));
  const bloque = kg && profil.tailleCm ? secheBloquee(profil, kg) : null;
  if (bloque && profil.objectif === 'seche') profil.objectif = 'maintien';
  const conseille = programmeConseille(lieu, p.seancesMuscuParSemaine);
  const choisi = !muscu || programme === null ? null : programme ?? conseille;

  const perte = (rythme: Profil['rythme']) => fmt(perteParSemaine({ ...profil, rythme }, kg), 1);

  function validerToi() {
    if (!profil.prenom) return setErreur('Écris ton prénom.');
    if (!sexe) return setErreur('Choisis homme ou femme : le calcul des calories en dépend.');
    if (profil.age < 13 || profil.age > 99) return setErreur('Écris ton âge (Forme est faite pour les 13 ans et plus).');
    if (profil.tailleCm < 120 || profil.tailleCm > 230) return setErreur('Écris ta taille en centimètres, par exemple 172.');
    if (kg < 30 || kg > 300) return setErreur('Écris ton poids en kilos, par exemple 68,5.');
    aller('activite');
  }

  async function terminer() {
    setAttente(true);
    const prog = PROGRAMMES.find((x) => x.id === choisi);
    if (prog) await ajouterProgramme(prog);
    await ecrirePesee(jour(), kg);
    location.hash = '/';
    await ecrireProfil(profil); // en dernier : c'est lui qui ouvre l'accueil
  }

  async function restaurer(f: File) {
    try {
      const data = JSON.parse(await f.text());
      if (!data?.kv?.profil) throw new Error();
      await restaurerDonnees(data);
    } catch { setErreur('Ce fichier n’est pas une sauvegarde Forme.'); }
  }

  const choix = <T,>(options: [T, string, string?][], valeur: T, changer: (v: T) => void, nom: string) => (
    <div class="choix" role="radiogroup" aria-label={nom}>
      {options.map(([v, titre, detail]) => (
        <button key={String(v)} role="radio" aria-checked={valeur === v} class={valeur === v ? 'actif' : ''} onClick={() => changer(v)}>
          <b>{titre}</b>{detail && <span>{detail}</span>}
        </button>
      ))}
    </div>
  );
  const boutons = (texte: string, suivant: () => void) => (
    <div class="col" style="margin-top:auto;padding-top:8px">
      {erreur && <div class="erreur" role="alert" style="text-align:center">{erreur}</div>}
      <button class="btn" disabled={attente} onClick={suivant}>{texte}</button>
      {rang > 0 && <button class="lien petit" style="align-self:center" onClick={() => aller(suite[rang - 1])}>Retour</button>}
    </div>
  );
  const champ = (label: string, v: string, f: (x: string) => void, exemple: string) => (
    <label class="etiquette">{label}<input class="champ" inputMode="decimal" placeholder={exemple} value={v} onInput={(e) => { f(e.currentTarget.value); setErreur(''); }} /></label>
  );

  let page;
  switch (etape) {
    case 'installer': page = (
      <>
        <img src="./icon-192.png" alt="" width={84} height={84} style="border-radius:20px" />
        <h1 class="titre-statut">Bienvenue dans Forme.<br /><span>Installe-la d’abord.</span></h1>
        <div class="muted">Tes repas, ta muscu, ta course et ton poids au même endroit. Gratuit, sans compte, sans pub.</div>
        <section class="card col" style="gap:14px"><EtapesInstallation /></section>
        {appareil() === 'iphone' && <div class="muted petit">Commence bien depuis l’icône : ce que tu notes dans Safari ne passe pas dans l’appli installée.</div>}
        <button class="lien petit" style="align-self:center;margin-top:auto" onClick={() => { localStorage.setItem('installer-vu', '1'); aller('toi'); }}>Continuer sans installer</button>
      </>
    ); break;
    case 'toi': page = (
      <>
        <h1 class="titre-statut">Bienvenue.<br /><span>Faisons connaissance.</span></h1>
        <section class="card col">
          <label class="etiquette">Prénom<input class="champ" style="text-align:left" autoComplete="given-name" value={prenom} onInput={(e) => { setPrenom(e.currentTarget.value); setErreur(''); }} /></label>
          {choix<Sexe | null>([['femme', 'Femme'], ['homme', 'Homme']], sexe, (v) => { setSexe(v); setErreur(''); }, 'Sexe')}
          <div class="grid3">{champ('Âge', age, setAge, '30')}{champ('Taille (cm)', taille, setTaille, '172')}{champ('Poids (kg)', poids, setPoids, '68,5')}</div>
          <div class="muted petit">Ces chiffres restent sur ton appareil. Ils servent à calculer tes calories et tes protéines.</div>
        </section>
        {deja ? (
          <>
            <LienPerso />
            <label class="btn contour petit" style="cursor:pointer">Restaurer un fichier de sauvegarde
              <input type="file" accept=".json,application/json" class="sr" onChange={(e) => e.currentTarget.files?.[0] && restaurer(e.currentTarget.files[0])} />
            </label>
          </>
        ) : <button class="lien petit" style="align-self:center" onClick={() => setDeja(true)}>J’ai déjà des données Forme</button>}
        {boutons('Continuer', validerToi)}
      </>
    ); break;
    case 'activite': page = (
      <>
        <h1 class="titre-statut">Tes journées.<br /><span>Même à peu près.</span></h1>
        <section class="card col"><h2>Tu es plutôt</h2>{choix([[true, 'Assis', 'Bureau, études'], [false, 'Debout', 'Métier actif']], p.journeeAssise, (v) => set({ journeeAssise: v }), 'Journée')}</section>
        <section class="card col"><h2>Tu marches</h2>{choix([[3500, 'Peu', '≈ 3 500 pas'], [6000, 'Normal', '≈ 6 000 pas'], [10000, 'Beaucoup', '≈ 10 000 pas']], p.pasParJour, (v) => set({ pasParJour: v }), 'Pas par jour')}</section>
        <section class="card col"><h2>Muscu par semaine</h2><Compteur nom="séances de muscu" valeur={p.seancesMuscuParSemaine} changer={(n) => set({ seancesMuscuParSemaine: n })} /></section>
        <section class="card col"><h2>Courses à pied par semaine</h2><Compteur nom="courses" valeur={p.sortiesCourseParSemaine} changer={(n) => set({ sortiesCourseParSemaine: n })} /></section>
        {boutons('Continuer', () => aller('objectif'))}
      </>
    ); break;
    case 'objectif': page = (
      <>
        <h1 class="titre-statut">Ton objectif.<br /><span>Tu pourras en changer.</span></h1>
        <section class="card col">
          {choix<Profil['objectif']>([...(bloque ? [] : [['seche', 'Perdre du gras', 'En gardant ton muscle'] as [Profil['objectif'], string, string]]), ['maintien', 'Rester stable', 'Mieux manger, bouger'], ['masse', 'Prendre du muscle', 'Un peu plus chaque jour']], profil.objectif, (v) => set({ objectif: v }), 'Objectif')}
          {bloque && <div class="muted petit">{bloque === 'mineur' ? 'Avant 18 ans, Forme ne propose pas de perte de poids : parles-en à un médecin.' : 'Ton poids est déjà bas pour ta taille : Forme ne propose pas d’en perdre.'}</div>}
        </section>
        {profil.objectif === 'seche' && (
          <section class="card col"><h2>À quel rythme ?</h2>{choix<Profil['rythme']>([['doux', 'Doux', `≈ ${perte('doux')} kg par semaine`], ['moyen', 'Moyen', `≈ ${perte('moyen')} kg`], ['rapide', 'Rapide', `≈ ${perte('rapide')} kg`]], p.rythme, (v) => set({ rythme: v }), 'Rythme')}
            <div class="muted petit">Doux est le plus facile à tenir.</div></section>
        )}
        <div class="muted petit">Forme donne des repères, pas un avis médical. Grossesse, allaitement, maladie ou rapport difficile à la nourriture : vois d’abord avec un médecin.</div>
        {boutons('Continuer', () => aller(muscu ? 'programme' : 'resultat'))}
      </>
    ); break;
    case 'programme': page = (
      <>
        <h1 class="titre-statut">Ton programme.<br /><span>Prêt à lancer.</span></h1>
        <section class="card col"><h2>Tu t’entraînes</h2>{choix<'salle' | 'maison'>([['salle', 'En salle'], ['maison', 'À la maison']], lieu, (v) => { setLieu(v); setProgramme(undefined); }, 'Lieu')}</section>
        <div class="choix colonne" role="radiogroup" aria-label="Programme">
          {PROGRAMMES.filter((x) => x.lieu === lieu).map((x) => (
            <button key={x.id} role="radio" aria-checked={choisi === x.id} class={choisi === x.id ? 'actif' : ''} onClick={() => setProgramme(x.id)}>
              <b>{x.nom}{x.id === conseille ? ' · conseillé' : ''}</b><span>{x.rythme}. {x.pour}</span>
            </button>
          ))}
          <button role="radio" aria-checked={choisi === null} class={choisi === null ? 'actif' : ''} onClick={() => setProgramme(null)}><b>J’ai déjà mon programme</b><span>Tu le créeras dans Sport, exercice par exercice.</span></button>
        </div>
        {boutons('Continuer', () => aller('resultat'))}
      </>
    ); break;
    default: {
      const o = calculerObjectifs(profil, kg);
      page = (
        <>
          <h1 class="titre-statut">C’est prêt, {profil.prenom}.<br /><span>{fmt(o.kcal)} kcal par jour.</span></h1>
          <section class="card col">
            <div class="carte-titre">Tes repères d’un jour sans sport</div>
            <div class="grid4">{MACROS.map((m) => <div class="pill-macro" key={m.cle} style={{ '--c': m.couleur }}><b>{o[m.cle]} g</b><i class="puce" style="margin-inline:auto" /><span>{m.nom}</span></div>)}</div>
            <div class="muted petit">{o.explication[3]} Chaque séance ajoute ses calories, et ta balance corrige l’estimation chaque semaine.</div>
          </section>
          <section class="card col" style="gap:14px">
            <ol class="etapes">
              <li><span class="numero">1</span><span><b>Mange</b> : cherche l’aliment ou scanne son code-barres.</span></li>
              <li><span class="numero">2</span><span><b>Bouge</b> : {choisi ? 'ta première séance t’attend dans Sport.' : 'note tes séances et tes courses dans Sport.'}</span></li>
              <li><span class="numero">3</span><span><b>Pèse-toi</b> le matin à jeun, 3 à 4 fois par semaine.</span></li>
            </ol>
          </section>
          <div class="muted petit">Tes données sont seulement sur cet appareil : pense à faire une sauvegarde de temps en temps dans Profil.</div>
          {boutons(attente ? 'Un instant…' : 'Commencer', terminer)}
        </>
      );
    }
  }
  return (
    <div class="bienvenue">
      {rang >= 0 && <div class="progres" role="progressbar" aria-label="Étapes" aria-valuemin={1} aria-valuemax={suite.length} aria-valuenow={rang + 1}>{suite.map((e, i) => <i key={e} class={i <= rang ? 'fait' : ''} />)}</div>}
      {page}
    </div>
  );
}

function Compteur({ nom, valeur, changer }: { nom: string; valeur: number; changer: (n: number) => void }) {
  return (
    <div class="between">
      <button class="rond clair" style="width:44px;height:44px;border-radius:22px;font-size:22px" disabled={valeur <= 0} aria-label={`Moins de ${nom}`} onClick={() => changer(valeur - 1)}>−</button>
      <span class="chiffre" aria-live="polite">{valeur}</span>
      <button class="rond clair" style="width:44px;height:44px;border-radius:22px;font-size:22px" disabled={valeur >= 7} aria-label={`Plus de ${nom}`} onClick={() => changer(valeur + 1)}>+</button>
    </div>
  );
}
