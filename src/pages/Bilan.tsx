import { useState } from 'preact/hooks';
import { ecrirePesee, jour, lire, toutesPesees } from '../lib/db';
import { debrief, decaler, lundi, objectifsCourants } from '../lib/etat';
import { photosPhysique } from '../lib/physique';
import { tendancePoids } from '../lib/objectifs';
import { Icone, fmt, useDonnees } from '../ui/base';

export function Bilan() {
  const auj = jour();
  const [semaine, setSemaine] = useState(decaler(lundi(auj), -7));
  const d = useDonnees(async () => ({
    pesees: await toutesPesees(), obj: await objectifsCourants(), deb: await debrief(semaine),
    photos: await photosPhysique(),
    ajust: await lire<{ depense: number; ajusteLe: string; ancienne?: number }>('ajustement'),
  }), [semaine]);
  const [kg, setKg] = useState('');
  if (!d) return null;
  const { pesees, obj, deb, ajust, photos } = d;
  const pdj = pesees.find((p) => p.date === auj);
  const enCours = semaine >= lundi(auj);
  const fmtJ = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

  async function peser() {
    const n = Number(kg.replace(',', '.'));
    if (n > 30 && n < 250) { await ecrirePesee(auj, n); setKg(''); }
  }

  const conseils: string[] = [];
  if (deb.joursNotes >= 4) {
    if (deb.proteines < obj.objectifs.proteines * 0.9) conseils.push(`Protéines un peu justes (${deb.proteines} g en moyenne pour ${obj.objectifs.proteines} g visés) : ajoute un skyr ou une dose de whey au goûter.`);
    if (deb.fibres < 25) conseils.push(`Fibres basses (${deb.fibres} g) : un fruit par repas et des légumes surgelés faciles (haricots verts, petits pois) aident à tenir la faim.`);
    if (deb.variationKg !== null && deb.variationKg < -0.8) conseils.push('Perte rapide cette semaine : vérifie que tu manges assez, au-delà de 1 % par semaine on risque de perdre du muscle.');
    if (deb.variationKg !== null && deb.variationKg > 0.2 && deb.kcal <= deb.cibleMoyenne + 100) conseils.push('Poids en hausse alors que les calories sont bonnes : souvent de l’eau (sel, glucides, séance de jambes). On regarde la tendance sur 2–3 semaines.');
  }
  if (deb.seances < obj.profil.seancesMuscuParSemaine) conseils.push(`${deb.seances} séance${deb.seances > 1 ? 's' : ''} sur ${obj.profil.seancesMuscuParSemaine} prévues : en sèche, garder l’intensité en muscu est ce qui protège le muscle.`);

  return (
    <>
      <div class="titre-page"><h1>Bilan</h1><a class="rond clair" href="#/profil" aria-label="Profil et objectifs"><Icone n="reglages" t={20} /></a></div>

      <section class="hero">
        <div class="between">
          <div><div class="muted petit">Pesée du jour (à jeun)</div><div class="gros">{pdj ? fmt(pdj.kg, 1) : '–'} <small>kg</small></div></div>
          <Icone n="balance" t={28} e={1.4} />
        </div>
        <div class="row">
          <input class="champ" style="flex:1;background:var(--pill);color:var(--pill-fg);border:0" inputMode="decimal" placeholder={pdj ? 'Corriger' : 'Ex. 76,6'} aria-label="Poids en kg"
            value={kg} onInput={(e) => setKg(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && peser()} />
          <button class="pill" style="padding:0 20px;height:44px" onClick={peser}>Enregistrer</button>
        </div>
      </section>

      <CourbePoids pesees={pesees} />

      <a class="card between" href="#/physique" style="text-decoration:none">
        <span class="row">
          <span class="rond clair"><Icone n="photo" t={20} /></span>
          <span><b style="display:block">Photos du physique</b><span class="muted petit">{photos.length ? `${photos.length} photo${photos.length > 1 ? 's' : ''} · dernière le ${fmtJ(photos[photos.length - 1].date)}` : 'Compare ton évolution toutes les 2 semaines'}</span></span>
        </span>
        <Icone n="fleche" t={18} />
      </a>

      <section class="card col">
        <div class="between">
          <button class="retour" aria-label="Semaine précédente" onClick={() => setSemaine(decaler(semaine, -7))}><Icone n="retour" t={18} /></button>
          <div style="text-align:center"><h2>Débrief de la semaine</h2><div class="muted petit">{fmtJ(deb.lundi)} → {fmtJ(deb.dimanche)}{enCours ? ' · en cours' : ''}</div></div>
          <button class="retour" aria-label="Semaine suivante" disabled={enCours} style={enCours ? 'opacity:.3' : ''} onClick={() => setSemaine(decaler(semaine, 7))}><Icone n="fleche" t={18} /></button>
        </div>
        <div class="grid2">
          <Stat titre="Calories / jour" val={deb.joursNotes ? fmt(deb.kcal) : '–'} sous={`objectif ${fmt(deb.cibleMoyenne)}${deb.kcalSport ? ' (sport compris)' : ''}`} />
          <Stat titre="Protéines / jour" val={deb.joursNotes ? `${deb.proteines} g` : '–'} sous={`objectif ${obj.objectifs.proteines} g`} />
          <Stat titre="Poids (tendance)" val={deb.variationKg !== null ? `${deb.variationKg > 0 ? '+' : ''}${fmt(deb.variationKg, 2)} kg` : '–'} sous="sur la semaine" />
          <Stat titre="Sport" val={`${deb.seances} muscu${deb.courses ? ` · ${fmt(deb.km, 1)} km` : ''}`} sous={deb.kcalSport ? `≈ ${fmt(deb.kcalSport)} kcal brûlées` : `${fmt(deb.volume / 1000, 1)} t soulevées`} />
        </div>
        <div class="row" style="gap:6px;flex-wrap:wrap">
          <span class="tag neutre">{deb.joursNotes}/7 jours notés</span>
          <span class={`tag ${deb.joursDansCible >= 5 ? 'ok' : 'neutre'}`}>{deb.joursDansCible} jours dans la cible (±150 kcal)</span>
          <span class={`tag ${deb.joursProteines >= 5 ? 'ok' : 'neutre'}`}>{deb.joursProteines} jours protéines OK</span>
        </div>
        {conseils.length > 0 && <div class="inner">{conseils.map((c, i) => <div class="ligne petit" key={i}>{c}</div>)}</div>}
      </section>

      <section class="card col">
        <h2>Ajustement automatique</h2>
        <div class="petit muted">
          {ajust
            ? <>Lundi {fmtJ(ajust.ajusteLe)} : dépense d’un jour sans sport mesurée à {fmt(ajust.depense)} kcal{ajust.ancienne ? ` (avant ${fmt(ajust.ancienne)})` : ''}. Ton objectif est de {fmt(obj.sansSport.kcal)} kcal les jours sans sport, plus tes séances.</>
            : <>Chaque lundi, l’appli compare ce que tu as mangé à l’évolution de ton poids sur 3 semaines, retire le sport noté, et corrige ta dépense d’un jour sans sport (±150 kcal max par semaine). Il faut au moins 10 jours notés et 6 pesées.</>}
        </div>
      </section>
    </>
  );
}

function Stat({ titre, val, sous }: { titre: string; val: string; sous: string }) {
  return <div class="inner" style="padding:10px 12px"><div class="muted petit">{titre}</div><div style="font-size:19px;font-weight:700;margin:2px 0">{val}</div><div class="muted petit">{sous}</div></div>;
}

function CourbePoids({ pesees }: { pesees: { date: string; kg: number; maj: number }[] }) {
  const t = tendancePoids(pesees).filter((p) => p.date >= decaler(jour(), -90));
  if (t.length < 2) return <section class="card"><h2>Poids</h2><div class="vide">Pèse-toi chaque matin à jeun : la courbe et la tendance apparaîtront ici.</div></section>;
  const W = 320, H = 130;
  const t0 = Date.parse(t[0].date), t1 = Date.parse(t[t.length - 1].date);
  const vals = t.flatMap((p) => [p.kg, p.tendance]);
  const min = Math.min(...vals) - 0.3, max = Math.max(...vals) + 0.3;
  const px = (d: string) => 10 + ((Date.parse(d) - t0) / Math.max(1, t1 - t0)) * (W - 20);
  const py = (v: number) => 8 + (1 - (v - min) / (max - min)) * (H - 24);
  const der = t[t.length - 1];
  const dateC = (x: string) => new Date(`${x}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const reel = t.map((p) => p.kg);
  return (
    <section class="card col">
      <div class="between"><h2>Poids</h2><span class="muted petit">90 derniers jours</span></div>
      <div class="between" style="align-items:flex-end">
        <div class="chiffre">{fmt(der.kg, 1)}<small> kg</small></div>
        <div class="muted petit" style="text-align:right">{der.date === jour() ? 'pesée de ce matin' : `pesée du ${dateC(der.date)}`}<br />tendance {fmt(der.tendance, 1)} kg</div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Courbe de poids, dernière pesée ${fmt(der.kg, 1)} kg, tendance ${fmt(der.tendance, 1)} kg`}>
        <polyline fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-dasharray="4 4" stroke-linejoin="round" stroke-linecap="round" points={t.map((p) => `${px(p.date)},${py(p.tendance)}`).join(' ')} />
        <polyline fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points={t.map((p) => `${px(p.date)},${py(p.kg)}`).join(' ')} />
        {t.map((p) => <circle key={p.date} cx={px(p.date)} cy={py(p.kg)} r={p === der ? 4 : 2.6} fill="var(--ink)" />)}
        <text x="10" y={H - 2} font-size="10" fill="var(--muted)">{dateC(t[0].date)}</text>
        <text x={W - 10} y={H - 2} text-anchor="end" font-size="10" fill="var(--muted)">{dateC(der.date)}</text>
      </svg>
      <div class="muted petit">Trait plein : tes pesées ({fmt(Math.min(...reel), 1)} à {fmt(Math.max(...reel), 1)} kg). Pointillés : la tendance lissée, qui gomme les variations d’eau d’un jour à l’autre.</div>
    </section>
  );
}
