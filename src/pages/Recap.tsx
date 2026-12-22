import { NOM_MUSCLE, exercice, type Muscle } from '../data/exercices';
import { toutesPesees, toutesSeances } from '../lib/db';
import { kcalMuscu } from '../lib/objectifs';
import { poidsActuel } from '../lib/etat';
import { seriesFaites, volumeSeance } from '../lib/etat';
import { derniereFois, duree, normaliser, records, seriesParMuscle, supprimerSeance } from '../lib/muscu';
import { BarreHaut, Icone, aller, fmt, useDonnees } from '../ui/base';
import { Corps } from '../ui/Corps';
import { resumeSeries } from './Seance';

export function Recap({ id }: { id: string }) {
  const toutes = useDonnees(toutesSeances);
  const poids = useDonnees(async () => poidsActuel(await toutesPesees())?.tendance ?? 75);
  if (!toutes) return null;
  const s = toutes.find((x) => x.id === id);
  if (!s) return <><BarreHaut titre="Récap" secours="/muscu" /><div class="vide">Séance introuvable.</div></>;

  const recs = records(toutes, s);
  const parMuscle = seriesParMuscle([s]);
  const precedente = toutes.find((x) => x.fin && x.id !== s.id && x.debut < s.debut && (s.routineId ? x.routineId === s.routineId : x.titre === s.titre));
  const volAvant = precedente ? volumeSeance(precedente) : null;
  const vol = volumeSeance(s);
  const date = new Date(s.debut).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  async function supprimer() {
    if (!confirm('Supprimer cette séance de l’historique ?')) return;
    await supprimerSeance(s!);
    aller('/muscu');
  }

  return (
    <>
      <BarreHaut titre="Récap" secours="/muscu" droite={<a href={`#/seance/${s.id}`} style="text-decoration:underline">Modifier</a>} />
      <section class="hero">
        <div>
          <div class="muted petit"><span style="display:inline-block;text-transform:capitalize">{date}</span>{s.source === 'hevy' ? ' · importée de Hevy' : ''}</div>
          <div class="gros" style="font-size:28px">{s.titre}</div>
        </div>
        <div class="grid3">
          <div class="pill-macro"><b>{duree(s)} min</b><span>Durée</span></div>
          <div class="pill-macro"><b>{fmt(vol / 1000, 2)} t</b><span>Volume</span></div>
          <div class="pill-macro"><b>{seriesFaites(s)}</b><span>Séries</span></div>
        </div>
        {poids && s.fin && <div class="muted petit">≈ {fmt(kcalMuscu(s, poids))} kcal dépensées d’après ce que tu as soulevé (charges × répétitions, poids du corps compris), ajoutées à ton objectif de calories {new Date(s.debut).toDateString() === new Date().toDateString() ? 'du jour' : 'de ce jour-là'}.</div>}
        {volAvant !== null && volAvant > 0 && (
          <div class="petit muted">{vol >= volAvant ? '+' : ''}{fmt(((vol - volAvant) / volAvant) * 100)} % de volume par rapport à la dernière « {precedente!.titre} »</div>
        )}
      </section>

      {recs.length > 0 && (
        <section class="shell">
          <div class="entete"><span>Records battus</span><span class="tag ok">{recs.length}</span></div>
          <div class="inner">
            {recs.map((r) => (
              <a class="ligne" key={r.exerciceId + r.type} href={`#/exercice/${encodeURIComponent(r.exerciceId)}`}>
                <span><span style="display:block;font-weight:600">{r.nom}</span><span class="muted petit">{r.valeur}</span></span>
                <span class="tag ok">{r.type}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      <section class="card col">
        <h2>Muscles travaillés</h2>
        <Corps niveaux={normaliser(parMuscle)} />
        <div class="row" style="flex-wrap:wrap;gap:6px">
          {(Object.entries(parMuscle) as [Muscle, number][]).sort((a, b) => b[1] - a[1]).map(([m, n]) => (
            <span key={m} class={`tag${n >= 6 ? '' : ' neutre'}`}>{NOM_MUSCLE[m]} · {fmt(n, 1)} série{n >= 2 ? 's' : ''}</span>
          ))}
        </div>
      </section>

      <section class="shell">
        <div class="entete"><span>Exercices</span></div>
        <div class="inner">
          {s.exercices.map((e, i) => {
            const avant = derniereFois(toutes, e.exerciceId, s.debut);
            const reps = e.series.reduce((a, y) => a + (y.reps || 0), 0);
            const repsAvant = avant?.series.reduce((a, y) => a + (y.reps || 0), 0);
            const diff = repsAvant !== undefined ? reps - repsAvant : null;
            return (
              <a class="ligne" key={i} href={`#/exercice/${encodeURIComponent(e.exerciceId)}`} style="align-items:flex-start">
                <span style="min-width:0">
                  <span style="display:block;font-weight:600">{exercice(e.exerciceId, e.nom).nom}</span>
                  <span class="muted petit">{resumeSeries(e.series)}</span>
                </span>
                {diff !== null && diff !== 0 && <span class={`tag ${diff > 0 ? 'ok' : 'warn'}`}>{diff > 0 ? '+' : ''}{diff} reps</span>}
              </a>
            );
          })}
        </div>
      </section>

      <button class="btn contour petit" onClick={supprimer}><Icone n="poubelle" t={16} />Supprimer la séance</button>
    </>
  );
}
