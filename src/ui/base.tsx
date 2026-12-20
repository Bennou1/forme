// Briques communes : icônes, navigation par adresse (#/...), barre du bas, thème, données réactives.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { surChangement } from '../lib/db';

// ---------- Icônes (trait fin, sans emoji) ----------
const P: Record<string, string> = {
  accueil: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  nutrition: 'M7 3v8a3 3 0 0 0 6 0V3M10 3v18M17 3c-2 2-2 6 0 8v10',
  muscu: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',
  course: 'M14 4.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M13 8l-2.5 4.5 3.5 2.5-1.5 6M13 8l3 3h3M13 8l-4 1-2 3M10.5 12.5L8 16H4',
  recettes: 'M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4zM9 9h7M9 13h7',
  bilan: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  retour: 'M20 12H4M10 6l-6 6 6 6',
  plus: 'M12 5v14M5 12h14',
  scan: 'M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 8v8M11 8v8M14 8v8M17 8v8',
  loupe: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4-4',
  coche: 'M5 12l5 5 9-10',
  filtre: 'M4 7h16M7 12h10M10 17h4',
  reglages: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l2-1-1-3-2 .3-1.5-1.5.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L5.6 7.3 3.6 7l-1 3 2 1v2l-2 1 1 3 2-.3 1.5 1.5-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.5-1.5 2 .3 1-3-2-1z',
  poubelle: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  lecture: 'M7 4l13 8-13 8z',
  fleche: 'M9 5l7 7-7 7',
  cible: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  photo: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  balance: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 9a3 3 0 0 1 6 0M12 9l1.5-2',
};
export function Icone({ n, t = 20, e = 1.8, plein = false }: { n: keyof typeof P | string; t?: number; e?: number; plein?: boolean }) {
  return (
    <svg width={t} height={t} viewBox="0 0 24 24" fill={plein ? 'currentColor' : 'none'} stroke={plein ? 'none' : 'currentColor'}
      stroke-width={e} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={P[n] ?? n} />
    </svg>
  );
}

// ---------- Navigation ----------
export function useRoute() {
  const lireRoute = () => (location.hash.replace(/^#/, '') || '/');
  const [r, setR] = useState(lireRoute());
  useEffect(() => {
    const f = () => { setR(lireRoute()); window.scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const [chemin, requete = ''] = r.split('?');
  return { chemin, params: new URLSearchParams(requete), morceaux: chemin.split('/').filter(Boolean) };
}
export const aller = (chemin: string) => { location.hash = chemin; };
export const retour = (secours = '/') => (history.length > 1 ? history.back() : aller(secours));

// L'accueil garde la clé du lien perso dans l'adresse : l'icône ajoutée à l'écran d'accueil la reprend toujours.
const accueil = () => { const k = localStorage.getItem('forme-cle'); return k ? `#/?cle=${k}` : '#/'; };
export const ONGLETS = [
  { id: 'accueil', nom: 'Accueil', get href() { return accueil(); } },
  { id: 'nutrition', nom: 'Nutrition', href: '#/nutrition' },
  { id: 'muscu', nom: 'Sport', href: '#/muscu' },
  { id: 'recettes', nom: 'Recettes', href: '#/recettes' },
  { id: 'bilan', nom: 'Bilan', href: '#/bilan' },
];
export function Nav({ actif }: { actif: string }) {
  return (
    <nav class="nav" aria-label="Rubriques">
      {ONGLETS.map((o) => (
        <a key={o.id} href={o.href} class={o.id === actif ? 'actif' : ''} aria-label={o.nom} aria-current={o.id === actif ? 'page' : undefined}>
          <Icone n={o.id} t={o.id === actif ? 19 : 21} e={o.id === actif ? 2 : 1.6} />
          {o.id === actif && o.nom}
        </a>
      ))}
    </nav>
  );
}

/** Mac / grand écran : barre d'icônes verticale à gauche (comme dans la vidéo). */
export function BarreCote({ actif, initiales }: { actif: string | null; initiales: string }) {
  return (
    <nav class="barre-cote" aria-label="Rubriques">
      <a class="avatar" href="#/profil" aria-label="Profil">{initiales}</a>
      {ONGLETS.map((o) => (
        <a key={o.id} href={o.href} class={`onglet${o.id === actif ? ' actif' : ''}`} aria-label={o.nom} title={o.nom} aria-current={o.id === actif ? 'page' : undefined}>
          <Icone n={o.id} t={20} e={o.id === actif ? 2 : 1.6} />
        </a>
      ))}
    </nav>
  );
}

export function BarreHaut({ titre, droite, secours = '/' }: { titre: string; droite?: ComponentChildren; secours?: string }) {
  return (
    <div class="barre-haut">
      <button class="retour" aria-label="Retour" onClick={() => retour(secours)}><Icone n="retour" t={22} /></button>
      <div class="centre">{titre}</div>
      <div class="droite">{droite}</div>
    </div>
  );
}

// ---------- Thème ----------
export type Theme = 'verre' | 'auto' | 'clair' | 'sombre';
export const THEMES: [Theme, string][] = [['verre', 'Verre'], ['clair', 'Clair'], ['sombre', 'Sombre'], ['auto', 'Auto']];
export const themeChoisi = () => (localStorage.getItem('theme') as Theme) || 'verre';
export function appliquerTheme(t: Theme) {
  const final = t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'sombre' : 'clair') : t;
  document.documentElement.dataset.theme = final;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', final === 'clair' ? '#ffffff' : final === 'verre' ? '#1d2430' : '#0a0a0a');
}

// ---------- Données réactives ----------
/** Charge une valeur asynchrone et la recharge à chaque modification des données. */
export function useDonnees<T>(charger: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [v, setV] = useState<T>();
  useEffect(() => {
    let vivant = true;
    const go = () => charger().then((x) => vivant && setV(() => x));
    go();
    const stop = surChangement(go);
    return () => { vivant = false; stop(); };
  }, deps);
  return v;
}

export const fmt = (x: number, dec = 0) => x.toLocaleString('fr-FR', { maximumFractionDigits: dec, minimumFractionDigits: 0 });
export const pct = (a: number, b: number) => `${Math.max(0, Math.min(100, b ? (a / b) * 100 : 0))}%`;

// ---------- Macros en couleur (palette validée daltonisme ; le nom et la valeur sont toujours écrits) ----------
export const MACROS = [
  { cle: 'proteines', nom: 'Protéines', court: 'Prot.', couleur: 'var(--c-prot)' },
  { cle: 'glucides', nom: 'Glucides', court: 'Gluc.', couleur: 'var(--c-gluc)' },
  { cle: 'lipides', nom: 'Lipides', court: 'Lip.', couleur: 'var(--c-lip)' },
  { cle: 'fibres', nom: 'Fibres', court: 'Fibres', couleur: 'var(--c-fib)' },
] as const;

export function JaugeMacro({ nom, valeur, cible, couleur }: { nom: string; valeur: number; cible: number; couleur: string }) {
  return (
    <div class="macro" style={{ '--c': couleur }} role="meter" aria-label={nom} aria-valuenow={Math.round(valeur)} aria-valuemin={0} aria-valuemax={cible}>
      <div class="haut"><span class="nom">{nom}</span><b>{fmt(valeur)} <span class="muted" style="font-weight:500">/ {cible} g</span></b></div>
      <div class="barre"><div style={{ width: pct(valeur, cible) }} /></div>
    </div>
  );
}
