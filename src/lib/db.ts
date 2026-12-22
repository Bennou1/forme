// Stockage local (IndexedDB) : tout fonctionne sans connexion, sur l'iPhone comme sur le Mac.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Aliment, Course, EntreeRepas, Pesee, Profil, RecettePerso, Routine, Seance } from './types';

interface FormeDB extends DBSchema {
  kv: { key: string; value: unknown };
  aliments: { key: string; value: Aliment };
  entrees: { key: string; value: EntreeRepas; indexes: { date: string } };
  seances: { key: string; value: Seance; indexes: { debut: number } };
  routines: { key: string; value: Routine };
  pesees: { key: string; value: Pesee };
  recettes: { key: string; value: RecettePerso };
  courses: { key: string; value: Course; indexes: { date: string } };
}

let dbp: Promise<IDBPDatabase<FormeDB>> | null = null;

export function db() {
  if (!dbp) {
    dbp = openDB<FormeDB>('forme', 3, {
      upgrade(d, ancienne) {
        if (ancienne < 1) {
          d.createObjectStore('kv');
          d.createObjectStore('aliments', { keyPath: 'id' });
          d.createObjectStore('entrees', { keyPath: 'id' }).createIndex('date', 'date');
          d.createObjectStore('seances', { keyPath: 'id' }).createIndex('debut', 'debut');
          d.createObjectStore('routines', { keyPath: 'id' });
          d.createObjectStore('pesees', { keyPath: 'date' });
        }
        if (ancienne < 2) d.createObjectStore('recettes', { keyPath: 'id' });
        if (ancienne < 3) d.createObjectStore('courses', { keyPath: 'id' }).createIndex('date', 'date');
      },
    });
  }
  return dbp;
}

// Petit bus d'événements : les écrans se rafraîchissent quand une donnée change.
const abonnes = new Set<() => void>();
export function surChangement(f: () => void) {
  abonnes.add(f);
  return () => { abonnes.delete(f); };
}
export function signaler() {
  abonnes.forEach((f) => f());
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

export function jour(d: Date = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---- Clé / valeur ----
export async function lire<T>(cle: string): Promise<T | undefined> {
  return (await db()).get('kv', cle) as Promise<T | undefined>;
}
export async function ecrire(cle: string, valeur: unknown) {
  await (await db()).put('kv', valeur, cle);
  signaler();
}

export const lireProfil = () => lire<Profil>('profil');
export const ecrireProfil = (p: Profil) => ecrire('profil', { ...p, maj: Date.now() });

// ---- Repas ----
export async function entreesDuJour(date: string) {
  const all = await (await db()).getAllFromIndex('entrees', 'date', date);
  return all.filter((e) => !e.supprime);
}
export async function entreesEntre(debut: string, fin: string) {
  const all = await (await db()).getAllFromIndex('entrees', 'date', IDBKeyRange.bound(debut, fin));
  return all.filter((e) => !e.supprime);
}
export async function ajouterEntree(e: Omit<EntreeRepas, 'id' | 'maj'>) {
  await (await db()).put('entrees', { ...e, id: uid(), maj: Date.now() });
  signaler();
}
export async function supprimerEntree(e: EntreeRepas) {
  await (await db()).put('entrees', { ...e, supprime: true, maj: Date.now() });
  signaler();
}

// ---- Aliments (favoris, récents, saisies perso) ----
export async function garderAliment(a: Aliment) {
  await (await db()).put('aliments', { ...a, maj: Date.now() });
}
export async function alimentsConnus() {
  return (await db()).getAll('aliments');
}

// ---- Séances ----
export async function toutesSeances() {
  const all = await (await db()).getAllFromIndex('seances', 'debut');
  return all.filter((s) => !s.supprime).reverse();
}
export async function lireSeance(id: string) {
  return (await db()).get('seances', id);
}
export async function ecrireSeance(s: Seance) {
  await (await db()).put('seances', { ...s, maj: Date.now() });
  signaler();
}
export async function ecrireSeances(liste: Seance[]) {
  const tx = (await db()).transaction('seances', 'readwrite');
  await Promise.all([...liste.map((s) => tx.store.put(s)), tx.done]);
  signaler();
}

// ---- Routines ----
export async function toutesRoutines() {
  return (await (await db()).getAll('routines')).filter((r) => !r.supprime);
}
export async function ecrireRoutine(r: Routine) {
  await (await db()).put('routines', { ...r, maj: Date.now() });
  signaler();
}

// ---- Pesées ----
export async function toutesPesees() {
  return (await db()).getAll('pesees');
}
export async function ecrirePesee(date: string, kg: number) {
  await (await db()).put('pesees', { date, kg, maj: Date.now() });
  signaler();
}

// ---- Mes recettes ----
export async function mesRecettes() {
  const all = await (await db()).getAll('recettes');
  return all.filter((r) => !r.supprime).sort((a, b) => b.maj - a.maj);
}
export async function lireRecette(id: string) {
  const r = await (await db()).get('recettes', id);
  return r && !r.supprime ? r : undefined;
}
export async function ecrireRecette(r: RecettePerso) {
  await (await db()).put('recettes', { ...r, maj: Date.now() });
  signaler();
}

// ---- Course à pied ----
export async function toutesCourses() {
  const all = await (await db()).getAll('courses');
  return all.filter((c) => !c.supprime).sort((a, b) => b.date.localeCompare(a.date) || b.maj - a.maj);
}
export async function coursesEntre(debut: string, fin: string) {
  const all = await (await db()).getAllFromIndex('courses', 'date', IDBKeyRange.bound(debut, fin));
  return all.filter((c) => !c.supprime);
}
export async function ecrireCourse(c: Course) {
  await (await db()).put('courses', { ...c, maj: Date.now() });
  signaler();
}
export async function supprimerCourse(c: Course) {
  await (await db()).put('courses', { ...c, supprime: true, maj: Date.now() });
  signaler();
}
