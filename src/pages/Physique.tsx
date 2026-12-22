// Évolution du physique : une photo par vue toutes les 2 semaines, et la comparaison avant / après.
import { useEffect, useState } from 'preact/hooks';
import { jour, toutesPesees } from '../lib/db';
import { decaler } from '../lib/etat';
import { tendancePoids } from '../lib/objectifs';
import { JOURS_ENTRE_PHOTOS, VUES, ajouterPhoto, lireImage, photosPhysique, supprimerPhoto, type PhotoPhysique, type Vue } from '../lib/physique';
import { BarreHaut, Icone, fmt, useDonnees } from '../ui/base';

const dateLongue = (x: string) => new Date(`${x}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const dateCourte = (x: string) => new Date(`${x}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });

export function Physique() {
  const d = useDonnees(async () => ({ photos: await photosPhysique(), poids: tendancePoids(await toutesPesees()) }));
  const [vue, setVue] = useState<Vue>('face');
  const [choix, setChoix] = useState<{ avant?: string; apres?: string }>({});
  const [date, setDate] = useState(jour());
  const [etat, setEtat] = useState('');
  if (!d) return null;
  const { photos, poids } = d;
  const liste = photos.filter((p) => p.vue === vue);
  const apres = liste.find((p) => p.id === choix.apres) ?? liste[liste.length - 1];
  const avant = liste.find((p) => p.id === choix.avant) ?? liste[0];
  const deux = liste.length > 1;
  const derniere = photos[photos.length - 1]?.date;
  const prochaine = derniere && decaler(derniere, JOURS_ENTRE_PHOTOS);
  const nomVue = VUES.find(([v]) => v === vue)![1];
  /** Poids lissé le plus proche de la date, à 4 jours près. */
  const poidsLe = (x: string) => {
    const p = [...poids].sort((a, b) => Math.abs(Date.parse(a.date) - Date.parse(x)) - Math.abs(Date.parse(b.date) - Date.parse(x)))[0];
    return p && Math.abs(Date.parse(p.date) - Date.parse(x)) <= 4 * 86400000 ? p.tendance : null;
  };
  const changer = (v: Vue) => { setVue(v); setChoix({}); };

  async function ajouter(input: HTMLInputElement) {
    const f = input.files?.[0];
    if (!f) return;
    setEtat('Ajout…');
    try { await ajouterPhoto(f, date || jour(), vue); setChoix({}); setEtat(''); } catch { setEtat('Photo illisible : essaie avec une autre.'); }
    input.value = '';
  }
  async function supprimer(p: PhotoPhysique) {
    if (confirm(`Supprimer la photo du ${dateLongue(p.date)} (${nomVue.toLowerCase()}) ?`)) { await supprimerPhoto(p); setChoix({}); }
  }
  const pA = avant && poidsLe(avant.date), pB = apres && poidsLe(apres.date);

  return (
    <>
      <BarreHaut titre="Physique" secours="/bilan" />
      <div class="row" style="gap:6px;flex-wrap:wrap" role="group" aria-label="Vue">
        {VUES.map(([v, n]) => <button key={v} class={`chip${v === vue ? ' actif' : ''}`} aria-pressed={v === vue} onClick={() => changer(v)}>{n}</button>)}
      </div>

      <section class="card col">
        {!liste.length ? <div class="vide">Aucune photo « {nomVue.toLowerCase()} » pour l’instant.</div> : (
          <>
            <div class={deux ? 'grid2' : 'col'}>
              {deux && <Cliche p={avant} titre="Avant" liste={liste} poids={pA} choisir={(id) => setChoix({ ...choix, avant: id })} supprimer={supprimer} />}
              <Cliche p={apres} titre={deux ? 'Après' : 'Point de départ'} liste={liste} poids={pB} choisir={(id) => setChoix({ ...choix, apres: id })} supprimer={supprimer} />
            </div>
            {deux && avant.id !== apres.id && (
              <div class="petit" style="text-align:center">
                {Math.round(Math.abs(Date.parse(apres.date) - Date.parse(avant.date)) / 86400000)} jours d’écart
                {pA && pB ? <> · <b>{pB - pA > 0 ? '+' : ''}{fmt(pB - pA, 1)} kg</b></> : null}
              </div>
            )}
          </>
        )}
      </section>

      <section class="card col">
        <h2>Ajouter une photo · {nomVue}</h2>
        <div class="muted petit">
          {prochaine ? (prochaine > jour() ? `Prochaine série conseillée le ${dateLongue(prochaine)}. ` : 'C’est le moment de refaire une série. ') : ''}
          Même endroit, même lumière, même distance, le matin à jeun : c’est ce qui rend la comparaison fiable.
        </div>
        <label class="etiquette">Date de la photo
          <input class="champ" type="date" max={jour()} value={date} onInput={(e) => setDate(e.currentTarget.value)} />
        </label>
        <label class="btn petit" style="cursor:pointer"><Icone n="photo" t={18} />{etat === 'Ajout…' ? etat : 'Prendre ou choisir une photo'}
          <input type="file" accept="image/*" class="sr" onChange={(e) => ajouter(e.currentTarget)} />
        </label>
        {etat && etat !== 'Ajout…' && <div class="erreur" role="alert">{etat}</div>}
        <div class="muted petit">Tes photos restent sur tes appareils et passent de l’un à l’autre chiffrées, par ton dépôt privé.</div>
      </section>
    </>
  );
}

function Cliche({ p, titre, liste, poids, choisir, supprimer }: { p: PhotoPhysique; titre: string; liste: PhotoPhysique[]; poids: number | null | undefined; choisir: (id: string) => void; supprimer: (p: PhotoPhysique) => void }) {
  const image = useDonnees(async () => (await lireImage(p.id)) ?? null, [p.id]);
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!image) { setUrl(''); return; }
    const u = URL.createObjectURL(image); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [image?.size, p.id]);
  return (
    <figure class="col" style="margin:0;gap:6px;min-width:0">
      <div class="between"><b class="petit">{titre}</b><button class="lien petit" style="min-height:32px" onClick={() => supprimer(p)}>Supprimer</button></div>
      {url ? <img class="photo" style="aspect-ratio:9/16;max-height:70dvh" src={url} alt={`${titre}, ${dateLongue(p.date)}`} />
        : <div class="photo vide" style="aspect-ratio:9/16;display:flex;align-items:center;justify-content:center">Photo en cours de réception…</div>}
      {liste.length > 1
        ? <select class="champ" style="padding:0 8px" aria-label={`Photo ${titre.toLowerCase()}`} value={p.id} onChange={(e) => choisir(e.currentTarget.value)}>{liste.map((x) => <option key={x.id} value={x.id}>{dateCourte(x.date)}</option>)}</select>
        : <span class="petit">{dateLongue(p.date)}</span>}
      <span class="muted petit">{poids ? `${fmt(poids, 1)} kg (tendance)` : 'pas de pesée ce jour-là'}</span>
    </figure>
  );
}
