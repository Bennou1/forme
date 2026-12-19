// Schéma du corps (face / dos) : chaque zone prend une teinte selon le travail reçu (0 → 1).
import type { Muscle } from '../data/exercices';

type Zone = { m: Muscle | null; d: string };
const ell = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx},${cy}a${rx},${ry} 0 1,0 ${rx * 2},0a${rx},${ry} 0 1,0 ${-rx * 2},0`;
const sym = (m: Muscle | null, f: (s: 1 | -1) => string): Zone[] => [{ m, d: f(1) }, { m, d: f(-1) }];
const x = (s: 1 | -1, v: number) => 50 + s * v;

const SILHOUETTE: Zone[] = [
  { m: null, d: ell(50, 14, 9, 10.5) },
  { m: null, d: 'M45,23h10v6h-10z' },
  ...sym(null, (s) => ell(x(s, 23), 103, 3.5, 5)),            // mains
  ...sym(null, (s) => ell(x(s, 8), 196, 5, 3.5)),             // pieds
  ...sym(null, (s) => ell(x(s, 8), 140, 4.5, 4)),             // genoux
];

const FACE: Zone[] = [
  ...SILHOUETTE,
  ...sym('epaules', (s) => ell(x(s, 19), 38, 7.5, 8)),
  ...sym('pecs', (s) => `M${x(s, 1.5)},33 L${x(s, 14)},33 Q${x(s, 17)},45 ${x(s, 12)},51 Q${x(s, 6)},54 ${x(s, 1.5)},52 Z`),
  ...sym('biceps', (s) => ell(x(s, 22), 58, 4.6, 10)),
  ...sym('avant-bras', (s) => ell(x(s, 23.5), 82, 4, 12)),
  { m: 'abdos', d: 'M43.5,56h13a2,2 0 0 1 2,2v26q0,6 -8.5,8q-8.5,-2 -8.5,-8v-26a2,2 0 0 1 2,-2z' },
  ...sym('quadriceps', (s) => `M${x(s, 3)},98 Q${x(s, 14)},96 ${x(s, 14)},110 Q${x(s, 14)},128 ${x(s, 11)},135 Q${x(s, 7)},138 ${x(s, 4)},134 Q${x(s, 2)},118 ${x(s, 3)},98Z`),
  ...sym('adducteurs', (s) => ell(x(s, 2.6), 108, 2.2, 9)),
  ...sym('mollets', (s) => ell(x(s, 8.5), 163, 4.2, 15)),
];

const DOS: Zone[] = [
  ...SILHOUETTE,
  { m: 'trapezes', d: 'M50,24 L63,33 L57,38 L50,58 L43,38 L37,33 Z' },
  ...sym('arriere-epaules', (s) => ell(x(s, 19), 38, 7.5, 8)),
  ...sym('dorsaux', (s) => `M${x(s, 2)},58 L${x(s, 7)},40 L${x(s, 14)},41 Q${x(s, 16)},52 ${x(s, 12)},66 Q${x(s, 7)},74 ${x(s, 2)},76 Z`),
  ...sym('triceps', (s) => ell(x(s, 22), 58, 4.6, 10)),
  ...sym('avant-bras', (s) => ell(x(s, 23.5), 82, 4, 12)),
  { m: null, d: 'M44,77h12v12h-12z' },
  ...sym('fessiers', (s) => ell(x(s, 6.8), 97, 7, 7.5)),
  ...sym('ischios', (s) => ell(x(s, 7.5), 120, 6.2, 15)),
  ...sym('mollets', (s) => ell(x(s, 8.5), 160, 5.2, 13)),
];

function couleur(v: number | undefined) {
  if (!v) return 'var(--body-base)';
  if (v >= 0.66) return 'var(--body-hi)';
  if (v >= 0.33) return 'var(--body-mid)';
  return 'var(--body-lo)';
}

export function Corps({ niveaux, hauteur = 190 }: { niveaux: Partial<Record<Muscle, number>>; hauteur?: number }) {
  const silhouette = (zones: Zone[], titre: string) => (
    <figure style="margin:0;text-align:center;flex:1">
      <svg viewBox="0 0 100 202" height={hauteur} role="img" aria-label={`Muscles travaillés, vue de ${titre}`}>
        {zones.map((z, i) => <path key={i} d={z.d} fill={z.m ? couleur(niveaux[z.m]) : 'var(--body-base)'} opacity={z.m ? 1 : 0.55} />)}
      </svg>
      <figcaption class="muted petit">{titre === 'face' ? 'Face' : 'Dos'}</figcaption>
    </figure>
  );
  return <div class="row" style="justify-content:center;gap:4px">{silhouette(FACE, 'face')}{silhouette(DOS, 'dos')}</div>;
}
