import { exercice } from '../data/exercices';
import { toutesRoutines, toutesSeances, jour } from '../lib/db';
import { lundi, prochaineRoutine, seriesFaites, volumeSeance } from '../lib/etat';
import { dateCourte, demarrerSeance, duree, supprimerSeance } from '../lib/muscu';
import type { Routine, Seance } from '../lib/types';
import { Icone, aller, fmt, useDonnees } from '../ui/base';
import { toutesCourses } from '../lib/db';
import { VueCourse } from './Course';
import { Regularite } from '../ui/Calendrier';

export async function lancer(r?: Routine) {
  aller(`/seance/${await demarrerSeance(r)}`);
}

function EnteteSport({ vue, droite }: { vue: 'muscu' | 'course'; droite?: string }) {
  return (
    <>
      <div class="titre-page"><h1>Sport</h1>{droite && <span class="muted petit">{droite}</span>}</div>
      <div class="row" style="gap:6px;margin-top:-4px" role="tablist" aria-label="Type de sport">
        <a class={`chip${vue === 'muscu' ? ' actif' : ''}`} role="tab" aria-selected={vue === 'muscu'} href="#/muscu"><Icone n="muscu" t={15} />&nbsp;Muscu</a>
        <a class={`chip${vue === 'course' ? ' actif' : ''}`} role="tab" aria-selected={vue === 'course'} href="#/muscu?vue=course"><Icone n="course" t={15} />&nbsp;Course</a>
      </div>
    </>
  );
}

export function Muscu({ vue }: { vue?: string }) {
  const d = useDonnees(async () => ({ routines: await toutesRoutines(), seances: await toutesSeances(), prochaine: await prochaineRoutine(), courses: await toutesCourses() }));
  if (vue === 'course') return <><EnteteSport vue="course" /><VueCourse /></>;
  if (!d) return null;
  const { routines, seances, prochaine, courses } = d;
  const enCours = seances.find((s) => !s.fin && s.source === 'app');
  const terminees = seances.filter((s) => s.fin);
  const debutSemaine = new Date(`${lundi(jour())}T00:00:00`).getTime();
  const cetteSemaine = terminees.filter((s) => s.debut >= debutSemaine).length;
  const derniereDe = (id: string) => terminees.find((s) => s.routineId === id)?.debut;

  return (
    <>
      <EnteteSport vue="muscu" droite={`${cetteSemaine} séance${cetteSemaine > 1 ? 's' : ''} cette semaine`} />

      <section class="hero">
        {enCours ? (
          <>
            <div><div class="muted petit">Séance en cours · {duree(enCours)} min</div><div class="gros" style="font-size:26px">{enCours.titre}</div></div>
            <div class="grid2">
              <a class="pill" href={`#/seance/${enCours.id}`}>Reprendre</a>
              <button class="pill" onClick={() => confirm('Supprimer la séance en cours ?') && supprimerSeance(enCours)}>Supprimer</button>
            </div>
          </>
        ) : prochaine ? (
          <>
            <div>
              <div class="muted petit">Prochaine séance{prochaine.derniere ? ` · dernière fois ${dateCourte(prochaine.derniere)}` : ''}</div>
              <div class="gros" style="font-size:26px">{prochaine.routine.titre}</div>
              <div class="muted petit" style="margin-top:4px">{prochaine.routine.exercices.map((e) => exercice(e.exerciceId, e.nom).nom).slice(0, 4).join(' · ')}{prochaine.routine.exercices.length > 4 ? '…' : ''}</div>
            </div>
            <div class="grid2">
              <button class="pill" onClick={() => lancer(prochaine.routine)}>Commencer</button>
              <button class="pill" onClick={() => lancer()}>Séance libre</button>
            </div>
          </>
        ) : (
          <>
            <div class="gros" style="font-size:24px">Première séance</div>
            <a class="pill blanche" href="#/programmes">Choisir un programme</a>
            <button class="pill" onClick={() => lancer()}>Commencer une séance libre</button>
          </>
        )}
      </section>

      <Regularite seances={terminees} courses={courses} />

      {routines.length > 0 && (
        <section class="shell" aria-label="Mes routines">
          <div class="entete"><span>Mes routines</span><a class="petit" href="#/programmes" style="color:var(--fg);font-weight:600">Ajouter</a></div>
          <div class="inner">
            {routines.map((r) => {
              const der = derniereDe(r.id);
              return (
                <div class="ligne" key={r.id}>
                  <a href={`#/routine/${encodeURIComponent(r.id)}`} style="min-width:0;flex:1;text-decoration:none">
                    <span style="display:block;font-weight:600">{r.titre}</span>
                    <span class="muted petit">{r.exercices.length} exercice{r.exercices.length > 1 ? 's' : ''} · {der ? `dernière fois ${dateCourte(der)}` : 'jamais faite'} · modifier</span>
                  </a>
                  <button class="chip" onClick={() => lancer(r)} aria-label={`Commencer ${r.titre}`}><Icone n="lecture" t={12} plein />&nbsp;Go</button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section class="shell" aria-label="Historique">
        <div class="entete"><span>Historique</span><span class="petit">{terminees.length} séance{terminees.length > 1 ? 's' : ''}</span></div>
        <div class="inner">
          {terminees.length ? terminees.slice(0, 30).map((s) => <LigneSeance key={s.id} s={s} />) : <div class="vide">Tes séances terminées apparaîtront ici.</div>}
        </div>
      </section>
    </>
  );
}

function LigneSeance({ s }: { s: Seance }) {
  return (
    <a class="ligne" href={`#/recap/${s.id}`}>
      <span style="min-width:0">
        <span style="display:block;font-weight:600">{s.titre}</span>
        <span class="muted petit">{dateCourte(s.debut)} · {duree(s)} min · {seriesFaites(s)} série{seriesFaites(s) > 1 ? 's' : ''}</span>
      </span>
      <span class="row" style="gap:6px;white-space:nowrap"><span style="font-weight:600">{fmt(volumeSeance(s) / 1000, 1)} t</span><Icone n="fleche" t={16} /></span>
    </a>
  );
}

export { Regularite } from '../ui/Calendrier';
