import { useState } from 'preact/hooks';
import { GROUPES, NUTRIMENTS, formatNutriment, repere, type InfoNutriment } from '../lib/nutriments';
import type { Nutriments } from '../lib/types';

const COULEURS_NUTRISCORE: Record<string, [string, string]> = {
  a: ['#038141', '#fff'], b: ['#85bb2f', '#14210a'], c: ['#fecb02', '#2b2200'], d: ['#ee8100', '#fff'], e: ['#e63e11', '#fff'],
};

export function Nutriscore({ g, grand }: { g: string; grand?: boolean }) {
  const [bg, fg] = COULEURS_NUTRISCORE[g] ?? ['var(--line)', 'var(--fg)'];
  return (
    <span title={`Nutri-Score ${g.toUpperCase()}`} aria-label={`Nutri-Score ${g.toUpperCase()}`}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px', background: bg, color: fg, borderRadius: '6px',
        fontWeight: 800, fontSize: grand ? '12px' : '10px', padding: grand ? '3px 8px' : '1px 5px', lineHeight: 1.4, flex: 'none' }}>
      {grand && <span style="font-weight:600">Nutri-Score</span>}{g.toUpperCase()}
    </span>
  );
}

export function Nova({ n }: { n: number }) {
  const txt = ['', 'non transformé', 'ingrédient culinaire', 'transformé', 'ultra-transformé'][n] ?? '';
  return <span class="tag neutre" title={`NOVA ${n}`}>NOVA {n} · {txt}</span>;
}

function Ligne({ x, v, kcal }: { x: InfoNutriment; v: number; kcal: number }) {
  const r = repere(x, kcal);
  const p = r ? v / r : 0;
  const trop = x.max && p > 1;
  return (
    <div class="ligne" style="flex-direction:column;align-items:stretch;gap:5px">
      <div class="between">
        <span>{x.nom}</span>
        <span style="white-space:nowrap"><b>{formatNutriment(v, x.unite)}</b>
          {r ? <span class="muted petit"> · {Math.round(p * 100)} %{x.max ? ' du max' : ''}</span> : null}</span>
      </div>
      {r ? (
        <div class="jauge" role="meter" aria-label={x.nom} aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100} title={x.note}>
          <div style={{ width: `${Math.min(100, p * 100)}%`, background: trop ? 'var(--bad-fg)' : undefined }} />
        </div>
      ) : null}
    </div>
  );
}

/** Liste des nutriments disponibles, groupés, avec le % du repère journalier. */
export function ListeNutriments({ n, kcal, essentiels = ['sucres', 'satures', 'sel'] }: { n?: Nutriments; kcal: number; essentiels?: string[] }) {
  const [tout, setTout] = useState(false);
  const dispo = NUTRIMENTS.filter((x) => n?.[x.cle] != null);
  if (!dispo.length) return null;
  const visibles = tout ? dispo : dispo.filter((x) => essentiels.includes(x.cle));
  const reste = dispo.length - visibles.length;
  return (
    <div class="col" style="gap:4px">
      {GROUPES.map((g) => {
        const l = visibles.filter((x) => x.groupe === g);
        if (!l.length) return null;
        return (
          <div key={g}>
            {tout && <div class="muted petit" style="margin:8px 0 2px;font-weight:600;text-transform:uppercase;letter-spacing:.04em">{g}</div>}
            {l.map((x) => <Ligne key={x.cle} x={x} v={n![x.cle]!} kcal={kcal} />)}
          </div>
        );
      })}
      {(reste > 0 || tout) && (
        <button class="lien petit" style="align-self:flex-start;min-height:0;padding:6px 0" onClick={() => setTout(!tout)}>
          {tout ? 'Moins de détails' : `Voir les ${dispo.length} nutriments (vitamines, minéraux…)`}
        </button>
      )}
    </div>
  );
}
