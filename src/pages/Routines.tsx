// Programmes prêts à l'emploi et création ou modification d'une routine.
import { useEffect, useState } from 'preact/hooks';
import { NOM_MUSCLE, exercice, vignette } from '../data/exercices';
import { PROGRAMMES, ajouterProgramme } from '../data/programmes';
import { ecrireRoutine, toutesRoutines, uid } from '../lib/db';
import { lireNombre } from '../lib/nombre';
import type { Routine } from '../lib/types';
import { BarreHaut, Icone, aller, useDonnees } from '../ui/base';
import { ChoixExercice } from './Seance';

export function Programmes() {
  const routines = useDonnees(toutesRoutines);
  if (!routines) return null;
  const pris = (id: string) => routines.some((r) => r.id.startsWith(`prog-${id}-`));
  return (
    <>
      <BarreHaut titre="Programmes" secours="/muscu" />
      <a class="btn" href="#/routine/nouvelle"><Icone n="plus" t={18} e={2.2} />Créer ma routine</a>
      <div class="muted petit" style="padding:0 4px">Ou pars d’un programme prêt : ses séances s’ajoutent à tes routines, tu peux tout changer ensuite.</div>
      {PROGRAMMES.map((p) => (
        <section class="card col" key={p.id}>
          <div><h2 style="font-size:17px">{p.nom}</h2><div class="muted petit" style="margin-top:3px">{p.rythme}. {p.pour}</div></div>
          <div class="liste-mini">
            {p.seances.map((s) => <div key={s.titre} style="flex-direction:column;gap:2px"><b>{s.titre}</b><span class="muted petit">{s.exos.map(([id]) => exercice(id).nom).join(' · ')}</span></div>)}
          </div>
          {pris(p.id) ? <span class="tag ok" style="align-self:flex-start">Dans tes routines</span>
            : <button class="btn contour petit" onClick={async () => { await ajouterProgramme(p); aller('/muscu'); }}>Ajouter ce programme</button>}
        </section>
      ))}
    </>
  );
}

export function EditeurRoutine({ id }: { id: string }) {
  const nouvelle = id === 'nouvelle';
  const [r, setR] = useState<Routine | null | undefined>();
  const [ajout, setAjout] = useState(false);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    if (nouvelle) setR({ id: uid(), titre: '', exercices: [], maj: 0 });
    else toutesRoutines().then((l) => setR(l.find((x) => x.id === id) ?? null));
  }, [id]);
  if (r === undefined) return null;
  if (r === null) return <><BarreHaut titre="Routine" secours="/muscu" /><div class="vide">Routine introuvable.</div></>;

  type Exo = Routine['exercices'][number];
  const majExos = (exercices: Exo[]) => { setR({ ...r, exercices }); setErreur(''); };
  const majExo = (i: number, e: Exo) => majExos(r.exercices.map((x, k) => (k === i ? e : x)));
  const deplacer = (i: number, vers: number) => { const l = [...r.exercices]; [l[i], l[vers]] = [l[vers], l[i]]; majExos(l); };
  const regler = (e: Exo, n: number, valeur: number | null): Exo => {
    const duree = exercice(e.exerciceId, e.nom).type === 'duree';
    return { ...e, series: Array.from({ length: n }, (_, k) => ({ ...(e.series[k] ?? e.series[e.series.length - 1]), ...(valeur === null ? {} : duree ? { duree: valeur * 60 } : { reps: valeur }) })) };
  };

  async function enregistrer() {
    if (!r!.titre.trim()) return setErreur('Donne un nom à ta routine.');
    if (!r!.exercices.length) return setErreur('Ajoute au moins un exercice.');
    await ecrireRoutine({ ...r!, titre: r!.titre.trim(), creee: Date.now() });
    aller('/muscu');
  }
  async function supprimer() {
    if (!confirm(`Supprimer la routine « ${r!.titre} » ? Tes séances passées restent dans l’historique.`)) return;
    await ecrireRoutine({ ...r!, supprime: true });
    aller('/muscu');
  }

  return (
    <>
      <BarreHaut titre={nouvelle ? 'Nouvelle routine' : 'Modifier la routine'} secours="/muscu" />
      <section class="card col">
        <label class="etiquette">Nom<input class="champ" style="text-align:left" placeholder="Ex. Haut du corps" value={r.titre} onInput={(e) => { setR({ ...r, titre: e.currentTarget.value }); setErreur(''); }} /></label>
      </section>
      {r.exercices.map((e, i) => {
        const x = exercice(e.exerciceId, e.nom), img = vignette(x), duree = x.type === 'duree', s = e.series[0];
        return (
          <section class="card col" key={`${e.exerciceId}-${i}`} style="gap:12px">
            <div class="between">
              <span class="row" style="min-width:0">
                {img ? <img src={img} alt="" width={44} height={44} style="border-radius:12px;object-fit:cover;flex:none;background:var(--line)" loading="lazy" />
                  : <span class="rond clair" style="width:44px;height:44px;border-radius:12px"><Icone n="muscu" /></span>}
                <span style="min-width:0"><span style="display:block;font-weight:600">{x.nom}</span><span class="muted petit">{x.principaux.map((m) => NOM_MUSCLE[m]).join(', ')}</span></span>
              </span>
              <button class="retour" aria-label={`Retirer ${x.nom}`} onClick={() => majExos(r.exercices.filter((_, k) => k !== i))}><Icone n="poubelle" t={18} /></button>
            </div>
            <div class="row" style="align-items:flex-end">
              <label class="etiquette" style="flex:1">Séries<input class="champ" inputMode="numeric" value={e.series.length} onChange={(ev) => { const n = Math.min(12, Math.max(1, Math.round(lireNombre(ev.currentTarget.value) ?? 0) || e.series.length)); ev.currentTarget.value = String(n); majExo(i, regler(e, n, null)); }} /></label>
              <label class="etiquette" style="flex:1">{duree ? 'Minutes' : 'Répétitions'}<input class="champ" inputMode="numeric" value={(duree ? Math.round((s?.duree ?? 0) / 60) : s?.reps) || ''} onChange={(ev) => { const n = Math.min(duree ? 180 : 100, Math.round(lireNombre(ev.currentTarget.value) ?? 0)); if (n) majExo(i, regler(e, e.series.length, n)); ev.currentTarget.value = n ? String(n) : ''; }} /></label>
              <button class="retour" disabled={i === 0} style={{ opacity: i === 0 ? 0.3 : 1 }} aria-label={`Monter ${x.nom}`} onClick={() => deplacer(i, i - 1)}><Icone n="M6 15l6-6 6 6" /></button>
              <button class="retour" disabled={i === r.exercices.length - 1} style={{ opacity: i === r.exercices.length - 1 ? 0.3 : 1 }} aria-label={`Descendre ${x.nom}`} onClick={() => deplacer(i, i + 1)}><Icone n="M6 9l6 6 6-6" /></button>
            </div>
          </section>
        );
      })}
      <button class="btn contour" onClick={() => setAjout(true)}><Icone n="plus" t={18} e={2.2} />Ajouter un exercice</button>
      {erreur && <div class="erreur" role="alert" style="text-align:center">{erreur}</div>}
      <button class="btn" onClick={enregistrer}>Enregistrer la routine</button>
      {!nouvelle && <button class="lien petit" style="color:var(--bad-fg);align-self:center" onClick={supprimer}>Supprimer la routine</button>}
      {ajout && <ChoixExercice fermer={() => setAjout(false)} choisir={(x) => {
        const duree = x.type === 'duree', cardio = duree && x.principaux[0] === 'cardio';
        majExos([...r.exercices, { exerciceId: x.id, nom: x.nom, series: Array.from({ length: cardio ? 1 : 3 }, () => ({ kg: null, reps: duree ? null : 10, duree: cardio ? 300 : duree ? 60 : null })) }]);
        setAjout(false);
      }} />}
    </>
  );
}
