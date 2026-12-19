// Imports : données de départ (fichier perso local) et historique Hevy (export CSV gratuit de l'appli Hevy).
import { idDepuisNom, exercice } from '../data/exercices';
import { db, ecrire, ecrireSeances, lire, signaler } from './db';
import type { Pesee, Profil, Routine, Seance } from './types';

interface Seed { version: number; profil: Profil; pesees: Pesee[]; routines: Routine[]; seances: Seance[] }

/** Au premier lancement, charge public/perso/seed.json s'il existe (jamais publié). */
export async function chargerDonneesDeDepart() {
  if (await lire('seed-charge')) return;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}perso/seed.json`, { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return;
    const s = (await r.json()) as Seed;
    const d = await db();
    if (!(await lire('profil'))) await d.put('kv', s.profil, 'profil');
    for (const p of s.pesees) if (!(await d.get('pesees', p.date))) await d.put('pesees', p);
    for (const rt of s.routines) if (!(await d.get('routines', rt.id))) await d.put('routines', rt);
    const seances = s.seances.map((x) => ({ ...x, exercices: x.exercices.map((e) => ({ ...e, nom: e.nom || exercice(e.exerciceId).nom })) }));
    for (const se of seances) if (!(await d.get('seances', se.id))) await d.put('seances', se);
    await ecrire('seed-charge', true);
  } catch {
    /* pas de fichier perso : appli vierge */
  }
  signaler();
}

// ---------- CSV Hevy ----------
function lignesCSV(texte: string): string[][] {
  const out: string[][] = [];
  let ligne: string[] = [], champ = '', guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') guillemets = false;
      else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === ',') { ligne.push(champ); champ = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i++;
      ligne.push(champ); out.push(ligne); ligne = []; champ = '';
    } else champ += c;
  }
  if (champ || ligne.length) { ligne.push(champ); out.push(ligne); }
  return out.filter((l) => l.some((x) => x.trim()));
}

const MOIS: Record<string, number> = {
  jan: 0, janv: 0, feb: 1, fev: 1, 'fév': 1, mar: 2, mars: 2, apr: 3, avr: 3, may: 4, mai: 4, jun: 5, juin: 5,
  jul: 6, juil: 6, aug: 7, aou: 7, 'aoû': 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11, 'déc': 11,
};
function date(texte: string): number {
  const iso = Date.parse(texte);
  if (!isNaN(iso) && /\d{4}-\d{2}-\d{2}/.test(texte)) return iso;
  // « 18 Dec 2026, 09:28 » ou « 18 déc. 2026, 09:28 »
  const m = texte.match(/(\d{1,2})\s+([^\s\d.]+)\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})/);
  if (m) {
    const mois = MOIS[m[2].toLowerCase().slice(0, 4)] ?? MOIS[m[2].toLowerCase().slice(0, 3)];
    if (mois !== undefined) return new Date(+m[3], mois, +m[1], +m[4], +m[5]).getTime();
  }
  return isNaN(iso) ? 0 : iso;
}

export async function importerCSVHevy(texte: string) {
  const [entete, ...lignes] = lignesCSV(texte);
  const col = (nom: string) => entete.findIndex((h) => h.trim().toLowerCase() === nom);
  const c = {
    titre: col('title'), debut: col('start_time'), fin: col('end_time'), exo: col('exercise_title'), type: col('set_type'),
    kg: col('weight_kg'), reps: col('reps'), duree: col('duration_seconds'), note: col('exercise_notes'),
  };
  if (c.titre < 0 || c.debut < 0 || c.exo < 0) throw new Error('Ce fichier ne ressemble pas à un export Hevy (workouts.csv).');
  const seances = new Map<string, Seance>();
  for (const l of lignes) {
    const debut = date(l[c.debut]);
    if (!debut) continue;
    const cle = `${l[c.titre]}|${debut}`;
    let s = seances.get(cle);
    if (!s) {
      s = { id: `hevy-csv-${debut}`, titre: l[c.titre].trim(), debut, fin: date(l[c.fin]) || undefined, exercices: [], source: 'hevy', maj: Date.now() };
      seances.set(cle, s);
    }
    const nomExo = l[c.exo].trim();
    let ex = s.exercices[s.exercices.length - 1];
    if (!ex || ex.nom !== nomExo) {
      const id = idDepuisNom(nomExo);
      ex = { exerciceId: id, nom: id.startsWith('hevy:') ? nomExo : exercice(id).nom, series: [], note: c.note >= 0 ? l[c.note] || undefined : undefined };
      s.exercices.push(ex);
    }
    if (c.type >= 0 && l[c.type] === 'warmup') continue;
    const num = (i: number) => (i >= 0 && l[i] !== '' && l[i] !== undefined ? Number(l[i]) : null);
    ex.series.push({ kg: num(c.kg), reps: num(c.reps), duree: num(c.duree), faite: true });
  }
  // On remplace les séances déjà importées depuis Hevy au même moment (évite les doublons).
  const existantes = await (await db()).getAll('seances');
  const prises = new Set(existantes.filter((s) => s.source === 'hevy').map((s) => Math.round(s.debut / 60000)));
  const nouvelles = [...seances.values()].filter((s) => !prises.has(Math.round(s.debut / 60000)));
  await ecrireSeances(nouvelles);
  return { lues: seances.size, ajoutees: nouvelles.length };
}
