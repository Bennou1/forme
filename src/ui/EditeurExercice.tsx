// Création ou modification d'un exercice à toi : nom, type de charge, muscles, photo et conseils facultatifs.
import { useState } from 'preact/hooks';
import { NOM_MUSCLE, type Exercice, type Muscle, type TypeCharge } from '../data/exercices';
import { ecrireExercicePerso } from '../lib/exercicesPerso';
import { reduireImage } from '../lib/fond';
import { enTexte } from '../lib/sauvegarde';
import { Icone } from './base';

const TYPES: [TypeCharge, string, string][] = [
  ['charge', 'Avec charge', 'Tu notes des kg et des répétitions.'],
  ['pdc', 'Poids du corps', 'Tu notes les répétitions (et des kg si tu veux).'],
  ['leste', 'Lesté', 'Poids du corps, plus les kg que tu ajoutes.'],
  ['duree', 'Durée', 'Tu notes des minutes.'],
];
const MUSCLES = Object.keys(NOM_MUSCLE) as Muscle[];

export function EditeurExercice({ x, nom: nomDepart = '', fermer, fini }: { x?: Exercice; nom?: string; fermer: () => void; fini: (x: Exercice) => void }) {
  const [nom, setNom] = useState(x?.nom ?? nomDepart);
  const [type, setType] = useState<TypeCharge>(x?.type ?? 'charge');
  const [principaux, setPrincipaux] = useState<Muscle[]>(x?.principaux ?? []);
  const [secondaires, setSecondaires] = useState<Muscle[]>(x?.secondaires ?? []);
  const [photo, setPhoto] = useState(x?.photo);
  const [conseils, setConseils] = useState((x?.conseils ?? []).join('\n'));
  const [erreur, setErreur] = useState('');
  const pret = !!nom.trim() && principaux.length > 0;

  /** Un toucher : muscle principal ; deux : secondaire ; trois : retiré. */
  function toucher(m: Muscle) {
    if (principaux.includes(m)) { setPrincipaux(principaux.filter((y) => y !== m)); setSecondaires([...secondaires, m]); }
    else if (secondaires.includes(m)) setSecondaires(secondaires.filter((y) => y !== m));
    else setPrincipaux([...principaux, m]);
  }
  async function choisirPhoto(f?: File) {
    if (!f) return;
    try { setPhoto(await enTexte(await reduireImage(f, 700))); setErreur(''); } catch { setErreur('Photo illisible : essaie avec une autre.'); }
  }
  async function enregistrer() {
    if (!pret) return;
    fini(await ecrireExercicePerso({ id: x?.id, nom: nom.trim(), type, principaux, secondaires, photo, conseils: conseils.split('\n').map((l) => l.trim()).filter(Boolean) }));
  }

  return (
    <>
      <div class="between"><h2 style="font-size:18px">{x ? 'Modifier l’exercice' : 'Créer un exercice'}</h2><button class="lien" onClick={fermer}>Annuler</button></div>
      <label class="etiquette">Nom
        <input class="champ" style="text-align:left" placeholder="Ex. Hip thrust" value={nom} onInput={(e) => setNom(e.currentTarget.value)} />
      </label>
      <div class="col" style="gap:6px">
        <div class="row" style="gap:6px;flex-wrap:wrap" role="group" aria-label="Type d’exercice">
          {TYPES.map(([id, n]) => <button key={id} class={`chip${type === id ? ' actif' : ''}`} aria-pressed={type === id} onClick={() => setType(id)}>{n}</button>)}
        </div>
        <span class="muted petit">{TYPES.find(([id]) => id === type)![2]}</span>
      </div>
      <div class="col" style="gap:6px">
        <span class="petit"><b>Muscles travaillés</b> <span class="muted">· touche une fois : principal, deux fois : secondaire</span></span>
        <div class="row" style="gap:6px;flex-wrap:wrap">
          {MUSCLES.map((m) => {
            const p = principaux.includes(m), s = secondaires.includes(m);
            return (
              <button key={m} class={`chip${p ? ' actif' : ''}`} style={s ? 'border:2px solid var(--ink)' : ''} aria-pressed={p || s}
                aria-label={`${NOM_MUSCLE[m]}${p ? ', principal' : s ? ', secondaire' : ''}`} onClick={() => toucher(m)}>{NOM_MUSCLE[m]}{s ? ' (sec.)' : ''}</button>
            );
          })}
        </div>
      </div>
      <div class="row">
        {photo && <img src={photo} alt="" width={64} height={64} style="border-radius:12px;object-fit:cover;flex:none" />}
        <label class="btn contour petit" style="cursor:pointer;flex:1"><Icone n="photo" t={18} />{photo ? 'Changer la photo' : 'Photo (facultatif)'}
          <input type="file" accept="image/*" class="sr" onChange={(e) => choisirPhoto(e.currentTarget.files?.[0])} />
        </label>
        {photo && <button class="retour" aria-label="Retirer la photo" onClick={() => setPhoto(undefined)}><Icone n="poubelle" t={18} /></button>}
      </div>
      <label class="etiquette">Conseils (facultatif, un par ligne)
        <textarea class="champ" style="height:auto;min-height:72px;text-align:left;padding:10px 14px;border-radius:16px;font-weight:400;font-size:15px;resize:vertical"
          placeholder="Ex. Réglage du siège : 4" value={conseils} onInput={(e) => setConseils(e.currentTarget.value)} />
      </label>
      {erreur && <div class="erreur" role="alert">{erreur}</div>}
      <button class="btn" disabled={!pret} onClick={enregistrer}>{x ? 'Enregistrer' : 'Créer l’exercice'}</button>
      {!pret && <div class="muted petit">Il faut un nom et au moins un muscle principal.</div>}
    </>
  );
}
