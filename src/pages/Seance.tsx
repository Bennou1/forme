import { useEffect, useState } from 'preact/hooks';
import { EXERCICES, NOM_MUSCLE, exercice, vignette, type Exercice } from '../data/exercices';
import { ecrireSeance, lireSeance, toutesSeances } from '../lib/db';
import { derniereFois, duree, supprimerSeance } from '../lib/muscu';
import { lireNombre } from '../lib/nombre';
import type { ExerciceSeance, Seance, Serie } from '../lib/types';
import { exercicesPerso } from '../lib/exercicesPerso';
import { BarreHaut, Icone, aller, fmt, useDonnees } from '../ui/base';
import { EditeurExercice } from '../ui/EditeurExercice';

export function useSeance(id: string | undefined) {
  const [s, setS] = useState<Seance | null | undefined>();
  const [toutes, setToutes] = useState<Seance[]>([]);
  useEffect(() => {
    if (!id) { setS(null); return; }
    lireSeance(id).then((x) => setS(x && !x.supprime ? x : null));
    toutesSeances().then(setToutes);
  }, [id]);
  const maj = (n: Seance) => { setS(n); ecrireSeance(n); };
  return { s, toutes, maj };
}

export const resumeSeries = (series: Serie[]) =>
  series.map((y) => (y.duree && !y.reps ? `${Math.round(y.duree / 60)} min` : `${y.kg ? `${fmt(y.kg, 1)}` : 'PDC'}×${y.reps || '–'}`)).join(' · ');

export function SeanceEnCours({ id }: { id: string }) {
  const { s, toutes, maj } = useSeance(id);
  const [ajout, setAjout] = useState(false);
  const [arret, setArret] = useState(false);
  const [, tic] = useState(0);
  useEffect(() => { const t = setInterval(() => tic((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  if (s === undefined) return null;
  if (s === null) return <><BarreHaut titre="Séance" secours="/muscu" /><div class="vide">Séance introuvable.</div></>;

  const majEx = (i: number, e: ExerciceSeance | null) => {
    const ex = [...s.exercices];
    if (e) ex[i] = e; else ex.splice(i, 1);
    maj({ ...s, exercices: ex });
  };
  const faites = s.exercices.reduce((a, e) => a + e.series.filter((y) => y.faite).length, 0);

  async function terminer() {
    if (!faites) { if (confirm('Aucune série cochée. Supprimer cette séance ?')) { await supprimerSeance(s!); aller('/muscu'); } return; }
    const ex = s!.exercices.map((e) => ({ ...e, series: e.series.filter((y) => y.faite) })).filter((e) => e.series.length);
    await ecrireSeance({ ...s!, exercices: ex, fin: s!.fin ?? Date.now() });
    aller(`/recap/${s!.id}`);
  }

  return (
    <>
      <BarreHaut titre={s.titre} secours="/muscu" droite={s.fin ? 'Terminée' : (
        <button class="chip" style="height:30px;padding:0 10px;color:var(--bad-fg);border-color:var(--bad-fg)" onClick={() => setArret(true)} aria-label="Arrêter la séance">
          <span style="width:9px;height:9px;border-radius:2px;background:currentColor;display:inline-block;margin-right:6px" />{duree(s)} min
        </button>
      )} />
      <div class="between" style="padding:0 4px">
        <span class="muted petit">{faites} série{faites > 1 ? 's' : ''} faite{faites > 1 ? 's' : ''}</span>
        <span class="muted petit">Touche un exercice pour la technique</span>
      </div>

      {s.exercices.map((e, i) => (
        <CarteExercice key={`${e.exerciceId}-${i}`} e={e} seanceId={s.id} precedent={derniereFois(toutes, e.exerciceId, s.debut)?.series}
          onChange={(n) => majEx(i, n)} />
      ))}

      <button class="btn contour" onClick={() => setAjout(true)}><Icone n="plus" t={18} e={2.2} />Ajouter un exercice</button>
      <button class="btn" onClick={terminer}>{s.fin ? 'Enregistrer' : 'Terminer la séance'}</button>

      {!s.fin && <button class="lien petit" style="color:var(--bad-fg);align-self:center" onClick={() => setArret(true)}>Arrêter et supprimer la séance</button>}

      {arret && (
        <div class="feuille" onClick={(ev) => ev.target === ev.currentTarget && setArret(false)}>
          <div role="dialog" aria-label="Arrêter la séance">
            <h2 style="font-size:18px">Arrêter la séance ?</h2>
            <div class="muted petit">{faites ? `${faites} série${faites > 1 ? 's' : ''} cochée${faites > 1 ? 's' : ''} depuis ${duree(s)} min.` : 'Aucune série cochée pour l’instant.'}</div>
            {faites > 0 && <button class="btn" onClick={() => { setArret(false); terminer(); }}>Terminer et enregistrer</button>}
            <button class="btn contour" style="color:var(--bad-fg);border-color:var(--bad-fg)" onClick={async () => { await supprimerSeance(s); aller('/muscu'); }}>Supprimer la séance</button>
            <button class="btn contour" onClick={() => setArret(false)}>Continuer la séance</button>
          </div>
        </div>
      )}

      {ajout && <ChoixExercice fermer={() => setAjout(false)} choisir={(x) => {
        const avant = derniereFois(toutes, x.id, s.debut)?.series;
        const series: Serie[] = avant?.length ? avant.map((y) => ({ ...y, faite: false })) : [1, 2, 3].map(() => ({ kg: null, reps: null, duree: x.type === 'duree' ? (x.principaux[0] === 'cardio' ? 300 : 60) : null, faite: false }));
        maj({ ...s, exercices: [...s.exercices, { exerciceId: x.id, nom: x.nom, series }] });
        setAjout(false);
      }} />}
    </>
  );
}

function CarteExercice({ e, seanceId, precedent, onChange }: { e: ExerciceSeance; seanceId: string; precedent?: Serie[]; onChange: (e: ExerciceSeance | null) => void }) {
  const x = exercice(e.exerciceId, e.nom);
  const img = vignette(x);
  return (
    <section class="card col" style="gap:12px">
      <div class="between">
        <a href={`#/exercice/${encodeURIComponent(e.exerciceId)}?seance=${seanceId}`} class="row" style="text-decoration:none;min-width:0">
          {img ? <img src={img} alt="" width={48} height={48} style="border-radius:12px;object-fit:cover;flex:none;background:var(--line)" loading="lazy" />
            : <span class="rond clair" style="width:48px;height:48px;border-radius:12px"><Icone n="muscu" /></span>}
          <span style="min-width:0">
            <span style="display:block;font-weight:600">{x.nom}</span>
            <span class="muted petit">{x.principaux.map((m) => NOM_MUSCLE[m]).join(', ') || 'Exercice perso'}</span>
          </span>
        </a>
        <button class="retour" aria-label={`Retirer ${x.nom}`} onClick={() => confirm(`Retirer ${x.nom} de la séance ?`) && onChange(null)}><Icone n="poubelle" t={18} /></button>
      </div>
      <EditeurSeries e={e} type={x.type} precedent={precedent} onChange={onChange} />
    </section>
  );
}

export function EditeurSeries({ e, type, precedent, onChange }: { e: ExerciceSeance; type: Exercice['type']; precedent?: Serie[]; onChange: (e: ExerciceSeance) => void }) {
  const majSerie = (i: number, p: Partial<Serie>) => onChange({ ...e, series: e.series.map((y, k) => (k === i ? { ...y, ...p } : y)) });
  /** Enregistre la valeur lue et réécrit le champ avec elle (une faute de frappe est corrigée sous les yeux). */
  const num = (c: HTMLInputElement) => { const n = lireNombre(c.value); c.value = n === null ? '' : String(n); return n; };
  const duree = type === 'duree';
  return (
    <div class="col" style="gap:8px">
      <div class="series muted petit" style="font-weight:600">
        <span>Série</span><span>Précédent</span><span style="text-align:center">{duree ? '' : type === 'leste' ? '+kg' : 'kg'}</span><span style="text-align:center">{duree ? 'min' : 'reps'}</span><span />
      </div>
      {e.series.map((y, i) => {
        const p = precedent?.[i];
        return (
          <div class="series" key={i}>
            <span style="font-weight:600;text-align:center">{i + 1}</span>
            <span class="muted petit" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{p ? resumeSeries([p]) : '–'}</span>
            {duree ? <span /> : (
              <input class="champ" inputMode="decimal" aria-label={`Charge série ${i + 1}`} placeholder={type === 'pdc' ? 'PDC' : '0'}
                value={y.kg || y.kg === 0 ? y.kg : ''} onChange={(ev) => majSerie(i, { kg: num(ev.currentTarget) })} onFocus={(ev) => ev.currentTarget.select()} />
            )}
            {duree ? (
              <input class="champ" inputMode="decimal" aria-label={`Minutes série ${i + 1}`} value={y.duree ? Math.round(y.duree / 60) : ''}
                onChange={(ev) => majSerie(i, { duree: (num(ev.currentTarget) ?? 0) * 60 })} onFocus={(ev) => ev.currentTarget.select()} />
            ) : (
              <input class="champ" inputMode="numeric" aria-label={`Répétitions série ${i + 1}`} value={y.reps || y.reps === 0 ? y.reps : ''}
                onChange={(ev) => majSerie(i, { reps: num(ev.currentTarget) })} onFocus={(ev) => ev.currentTarget.select()} />
            )}
            <button class={`coche${y.faite ? ' faite' : ''}`} aria-label={`Série ${i + 1} ${y.faite ? 'faite' : 'à faire'}`} aria-pressed={y.faite}
              onClick={() => { navigator.vibrate?.(15); majSerie(i, { faite: !y.faite }); }}><Icone n="coche" t={18} e={2.6} /></button>
          </div>
        );
      })}
      <div class="row" style="gap:8px">
        <button class="chip" onClick={() => { const der = e.series[e.series.length - 1]; onChange({ ...e, series: [...e.series, { kg: der?.kg ?? null, reps: der?.reps ?? null, duree: der?.duree ?? null, faite: false }] }); }}>
          <Icone n="plus" t={14} e={2.2} />&nbsp;Série
        </button>
        {e.series.length > 1 && <button class="chip" onClick={() => onChange({ ...e, series: e.series.slice(0, -1) })}>Retirer la dernière</button>}
      </div>
    </div>
  );
}

const simplifier = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function ChoixExercice({ fermer, choisir }: { fermer: () => void; choisir: (x: Exercice) => void }) {
  const [q, setQ] = useState('');
  const [creation, setCreation] = useState(false);
  const perso = useDonnees(exercicesPerso) ?? [];
  const mots = simplifier(q).split(/\s+/).filter(Boolean);
  const liste = [...perso, ...EXERCICES].filter((x) => { const t = simplifier(`${x.nom} ${x.principaux.map((m) => NOM_MUSCLE[m]).join(' ')}`); return mots.every((m) => t.includes(m)); });
  return (
    <div class="feuille" onClick={(ev) => ev.target === ev.currentTarget && !creation && fermer()}>
      <div role="dialog" aria-label={creation ? 'Créer un exercice' : 'Ajouter un exercice'}>
        {creation ? <EditeurExercice nom={q.trim()} fermer={() => setCreation(false)} fini={choisir} /> : (
          <>
            <div class="between"><h2 style="font-size:18px">Ajouter un exercice</h2><button class="lien" onClick={fermer}>Fermer</button></div>
            <label class="recherche"><Icone n="loupe" t={18} /><span class="sr">Chercher</span>
              <input type="search" placeholder="Nom ou muscle" value={q} onInput={(ev) => setQ(ev.currentTarget.value)} /></label>
            <button class="btn contour petit" onClick={() => setCreation(true)}><Icone n="plus" t={16} e={2.2} />{q.trim() ? `Créer « ${q.trim()} »` : 'Créer un exercice'}</button>
            <div class="inner" style="background:transparent;box-shadow:none;padding:0">
              {liste.map((x) => (
                <button key={x.id} class="ligne" style="width:100%;background:none;border-left:0;border-right:0;border-top:0;text-align:left" onClick={() => choisir(x)}>
                  <span class="row" style="min-width:0">
                    {vignette(x) ? <img src={vignette(x)} alt="" width={40} height={40} style="border-radius:10px;object-fit:cover;flex:none" loading="lazy" />
                      : <span class="rond clair" style="width:40px;height:40px;border-radius:10px;flex:none"><Icone n="muscu" t={18} /></span>}
                    <span><span style="display:block;font-weight:500">{x.nom}</span><span class="muted petit">{x.principaux.map((m) => NOM_MUSCLE[m]).join(', ')}{x.perso ? ' · créé par toi' : ''}</span></span>
                  </span>
                  <Icone n="plus" t={18} />
                </button>
              ))}
              {!liste.length && <div class="vide">Aucun exercice trouvé : crée le tien avec le bouton ci-dessus.</div>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
