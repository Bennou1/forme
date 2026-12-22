// Course à pied : saisie des sorties, semaine en cours, kilomètres par semaine, records et historique.
// Chaque course ajoute ses calories à l'objectif du jour (voir lib/objectifs.ts).
import { useState } from 'preact/hooks';
import { ecrireCourse, jour, supprimerCourse, toutesCourses, uid } from '../lib/db';
import { decaler, lundi, nomCourse, objectifsCourants } from '../lib/etat';
import { baseMetabolique, kcalCourse } from '../lib/objectifs';
import type { Course, TypeCourse } from '../lib/types';
import { Icone, fmt, useDonnees } from '../ui/base';
import { LIEN_INTERVALS, connecterMontre, deconnecterMontre, importerMontre, lireMontre, type ReglagesMontre } from '../lib/montre';

const TYPES: [TypeCourse, string][] = [
  ['footing', 'Footing'], ['fractionne', 'Fractionné'], ['tempo', 'Tempo'], ['longue', 'Sortie longue'],
  ['competition', 'Course'], ['trail', 'Trail'], ['tapis', 'Tapis'],
];
const RESSENTI = ['Très facile', 'Facile', 'Moyen', 'Dur', 'À fond'];

/** « 45 », « 45:30 » ou « 1:05:30 » → minutes. */
export function lireDuree(t: string) {
  const p = t.trim().replace(',', '.').split(/[:h]/).map((x) => Number(x || 0));
  if (p.some((x) => Number.isNaN(x))) return 0;
  if (p.length === 3) return p[0] * 60 + p[1] + p[2] / 60;
  if (p.length === 2) return p[0] + p[1] / 60;
  return p[0];
}
export const ecrireDuree = (min: number) => {
  const s = Math.round(min * 60), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};
/** Allure en min/km, format « 5'32 ». */
export const allure = (dureeMin: number, km: number) => {
  if (!km || !dureeMin) return '–';
  const s = Math.round((dureeMin * 60) / km);
  return `${Math.floor(s / 60)}’${String(s % 60).padStart(2, '0')}`;
};
const dateCourte = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

export function VueCourse() {
  const d = useDonnees(async () => {
    const [courses, obj, montre] = await Promise.all([toutesCourses(), objectifsCourants(), lireMontre()]);
    return { courses, obj, montre: montre ?? null, bmr: baseMetabolique(obj.profil, obj.poids).bmr };
  });
  const [edition, setEdition] = useState<Course | 'nouvelle' | null>(null);
  if (!d) return null;
  const { courses, obj, bmr, montre } = d;
  const auj = jour();
  const cetteSemaine = courses.filter((c) => c.date >= lundi(auj));
  const kmSemaine = cetteSemaine.reduce((a, c) => a + c.distanceKm, 0);
  const minSemaine = cetteSemaine.reduce((a, c) => a + c.dureeMin, 0);
  const semaines = Array.from({ length: 8 }, (_, i) => lundi(decaler(auj, -7 * (7 - i))));
  const kms = semaines.map((l) => courses.filter((c) => c.date >= l && c.date <= decaler(l, 6)).reduce((a, c) => a + c.distanceKm, 0));
  const kmMax = Math.max(1, ...kms);
  const plusLongue = courses.reduce<Course | null>((b, c) => (!b || c.distanceKm > b.distanceKm ? c : b), null);
  const plusRapide = courses.filter((c) => c.distanceKm >= 5).reduce<Course | null>((b, c) => (!b || c.dureeMin / c.distanceKm < b.dureeMin / b.distanceKm ? c : b), null);
  const annee = courses.filter((c) => c.date.startsWith(auj.slice(0, 4))).reduce((a, c) => a + c.distanceKm, 0);

  return (
    <>
      <section class="hero">
        <div class="between" style="align-items:flex-start">
          <div>
            <div class="muted petit">Course cette semaine</div>
            <div class="gros">{fmt(kmSemaine, 1)} <small>km</small></div>
            <div class="muted petit">{cetteSemaine.length} sortie{cetteSemaine.length > 1 ? 's' : ''} sur {fmt(obj.profil.sortiesCourseParSemaine, 1)} visée{obj.profil.sortiesCourseParSemaine > 1 ? 's' : ''}{kmSemaine ? ` · allure moyenne ${allure(minSemaine, kmSemaine)}/km` : ''}</div>
          </div>
          <Icone n="course" t={28} e={1.4} />
        </div>
        <button class="pill" onClick={() => setEdition('nouvelle')}><Icone n="plus" t={16} e={2.2} />Ajouter une course</button>
      </section>

      <CarteGarmin montre={montre} />

      <section class="card col">
        <div class="carte-titre">Kilomètres<span class="tag neutre">8 sem.</span></div>
        <div style="display:flex;align-items:flex-end;gap:6px;height:72px" aria-label={`Kilomètres des 8 dernières semaines : ${kms.map((k) => fmt(k, 1)).join(', ')}`}>
          {kms.map((k, i) => (
            <div key={i} style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%;justify-content:flex-end">
              <span class="muted" style="font-size:10px">{k ? fmt(k, 0) : ''}</span>
              <div style={{ width: '100%', height: `${Math.max(5, (k / kmMax) * 100)}%`, borderRadius: '6px', background: i === 7 ? 'var(--c-course)' : 'var(--line)' }} />
            </div>
          ))}
        </div>
        <div class="grid3">
          <div class="inner" style="padding:10px 12px"><div class="muted petit">Plus longue</div><b>{plusLongue ? `${fmt(plusLongue.distanceKm, 1)} km` : '–'}</b></div>
          <div class="inner" style="padding:10px 12px"><div class="muted petit">Meilleure allure</div><b>{plusRapide ? `${allure(plusRapide.dureeMin, plusRapide.distanceKm)}/km` : '–'}</b></div>
          <div class="inner" style="padding:10px 12px"><div class="muted petit">En {auj.slice(0, 4)}</div><b>{fmt(annee, 0)} km</b></div>
        </div>
      </section>

      <section class="shell" aria-label="Historique des courses">
        <div class="entete"><span>Historique</span><span class="petit">{courses.length} course{courses.length > 1 ? 's' : ''}</span></div>
        <div class="inner">
          {courses.length ? courses.slice(0, 40).map((c) => (
            <button key={c.id} class="ligne" style="width:100%;background:none;border-left:0;border-right:0;border-top:0;text-align:left" onClick={() => setEdition(c)}>
              <span style="min-width:0">
                <span style="display:block;font-weight:600">{nomCourse(c)} · {fmt(c.distanceKm, 1)} km{c.source && <span class="tag neutre" style="margin-left:6px;font-size:10px;vertical-align:2px">montre</span>}</span>
                <span class="muted petit" style="text-transform:capitalize">{dateCourte(c.date)}</span>
                <span class="muted petit"> · {ecrireDuree(c.dureeMin)} · {allure(c.dureeMin, c.distanceKm)}/km{c.fcMoy ? ` · ${c.fcMoy} bpm` : ''}</span>
              </span>
              <span style="font-weight:600;white-space:nowrap;color:var(--c-course)">+{fmt(kcalCourse(c, obj.poids, bmr))} kcal</span>
            </button>
          )) : <div class="vide">Ajoute ta première sortie : distance et durée suffisent, l’appli calcule l’allure et les calories.</div>}
        </div>
      </section>

      {edition && <FeuilleCourse course={edition === 'nouvelle' ? null : edition} poids={obj.poids} bmr={bmr} fermer={() => setEdition(null)} />}
    </>
  );
}

/** Garmin → intervals.icu → Forme : les courses de la montre arrivent toutes seules. */
function CarteGarmin({ montre }: { montre: ReglagesMontre | null }) {
  const [ouvert, setOuvert] = useState(false);
  const [cle, setCle] = useState('');
  const [athlete, setAthlete] = useState(montre?.athlete && montre.athlete !== '0' ? montre.athlete : '');
  const [etat, setEtat] = useState('');
  const [attente, setAttente] = useState(false);

  if (montre?.cle) {
    return (
      <section class="card col" style="gap:8px">
        <div class="between">
          <div class="carte-titre" style="margin:0;gap:8px">Montre Garmin<span class={`tag${montre.erreur ? ' neutre' : ''}`}>{montre.erreur ? 'Souci' : 'Connectée'}</span></div>
          <button class="lien petit" onClick={async () => { setEtat('Recherche…'); const n = await importerMontre(); setEtat(n ? `${n} course${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''}` : 'Rien de nouveau'); }}>Actualiser</button>
        </div>
        <div class="muted petit">Lance une course sur ta montre : dès qu’elle est synchronisée avec Garmin Connect, elle arrive ici toute seule, avec la FC et les calories{montre.nom ? ` (compte ${montre.nom})` : ''}.</div>
        {(etat || montre.erreur) && <div class="petit" style={montre.erreur && !etat ? 'color:var(--bad-fg)' : ''}>{etat || montre.erreur}</div>}
        <button class="lien petit" style="align-self:flex-start" onClick={async () => { if (confirm('Déconnecter la montre ? Les courses déjà importées restent.')) await deconnecterMontre(); }}>Déconnecter</button>
      </section>
    );
  }

  if (!ouvert) {
    return (
      <section class="card col" style="gap:8px">
        <div class="carte-titre" style="margin:0">Montre Garmin</div>
        <div class="muted petit">Fais arriver tes courses toutes seules depuis ta Forerunner, sans rien saisir. Gratuit.</div>
        <button class="btn contour" onClick={() => setOuvert(true)}>Connecter ma montre</button>
      </section>
    );
  }

  async function valider() {
    setAttente(true); setEtat('');
    try { const n = await connecterMontre(cle, athlete); setEtat(n ? `${n} course${n > 1 ? 's' : ''} récupérée${n > 1 ? 's' : ''}` : ''); }
    catch (e) { setEtat(e instanceof TypeError ? 'Pas de connexion internet.' : (e as Error).message); }
    setAttente(false);
  }

  return (
    <section class="card col" style="gap:10px">
      <div class="between"><div class="carte-titre" style="margin:0">Connecter ta Garmin</div><button class="lien petit" onClick={() => setOuvert(false)}>Plus tard</button></div>
      <div class="muted petit">Garmin passe par intervals.icu, un site gratuit relié officiellement à Garmin. À faire une seule fois : la connexion arrive ensuite sur ton autre appareil par la synchro.</div>
      <div class="inner col" style="gap:8px;padding:12px 14px">
        <div class="petit"><b>1.</b> Crée un compte gratuit sur <a href="https://intervals.icu" target="_blank" rel="noopener" style="text-decoration:underline">intervals.icu</a> et choisis « Connect to Garmin ».</div>
        <div class="petit"><b>2.</b> Dans <a href={LIEN_INTERVALS} target="_blank" rel="noopener" style="text-decoration:underline">Settings</a>, tout en bas, « Developer Settings » : copie la « API Key ».</div>
        <div class="petit"><b>3.</b> Colle-la ici.</div>
      </div>
      <label class="etiquette">Clé API
        <input class="champ" type="password" autoComplete="off" placeholder="colle la clé ici" value={cle} onInput={(e) => setCle(e.currentTarget.value)} />
      </label>
      <label class="etiquette">ID athlète <span class="muted">(seulement si demandé)</span>
        <input class="champ" autoComplete="off" placeholder="i123456" value={athlete} onInput={(e) => setAthlete(e.currentTarget.value)} />
      </label>
      {etat && <div class="petit">{etat}</div>}
      <button class="btn" disabled={cle.trim().length < 10 || attente} onClick={valider}>{attente ? 'Vérification…' : 'Connecter'}</button>
      <div class="muted petit">La clé reste dans tes données chiffrées et ne sert qu’à lire tes activités.</div>
    </section>
  );
}

function FeuilleCourse({ course, poids, bmr, fermer }: { course: Course | null; poids: number; bmr: number; fermer: () => void }) {
  const [date, setDate] = useState(course?.date ?? jour());
  const [type, setType] = useState<TypeCourse>(course?.type ?? 'footing');
  const [km, setKm] = useState(course ? String(course.distanceKm).replace('.', ',') : '');
  const [duree, setDuree] = useState(course ? ecrireDuree(course.dureeMin) : '');
  const [fc, setFc] = useState(course?.fcMoy ? String(course.fcMoy) : '');
  const [kcalMontre, setKcalMontre] = useState(course?.kcalMontre ? String(course.kcalMontre) : '');
  const [ressenti, setRessenti] = useState(course?.ressenti);
  const [note, setNote] = useState(course?.note ?? '');
  const [plus, setPlus] = useState(!!(course?.fcMoy || course?.kcalMontre || course?.note));

  const distance = Number(km.replace(',', '.')) || 0;
  const minutes = lireDuree(duree);
  const montre = Number(kcalMontre) || undefined;
  const brouillon: Course = { id: course?.id ?? uid(), date, type, distanceKm: distance, dureeMin: minutes, fcMoy: Number(fc) || undefined, kcalMontre: montre, ressenti, note: note.trim() || undefined, maj: 0 };
  const valide = distance > 0 && distance < 300 && minutes > 0 && minutes < 1500;

  async function enregistrer() {
    if (!valide) return;
    await ecrireCourse(brouillon);
    navigator.vibrate?.(15);
    fermer();
  }

  return (
    <div class="feuille" onClick={(e) => e.target === e.currentTarget && fermer()}>
      <div role="dialog" aria-label={course ? 'Modifier la course' : 'Ajouter une course'}>
        <div class="between"><h2 style="font-size:18px">{course ? 'Modifier la course' : 'Nouvelle course'}</h2><button class="lien" onClick={fermer}>Fermer</button></div>
        <div class="row" style="gap:6px;flex-wrap:wrap">
          {TYPES.map(([id, nom]) => <button key={id} class={`chip${type === id ? ' actif' : ''}`} aria-pressed={type === id} onClick={() => setType(id)}>{nom}</button>)}
        </div>
        <div class="grid2">
          <label class="etiquette">Distance (km)
            <input class="champ" inputMode="decimal" placeholder="8,2" value={km} onInput={(e) => setKm(e.currentTarget.value)} />
          </label>
          <label class="etiquette">Durée
            <input class="champ" inputMode="text" placeholder="45:30" value={duree} onInput={(e) => setDuree(e.currentTarget.value)} />
          </label>
        </div>
        <div class="inner between" style="padding:12px 14px">
          <span><span class="muted petit">Allure</span><br /><b>{allure(minutes, distance)}{distance && minutes ? '/km' : ''}</b></span>
          <span style="text-align:right"><span class="muted petit">Ajouté à ton objectif du jour</span><br /><b style="color:var(--c-course)">{valide ? `+${fmt(kcalCourse(brouillon, poids, bmr))} kcal` : '–'}</b></span>
        </div>
        <label class="etiquette">Date
          <input class="champ" type="date" value={date} max={jour()} onInput={(e) => setDate(e.currentTarget.value || jour())} />
        </label>
        <div class="col" style="gap:6px">
          <span class="muted petit">Ressenti</span>
          <div class="row" style="gap:6px;flex-wrap:wrap">
            {RESSENTI.map((n, i) => <button key={n} class={`chip${ressenti === i + 1 ? ' actif' : ''}`} aria-pressed={ressenti === i + 1} onClick={() => setRessenti(ressenti === i + 1 ? undefined : i + 1)}>{n}</button>)}
          </div>
        </div>
        {plus ? (
          <>
            <div class="grid2">
              <label class="etiquette">FC moyenne
                <input class="champ" inputMode="numeric" placeholder="152" value={fc} onInput={(e) => setFc(e.currentTarget.value)} />
              </label>
              <label class="etiquette">Calories (montre)
                <input class="champ" inputMode="numeric" placeholder="620" value={kcalMontre} onInput={(e) => setKcalMontre(e.currentTarget.value)} />
              </label>
            </div>
            <div class="muted petit">Avec les calories de ta Garmin, l’appli retire ce que tu aurais brûlé au repos. Sans elles : ≈ 1 kcal par kg et par km.</div>
            <label class="etiquette">Note
              <input class="champ" style="text-align:left;font-weight:400" placeholder="Parcours, météo, sensations…" value={note} onInput={(e) => setNote(e.currentTarget.value)} />
            </label>
          </>
        ) : <button class="lien petit" style="align-self:flex-start" onClick={() => setPlus(true)}>Ajouter FC, calories de la montre, note</button>}
        <button class="btn" disabled={!valide} onClick={enregistrer}>{course ? 'Enregistrer' : 'Ajouter la course'}</button>
        {course && <button class="btn contour" style="color:var(--bad-fg);border-color:var(--bad-fg)" onClick={async () => { if (confirm('Supprimer cette course ?')) { await supprimerCourse(course); fermer(); } }}>Supprimer</button>}
      </div>
    </div>
  );
}
