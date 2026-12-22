import { useEffect, useState } from 'preact/hooks';
import { NOM_MUSCLE, exercice, imagesExercice, lienVideo, type Muscle } from '../data/exercices';
import { toutesSeances } from '../lib/db';
import { dateCourte, derniereFois, historique } from '../lib/muscu';
import { ecrireExercicePerso } from '../lib/exercicesPerso';
import { BarreHaut, aller, fmt, useDonnees } from '../ui/base';
import { Corps } from '../ui/Corps';
import { EditeurExercice } from '../ui/EditeurExercice';
import { EditeurSeries, resumeSeries, useSeance } from './Seance';

export function FicheExercice({ id, seance }: { id: string; seance?: string }) {
  const toutes = useDonnees(toutesSeances) ?? [];
  const { s, maj } = useSeance(seance);
  const x = exercice(id, s?.exercices.find((e) => e.exerciceId === id)?.nom ?? 'Exercice');
  const imgs = imagesExercice(x);
  const [frame, setFrame] = useState(0);
  const [edition, setEdition] = useState(false);
  useEffect(() => { if (imgs.length < 2) return; const t = setInterval(() => setFrame((f) => 1 - f), 1100); return () => clearInterval(t); }, [id]);

  const niveaux: Partial<Record<Muscle, number>> = {};
  x.secondaires.forEach((m) => (niveaux[m] = 0.4));
  x.principaux.forEach((m) => (niveaux[m] = 1));
  const histo = historique(toutes, id);
  const idx = s ? s.exercices.findIndex((e) => e.exerciceId === id) : -1;

  return (
    <>
      <BarreHaut titre={x.nom} secours={seance ? `/seance/${seance}` : '/muscu'} droite={x.perso && <button class="lien petit" onClick={() => setEdition(true)}>Modifier</button>} />

      {imgs.length > 0 && (
        <figure style="margin:0;position:relative">
          <img class="photo" src={imgs[frame] ?? imgs[0]} alt={`${x.nom}, position ${frame + 1}`} style="aspect-ratio:4/3;background:#fff" />
          <a class="pill petite" href={lienVideo(x)} target="_blank" rel="noopener" style="position:absolute;right:10px;bottom:10px">Voir une vidéo</a>
        </figure>
      )}

      {s && idx >= 0 && (
        <section class="card col" style="gap:10px">
          <h2>Tes séries</h2>
          <EditeurSeries e={s.exercices[idx]} type={x.type} precedent={derniereFois(toutes, id, s.debut)?.series}
            onChange={(e) => { const ex = [...s.exercices]; ex[idx] = e; maj({ ...s, exercices: ex }); }} />
        </section>
      )}

      {x.conseils.length > 0 && (
        <section class="shell">
          <div class="entete"><span>Bien l’exécuter</span></div>
          <div class="inner">
            {x.conseils.map((c, i) => (
              <div class="ligne" key={i} style="justify-content:flex-start;align-items:flex-start">
                <span class="point fait" style="flex:none;font-size:11px;font-weight:700;width:22px;height:22px">{i + 1}</span>
                <span>{c}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {(x.principaux.length > 0) && (
        <section class="card col">
          <div class="between"><h2>Muscles travaillés</h2></div>
          <Corps niveaux={niveaux} hauteur={170} />
          <div class="row" style="flex-wrap:wrap;gap:6px">
            {x.principaux.map((m) => <span class="tag" key={m}>{NOM_MUSCLE[m]}</span>)}
            {x.secondaires.map((m) => <span class="tag neutre" key={m}>{NOM_MUSCLE[m]}</span>)}
          </div>
        </section>
      )}

      <Progression histo={histo} pdc={x.type === 'pdc'} />

      {x.perso && (
        <button class="lien petit" style="color:var(--bad-fg);align-self:center" onClick={async () => {
          if (!confirm(`Supprimer « ${x.nom} » de tes exercices ? Les séances déjà faites sont gardées.`)) return;
          await ecrireExercicePerso({ ...x, supprime: true });
          aller(seance ? `/seance/${seance}` : '/muscu');
        }}>Supprimer cet exercice</button>
      )}
      {edition && (
        <div class="feuille">
          <div role="dialog" aria-label="Modifier l’exercice"><EditeurExercice x={x} fermer={() => setEdition(false)} fini={() => setEdition(false)} /></div>
        </div>
      )}
    </>
  );
}

function Progression({ histo, pdc }: { histo: ReturnType<typeof historique>; pdc: boolean }) {
  if (!histo.length) return <section class="card"><h2>Progression</h2><div class="vide">Pas encore d’historique pour cet exercice.</div></section>;
  const valeur = (h: (typeof histo)[number]) => (pdc ? Math.max(...h.series.map((y) => y.reps || 0)) : h.meilleure?.rm ?? 0);
  const pts = histo.slice(-12);
  const vals = pts.map(valeur);
  const min = Math.min(...vals), max = Math.max(...vals);
  const W = 300, H = 90;
  const px = (i: number) => (pts.length === 1 ? W / 2 : 8 + (i * (W - 16)) / (pts.length - 1));
  const py = (v: number) => (max === min ? H / 2 : H - 10 - ((v - min) / (max - min)) * (H - 20));
  const record = Math.max(...histo.map(valeur));
  const premier = valeur(histo[0]), dernier = valeur(histo[histo.length - 1]);
  return (
    <section class="card col">
      <div class="between">
        <h2>Progression</h2>
        <span class={`tag ${dernier >= premier ? 'ok' : 'warn'}`}>{dernier >= premier ? '+' : ''}{fmt(dernier - premier, 1)} {pdc ? 'reps' : 'kg'} depuis le début</span>
      </div>
      <div class="muted petit">{pdc ? 'Meilleure série (répétitions)' : '1RM estimé (meilleure série, formule d’Epley)'} · record {fmt(record, 1)}{pdc ? ' reps' : ' kg'}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Courbe de progression">
        <polyline fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linejoin="round" points={pts.map((h, i) => `${px(i)},${py(valeur(h))}`).join(' ')} />
        {pts.map((h, i) => <circle key={i} cx={px(i)} cy={py(valeur(h))} r={valeur(h) === record ? 4.5 : 3} fill={valeur(h) === record ? 'var(--ink)' : 'var(--bg)'} stroke="var(--ink)" stroke-width="2" />)}
      </svg>
      <div class="inner" style="padding:0 12px">
        {[...histo].reverse().slice(0, 8).map((h) => (
          <a class="ligne" key={h.seanceId} href={`#/recap/${h.seanceId}`}>
            <span class="muted petit" style="white-space:nowrap">{dateCourte(h.date)}</span>
            <span class="petit" style="text-align:right">{resumeSeries(h.series)}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
