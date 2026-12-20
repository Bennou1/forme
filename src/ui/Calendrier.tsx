// Régularité : calendrier par mois (jours de muscu pleins, jours de course entourés) ou par année, avec navigation.
import { useState } from 'preact/hooks';
import { jour } from '../lib/db';
import { volumeSeance } from '../lib/etat';
import type { Course, Seance } from '../lib/types';
import { Icone, aller, fmt } from './base';

const MOIS_COURT = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const cle = (a: number, m: number, j: number) => `${a}-${String(m + 1).padStart(2, '0')}-${String(j).padStart(2, '0')}`;

/** Cases d'un mois : null pour les cases vides avant le 1er (semaine commençant lundi). */
function cases(a: number, m: number) {
  const decalage = (new Date(a, m, 1).getDay() + 6) % 7;
  const n = new Date(a, m + 1, 0).getDate();
  return [...Array<null>(decalage).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)];
}

export function Regularite({ seances, courses = [], classe = 'card' }: { seances: Seance[]; courses?: Course[]; classe?: string }) {
  const auj = new Date();
  const [mode, setMode] = useState<'mois' | 'annee'>('mois');
  const [a, setA] = useState(auj.getFullYear());
  const [m, setM] = useState(auj.getMonth());
  const parJour = new Map<string, Seance[]>();
  seances.forEach((s) => { const k = jour(new Date(s.debut)); parJour.set(k, [...(parJour.get(k) ?? []), s]); });
  const aujCle = jour();
  const courseLe = new Map<string, Course[]>();
  courses.forEach((c) => courseLe.set(c.date, [...(courseLe.get(c.date) ?? []), c]));

  const deplacer = (sens: 1 | -1) => {
    if (mode === 'annee') { setA(a + sens); return; }
    const d = new Date(a, m + sens, 1);
    setA(d.getFullYear()); setM(d.getMonth());
  };
  const prefixe = mode === 'annee' ? `${a}-` : `${a}-${String(m + 1).padStart(2, '0')}-`;
  const periode = seances.filter((s) => jour(new Date(s.debut)).startsWith(prefixe));
  const coursesPeriode = courses.filter((c) => c.date.startsWith(prefixe));
  const futur = mode === 'annee' ? a >= auj.getFullYear() : a > auj.getFullYear() || (a === auj.getFullYear() && m >= auj.getMonth());

  return (
    <section class={classe} aria-label="Régularité">
      <div class="between" style="margin-bottom:10px">
        <h2>Régularité</h2>
        <div class="row" style="gap:4px">
          {(['mois', 'annee'] as const).map((x) => (
            <button key={x} class={`chip${mode === x ? ' actif' : ''}`} style="height:28px;font-size:12px" onClick={() => setMode(x)}>{x === 'mois' ? 'Mois' : 'Année'}</button>
          ))}
        </div>
      </div>

      <div class="between" style="margin-bottom:8px">
        <button class="retour" aria-label={mode === 'annee' ? 'Année précédente' : 'Mois précédent'} onClick={() => deplacer(-1)}><Icone n="retour" t={18} /></button>
        <div style="text-align:center">
          <button class="lien" style="min-height:0;text-decoration:none;font-size:16px" onClick={() => setMode(mode === 'mois' ? 'annee' : 'mois')}>
            {mode === 'mois' ? `${MOIS[m]} ${a}` : a}
          </button>
          <div class="muted petit">{periode.length} séance{periode.length > 1 ? 's' : ''} · {fmt(periode.reduce((x, s) => x + volumeSeance(s), 0) / 1000, 1)} t{coursesPeriode.length ? ` · ${fmt(coursesPeriode.reduce((x, c) => x + c.distanceKm, 0), 1)} km` : ''}</div>
        </div>
        <button class="retour" aria-label={mode === 'annee' ? 'Année suivante' : 'Mois suivant'} disabled={futur} style={futur ? 'opacity:.3' : ''} onClick={() => deplacer(1)}><Icone n="fleche" t={18} /></button>
      </div>

      {mode === 'mois' ? (
        <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;text-align:center">
          {JOURS.map((j, i) => <div key={`t${i}`} class="muted petit" style="font-weight:600">{j}</div>)}
          {cases(a, m).map((j, i) => {
            if (j === null) return <div key={`v${i}`} />;
            const k = cle(a, m, j);
            const s = parJour.get(k);
            const c = courseLe.get(k);
            const style = {
              aspectRatio: '1', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: s || c ? 700 : 500,
              background: s ? 'var(--ink)' : 'transparent', color: s ? 'var(--ink-fg)' : k > aujCle ? 'var(--muted)' : 'var(--fg)',
              border: c && !s ? '2px solid var(--c-course)' : k === aujCle && !s ? '2px solid var(--ink)' : '0',
              boxShadow: c && s ? '0 0 0 2px var(--c-course)' : 'none', opacity: k > aujCle ? 0.5 : 1, padding: 0,
            };
            const noms = [...(s ?? []).map((x) => x.titre), ...(c ?? []).map((x) => `course ${fmt(x.distanceKm, 1)} km`)].join(', ');
            return s || c
              ? <button key={k} style={style} title={noms} aria-label={`${j} ${MOIS[m]} : ${noms}`} onClick={() => aller(s ? `/recap/${s[0].id}` : '/muscu?vue=course')}>{j}</button>
              : <div key={k} style={style}>{j}</div>;
          })}
        </div>
      ) : (
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">
          {MOIS.map((nom, mi) => {
            const n = seances.filter((s) => jour(new Date(s.debut)).startsWith(`${a}-${String(mi + 1).padStart(2, '0')}-`)).length;
            return (
              <button key={nom} onClick={() => { setM(mi); setMode('mois'); }} style="background:none;border:0;padding:0;text-align:left;align-self:start" aria-label={`${nom} ${a} : ${n} séances`}>
                <div class="between petit" style="margin-bottom:4px"><b>{MOIS_COURT[mi]}</b><span class="muted">{n || ''}</span></div>
                <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px">
                  {cases(a, mi).map((j, i) => (
                    <div key={i} style={{ aspectRatio: '1', borderRadius: '2px', background: j === null ? 'transparent' : parJour.has(cle(a, mi, j)) ? 'var(--ink)' : courseLe.has(cle(a, mi, j)) ? 'var(--c-course)' : 'var(--line)', opacity: j !== null && !parJour.has(cle(a, mi, j)) && !courseLe.has(cle(a, mi, j)) ? 0.5 : 1 }} />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
