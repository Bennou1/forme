import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { RECETTES, macrosRecette } from '../data/recettes';
import { urlImage } from '../lib/recettes';
import { exercice } from '../data/exercices';
import { entreesDuJour, jour, toutesCourses, toutesPesees, toutesSeances } from '../lib/db';
import { debrief, decaler, lundi, objectifsCourants, poidsActuel, prochaineRoutine, serieJours, volumeSeance } from '../lib/etat';
import { tendancePoids, totaux } from '../lib/objectifs';
import { REPAS } from '../lib/types';
import { Icone, JaugeMacro, MACROS, fmt, pct, useDonnees } from '../ui/base';
import { causePas, kmPas, lirePasMontre, pasParDate } from '../lib/pas';
import { Regularite, lancer } from './Muscu';
import { heure } from './Pas';
import { synchroPossible } from '../lib/synchro';

const NOM_COURT: Record<string, string> = { petitdej: 'Petit-déj', dejeuner: 'Déjeuner', gouter: 'Goûter', diner: 'Dîner' };

export function Accueil() {
  const d = useDonnees(async () => {
    const auj = jour();
    const [entrees, obj, pesees, prochaine, serie, seances, semaine, courses, pas, pasMontre] = await Promise.all([
      entreesDuJour(auj), objectifsCourants(), toutesPesees(), prochaineRoutine(), serieJours(), toutesSeances(), debrief(lundi(auj)), toutesCourses(), pasParDate(), lirePasMontre(),
    ]);
    return { entrees, obj, pesees, prochaine, serie, seances, semaine, courses, pasJour: pas[auj], pasMontre };
  });
  if (!d) return null;
  const { entrees, obj, pesees, prochaine, serie, seances, semaine, courses, pasJour, pasMontre } = d;
  const auj = jour();
  const t = totaux(entrees);
  const c = obj.objectifs;
  const reste = c.kcal - t.kcal;
  const poids = poidsActuel(pesees);
  const tend = tendancePoids(pesees);
  const ilYa7 = [...tend].reverse().find((p) => p.date <= decaler(auj, -7));
  const var7 = poids && ilYa7 ? poids.tendance - ilYa7.tendance : null;
  const prochainRepas = REPAS.find((r) => !entrees.some((e) => e.repas === r.id));
  const terminees = seances.filter((s) => s.fin);
  const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  // Grande phrase de statut, façon « Recovery is on track. Readiness is 57. »
  const [phrase1, phrase2] = !entrees.length
    ? [obj.profil.objectif === 'seche' ? 'Nouvelle journée de sèche.' : 'Nouvelle journée.', `Objectif ${fmt(c.kcal)} kcal.`]
    : reste > 250 ? [obj.profil.objectif === 'seche' ? 'Sèche en bonne voie.' : 'Journée en cours.', `Il reste ${fmt(reste)} kcal.`]
      : reste >= -100 ? ['Objectif atteint.', reste >= 0 ? `Encore ${fmt(reste)} kcal.` : `${fmt(-reste)} kcal au-dessus.`]
        : ['Au-dessus de l’objectif.', `+${fmt(-reste)} kcal aujourd’hui.`];

  // Volume des 8 dernières semaines
  const semaines = Array.from({ length: 8 }, (_, i) => lundi(decaler(auj, -7 * (7 - i))));
  const volumes = semaines.map((l) => {
    const debut = new Date(`${l}T00:00:00`).getTime(), fin = debut + 7 * 86400000;
    return terminees.filter((s) => s.debut >= debut && s.debut < fin).reduce((a, s) => a + volumeSeance(s), 0);
  });
  const volMax = Math.max(1, ...volumes);

  // Recette suggérée pour le prochain repas, qui rentre dans les calories restantes
  const suggestion = prochainRepas && RECETTES.filter((r) => r.repas === prochainRepas.id)
    .map((r) => ({ r, m: macrosRecette(r) }))
    .sort((a, b) => (a.m.kcal <= Math.max(reste, 300) ? 0 : 1) - (b.m.kcal <= Math.max(reste, 300) ? 0 : 1) || b.m.proteines - a.m.proteines)[0];

  const derniereSeance = prochaine?.derniere ? Math.round((Date.now() - prochaine.derniere) / 86400000) : null;

  return (
    <>
      <div class="between" style="align-items:flex-start;padding:0 2px">
        <div class="muted petit"><span style="display:inline-block;text-transform:capitalize">{date}</span> · {semaine.joursNotes ? `${semaine.joursNotes}/7 jours notés cette semaine` : 'nouvelle semaine'}</div>
        <a class="rond clair" href="#/profil" aria-label="Profil et objectifs" style="background:var(--pill);color:var(--pill-fg)"><Icone n="reglages" t={19} /></a>
      </div>

      <div class="col" style="gap:10px;padding:0 2px">
        <h1 class="titre-statut">{phrase1}<br /><span>{phrase2}</span></h1>
        <div class="muted petit">
          Protéines {fmt(t.proteines)} / {c.proteines} g · {poids ? `${fmt(poids.kg, 1)} kg` : 'pas encore de pesée'}{var7 !== null ? ` (tendance ${var7 > 0 ? '+' : ''}${fmt(var7, 1)} kg en 7 j)` : ''} · {prochaine ? `${prochaine.routine.titre} à faire` : 'aucune routine'}
        </div>
        <div class="actions-haut">
          <a class="pill blanche" href={`#/ajout?repas=${prochainRepas?.id ?? 'diner'}`}><Icone n="plus" t={16} e={2.2} />{prochainRepas ? `Ajouter au ${prochainRepas.nom.toLowerCase()}` : 'Ajouter un aliment'}</a>
          <button class="pill" onClick={() => lancer(prochaine?.routine)}><Icone n="lecture" t={12} plein />Commencer la séance</button>
        </div>
      </div>

      {!obj.complet && (
        <a class="card between" href="#/profil" style="text-decoration:none">
          <span><b>Complète ton profil</b><br /><span class="muted petit">Pour calculer tes objectifs de calories et de protéines.</span></span>
          <Icone n="fleche" />
        </a>
      )}

      <RappelSauvegarde pesees={pesees.length} seances={terminees.length} />

      <div class="tableau">
        {/* Calories : l'anneau principal */}
        <a class="card m-large haut" href="#/nutrition" style="text-decoration:none">
          <div class="carte-titre">Calories<span class={`tag${!entrees.length ? ' neutre' : reste >= 0 ? '' : ' warn'}`}>{!entrees.length ? 'Rien de noté' : reste >= 0 ? 'Dans la cible' : 'Dépassé'}</span></div>
          <div style="display:flex;justify-content:center;padding:6px 0">
            <Anneau valeur={t.kcal} max={c.kcal}>
              <div class="chiffre" style="font-size:34px">{fmt(Math.abs(reste))}</div>
              <div class="muted petit">{reste >= 0 ? 'kcal restantes' : 'kcal en trop'}</div>
            </Anneau>
          </div>
          <div class="muted petit" style="text-align:center">{fmt(t.kcal)} mangées sur {fmt(c.kcal)}{c.sport.kcal > 0 && <> · <span style="color:var(--fg);font-weight:600">dont +{fmt(c.kcal - c.base)} sport</span></>}</div>
          <div class="col" style="gap:12px">
            {MACROS.map((m) => <JaugeMacro key={m.cle} nom={m.nom} valeur={t[m.cle]} cible={c[m.cle]} couleur={m.couleur} />)}
          </div>
        </a>

        {/* Volume muscu */}
        <a class="card" href="#/muscu" style="text-decoration:none">
          <div class="carte-titre">Volume<span class="tag neutre">8 sem.</span></div>
          <div class="chiffre">{fmt(volumes[7] / 1000, 1)}<small> t cette sem.</small></div>
          <div style="display:flex;align-items:flex-end;gap:5px;height:56px" aria-hidden="true">
            {volumes.map((v, i) => <div key={i} style={{ flex: 1, height: `${Math.max(6, (v / volMax) * 100)}%`, borderRadius: '6px', background: i === 7 ? 'var(--ink)' : 'var(--line)' }} />)}
          </div>
          <div class="muted petit">{semaine.seances} séance{semaine.seances > 1 ? 's' : ''} sur {obj.profil.seancesMuscuParSemaine} cette semaine</div>
        </a>

        {/* Poids */}
        <a class="card" href="#/bilan" style="text-decoration:none">
          <div class="carte-titre">Poids{var7 !== null && <span class={`tag ${var7 <= 0 ? 'ok' : 'warn'}`}>{var7 > 0 ? '+' : ''}{fmt(var7, 2)} kg</span>}</div>
          <div class="chiffre">{poids ? fmt(poids.kg, 1) : '–'}<small> kg</small></div>
          <Sparkline points={tend.filter((p) => p.date >= decaler(auj, -30)).map((p) => p.kg)} />
          <div class="muted petit">{poids ? `Dernière pesée : ${new Date(`${poids.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : 'Pèse-toi le matin à jeun'}</div>
        </a>

        {/* Pas */}
        <a class="card m-large" href="#/pas" style="text-decoration:none">
          <div class="carte-titre">Pas{pasMontre?.verifieLe ? <span class="tag neutre">vérifié à {heure(pasMontre.verifieLe)}</span> : null}</div>
          <div class="chiffre">{pasJour !== undefined ? fmt(pasJour) : '–'}<small> pas</small></div>
          <div class="jauge kcal"><div style={{ width: pct(pasJour ?? 0, obj.profil.pasParJour) }} /></div>
          <div class="muted petit">{pasJour !== undefined ? `≈ ${fmt(kmPas(pasJour), 1)} km · d’habitude ${fmt(obj.profil.pasParJour)} par jour` : !pasMontre ? 'Connecte ta montre ou saisis tes pas' : pasMontre.erreur ? 'Souci avec la montre : touche pour voir' : ['retard', 'jamais-lu'].includes(causePas(pasMontre, jour()).cause) ? 'Garmin n’a pas encore envoyé ceux d’aujourd’hui' : 'Un réglage bloque tes pas : touche pour voir lequel'}</div>
        </a>

        {/* Prochaine séance */}
        <div class="card m-large">
          <div class="carte-titre">Prochaine séance{derniereSeance !== null && <span class="tag neutre">il y a {derniereSeance} j</span>}</div>
          <div class="chiffre" style="font-size:24px">{prochaine?.routine.titre ?? 'Séance libre'}</div>
          <div class="liste-mini">
            {(prochaine?.routine.exercices ?? []).slice(0, 3).map((e) => (
              <div key={e.exerciceId}><span>{exercice(e.exerciceId, e.nom).nom}</span><span class="muted">{e.series.length} séries</span></div>
            ))}
          </div>
          <button class="pill" style="height:40px;font-size:13px;margin-top:auto" onClick={() => lancer(prochaine?.routine)}>Commencer</button>
        </div>

        {/* Ta journée */}
        <a class="card m-large double" href="#/nutrition" style="text-decoration:none">
          <div class="carte-titre">Ta journée<span class="tag neutre">{entrees.length} aliment{entrees.length > 1 ? 's' : ''}</span></div>
          <div class="liste-mini">
            {REPAS.map((r) => {
              const l = entrees.filter((e) => e.repas === r.id);
              const tr = totaux(l);
              return (
                <div key={r.id} style="align-items:center">
                  <span class="row" style="gap:10px">
                    <span class={`point${l.length ? ' fait' : r.id === prochainRepas?.id ? ' prochain' : ''}`} style="width:20px;height:20px">{l.length > 0 && <Icone n="coche" t={11} e={3} />}</span>
                    <span>{NOM_COURT[r.id]}</span>
                  </span>
                  <span class="muted">{l.length ? `${fmt(tr.kcal)} kcal · ${fmt(tr.proteines)} g prot.` : r.id === prochainRepas?.id ? 'à suivre' : '–'}</span>
                </div>
              );
            })}
          </div>
        </a>

        {/* Série de suivi */}
        <a class="card" href="#/bilan" style="text-decoration:none">
          <div class="carte-titre">Suivi</div>
          <div class="chiffre">{serie}<small> jour{serie > 1 ? 's' : ''} d’affilée</small></div>
          <span class={`tag ${serie >= 7 ? 'ok' : 'neutre'}`} style="align-self:flex-start">{serie >= 7 ? 'Régulier' : 'Note chaque jour'}</span>
        </a>

        {/* Cette semaine */}
        <a class="card" href="#/bilan" style="text-decoration:none">
          <div class="carte-titre">Cette semaine</div>
          <div class="liste-mini">
            <div><span class="muted">Moyenne</span><b>{semaine.joursNotes ? `${fmt(semaine.kcal)} kcal` : '–'}</b></div>
            <div><span class="muted">Protéines</span><b>{semaine.joursNotes ? `${semaine.proteines} g` : '–'}</b></div>
            <div><span class="muted">Muscu</span><b>{semaine.seances} / {obj.profil.seancesMuscuParSemaine}</b></div>
            <div><span class="muted">Course</span><b>{semaine.courses ? `${fmt(semaine.km, 1)} km` : '–'}</b></div>
          </div>
        </a>

        <Regularite seances={terminees} courses={courses} classe="card m-large double" />

        {/* Recette suggérée */}
        {suggestion && (
          <a class="card m-large double" href={`#/recettes/${suggestion.r.id}`} style="text-decoration:none;flex-direction:row;align-items:center;gap:14px">
            {suggestion.r.image
              ? <img src={urlImage(suggestion.r.image)!} alt="" style="width:84px;height:84px;border-radius:16px;object-fit:cover;flex:none" />
              : <span class="rond clair" style="width:84px;height:84px;border-radius:16px;flex:none;background:var(--raise);color:var(--fg)"><Icone n="recettes" t={26} /></span>}
            <span style="min-width:0;display:flex;flex-direction:column;gap:4px">
              <span class="carte-titre">Idée pour le {prochainRepas!.nom.toLowerCase()}</span>
              <b style="font-size:16px">{suggestion.r.titre}</b>
              <span class="muted petit">{fmt(suggestion.m.kcal)} kcal · {fmt(suggestion.m.proteines)} g de protéines · {suggestion.r.minutes} min</span>
            </span>
          </a>
        )}
      </div>
    </>
  );
}

/** Sans synchro, tout est sur ce seul appareil : rappel de sauvegarde une fois par mois, dès qu'il y a de quoi perdre. */
function RappelSauvegarde({ pesees, seances }: { pesees: number; seances: number }) {
  const [vu, setVu] = useState(false);
  const der = Number(localStorage.getItem('sauvegarde-le') ?? 0);
  if (vu || synchroPossible() || pesees + seances < 6 || Date.now() - der < 30 * 86400000) return null;
  return (
    <section class="card col" style="gap:10px">
      <div><b>Mets tes données à l’abri</b><div class="muted petit" style="margin-top:3px">Elles sont seulement sur cet appareil. Un fichier de sauvegarde par mois suffit.</div></div>
      <div class="row"><a class="btn petit" href="#/profil?vers=donnees">Sauvegarder</a><button class="btn contour petit" onClick={() => { localStorage.setItem('sauvegarde-le', String(Date.now() - 23 * 86400000)); setVu(true); }}>Plus tard</button></div>
    </section>
  );
}

function Anneau({ valeur, max, children }: { valeur: number; max: number; children: ComponentChildren }) {
  const r = 58, l = 2 * Math.PI * r;
  const p = Math.min(1, max ? valeur / max : 0);
  return (
    <div style="position:relative;width:150px;height:150px">
      <svg viewBox="0 0 150 150" width="150" height="150" aria-hidden="true" style="transform:rotate(-90deg)">
        <circle cx="75" cy="75" r={r} fill="none" stroke="var(--line)" stroke-width="10" />
        {p > 0 && <circle cx="75" cy="75" r={r} fill="none" stroke="var(--c-kcal)" stroke-width="10" stroke-linecap="round" stroke-dasharray={`${l * p} ${l}`} />}
      </svg>
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">{children}</div>
    </div>
  );
}

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return <div class="jauge" style="margin:18px 0"><div style={{ width: pct(1, 1), opacity: 0.25 }} /></div>;
  const min = Math.min(...points), max = Math.max(...points);
  const W = 200, H = 44;
  const pts = points.map((v, i) => `${(i / (points.length - 1)) * W},${max === min ? H / 2 : 4 + (1 - (v - min) / (max - min)) * (H - 8)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
    </svg>
  );
}
