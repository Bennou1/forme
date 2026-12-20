import { useEffect, useState } from 'preact/hooks';
import { ajouterEntree, entreesDuJour, jour, supprimerEntree, db, signaler } from '../lib/db';
import { decaler, objectifsCourants } from '../lib/etat';
import { totaux } from '../lib/objectifs';
import { REPAS, type EntreeRepas, type Repas } from '../lib/types';
import { additionner, multiplier } from '../lib/nutriments';
import { ListeNutriments } from '../ui/Nutriments';
import { Icone, MACROS, fmt, pct, useDonnees } from '../ui/base';

export function nomJour(date: string) {
  const auj = jour();
  if (date === auj) return 'Aujourd’hui';
  if (date === decaler(auj, -1)) return 'Hier';
  if (date === decaler(auj, 1)) return 'Demain';
  return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function HeroMacros({ mange, cible, sport }: { mange: ReturnType<typeof totaux>; cible: { kcal: number; proteines: number; glucides: number; lipides: number; fibres: number }; sport?: { kcal: number; detail: { nom: string; kcal: number }[] } }) {
  const reste = cible.kcal - mange.kcal;
  return (
    <section class="hero" aria-label="Résumé du jour">
      <div class="between">
        <div>
          <div class="muted petit">{reste >= 0 ? 'Calories restantes' : 'Au-dessus de l’objectif'}</div>
          <div class="gros">{fmt(Math.abs(reste))} <small>kcal</small></div>
        </div>
        <div style="text-align:right" class="petit muted">{fmt(mange.kcal)} mangées<br />objectif {fmt(cible.kcal)}</div>
      </div>
      {sport && sport.kcal > 0 && (
        <div class="row petit" style="gap:6px;flex-wrap:wrap">
          {sport.detail.map((x, i) => <span key={i} class="tag" style="background:color-mix(in srgb, var(--c-course) 22%, transparent);color:inherit">{x.nom} · +{fmt(x.kcal)} kcal</span>)}
        </div>
      )}
      <div class="jauge kcal"><div style={{ width: pct(mange.kcal, cible.kcal) }} /></div>
      <div class="grid4" style="text-align:left">
        {MACROS.map((m) => (
          <div class="pill-macro" key={m.cle} style={{ '--c': m.couleur }}>
            <b>{fmt(mange[m.cle])}<span style="font-weight:500"> / {cible[m.cle]}</span></b>
            <div class="barre"><div style={{ width: pct(mange[m.cle], cible[m.cle]) }} /></div>
            <span>{m.nom}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Nutrition({ date: dateParam }: { date?: string }) {
  const [date, setDate] = useState(dateParam ?? jour());
  useEffect(() => { if (dateParam) setDate(dateParam); }, [dateParam]);
  const entrees = useDonnees(() => entreesDuJour(date), [date]) ?? [];
  const obj = useDonnees(() => objectifsCourants(date), [date]);
  const [edition, setEdition] = useState<EntreeRepas | null>(null);
  if (!obj) return null;
  const cible = obj.objectifs;
  const t = totaux(entrees);

  async function reprendreHier(repas: Repas) {
    const hier = (await entreesDuJour(decaler(date, -1))).filter((e) => e.repas === repas);
    for (const e of hier) { const { id: _i, maj: _m, ...reste } = e; await ajouterEntree({ ...reste, date }); }
  }

  return (
    <>
      <div class="titre-page">
        <h1>Nutrition</h1>
        <div class="row" style="gap:4px">
          <button class="rond clair" aria-label="Jour précédent" onClick={() => setDate(decaler(date, -1))}><Icone n="retour" t={18} /></button>
          <button class="rond clair" aria-label="Jour suivant" onClick={() => setDate(decaler(date, 1))}><Icone n="fleche" t={18} /></button>
        </div>
      </div>
      <div class="between" style="padding:0 4px;margin-top:-6px">
        <span class="muted" style="text-transform:capitalize">{nomJour(date)}</span>
        {date !== jour() && <button class="lien petit" style="min-height:0" onClick={() => setDate(jour())}>Revenir à aujourd’hui</button>}
      </div>

      <HeroMacros mange={t} cible={cible} sport={cible.sport} />

      {REPAS.map((r) => {
        const liste = entrees.filter((e) => e.repas === r.id);
        const tr = totaux(liste);
        return (
          <section class="shell" key={r.id} aria-label={r.nom}>
            <div class="entete">
              <span><b style="color:var(--fg)">{r.nom}</b>{liste.length > 0 && <> · {fmt(tr.kcal)} kcal · {fmt(tr.proteines)} g prot.</>}</span>
              <a class="rond" style="width:34px;height:34px" href={`#/ajout?repas=${r.id}&date=${date}`} aria-label={`Ajouter au ${r.nom.toLowerCase()}`}><Icone n="plus" t={18} e={2.2} /></a>
            </div>
            {liste.length > 0 ? (
              <div class="inner">
                {liste.map((e) => (
                  <button class="ligne" key={e.id} style="width:100%;background:none;border-left:0;border-right:0;border-top:0;text-align:left;padding-left:0;padding-right:0" onClick={() => setEdition(e)}>
                    <span style="min-width:0">
                      <span style="display:block;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{e.nom}</span>
                      <span class="muted petit">{quantite(e)} · {fmt(e.proteines, 1)} g prot.</span>
                    </span>
                    <span style="font-weight:600;white-space:nowrap">{fmt(e.kcal)} kcal</span>
                  </button>
                ))}
              </div>
            ) : (
              <div class="inner row" style="justify-content:space-between;padding:10px 14px">
                <span class="muted petit">Rien de noté</span>
                <button class="chip" onClick={() => reprendreHier(r.id)}>Comme hier</button>
              </div>
            )}
          </section>
        );
      })}

      <DetailsJour entrees={entrees} kcal={cible.kcal} />

      {edition && <FeuilleEdition e={edition} fermer={() => setEdition(null)} />}
    </>
  );
}

export const quantite = (e: EntreeRepas) => (e.unite === 'portion' ? `${fmt(e.grammes, 1)} portion${e.grammes > 1 ? 's' : ''}` : `${fmt(e.grammes)} g`);

function DetailsJour({ entrees, kcal }: { entrees: EntreeRepas[]; kcal: number }) {
  if (!entrees.length) return null;
  const total = entrees.reduce((s, e) => s + e.kcal, 0);
  const avec = entrees.filter((e) => e.n && Object.keys(e.n).length);
  const couvert = total ? avec.reduce((s, e) => s + e.kcal, 0) / total : 0;
  return (
    <section class="card col" aria-label="Détails nutritionnels du jour">
      <div class="between"><h2>Détails du jour</h2><span class="muted petit">repères Anses · OMS</span></div>
      {avec.length ? (
        <>
          <ListeNutriments n={additionner(avec.map((e) => e.n))} kcal={kcal} essentiels={['sucres', 'satures', 'sel', 'ala', 'calcium', 'fer', 'magnesium', 'potassium', 'vitC', 'vitD']} />
          {couvert < 0.95 && <div class="muted petit">Détail connu pour {Math.round(couvert * 100)} % de tes calories du jour : les fast-foods et certains produits ne publient pas tout.</div>}
        </>
      ) : <div class="muted petit">Les aliments notés aujourd’hui n’ont pas de détail (vitamines, minéraux…). Les aliments génériques Ciqual et la plupart des produits de marque en ont.</div>}
    </section>
  );
}

function FeuilleEdition({ e, fermer }: { e: EntreeRepas; fermer: () => void }) {
  const [g, setG] = useState(String(e.grammes));
  const k = (Number(String(g).replace(',', '.')) || 0) / e.grammes;
  async function enregistrer() {
    const n = Number(String(g).replace(',', '.'));
    if (!(n > 0)) return;
    const r1 = (x: number) => Math.round(x * 10) / 10;
    await (await db()).put('entrees', { ...e, grammes: n, kcal: Math.round(e.kcal * k), proteines: r1(e.proteines * k), glucides: r1(e.glucides * k), lipides: r1(e.lipides * k), fibres: r1(e.fibres * k), n: multiplier(e.n, k), maj: Date.now() });
    signaler();
    fermer();
  }
  return (
    <div class="feuille" onClick={(ev) => ev.target === ev.currentTarget && fermer()}>
      <div role="dialog" aria-label={`Modifier ${e.nom}`}>
        <h2>{e.nom}</h2>
        <label class="etiquette">{e.unite === 'portion' ? 'Nombre de portions' : 'Quantité (g)'}
          <input class="champ" inputMode="decimal" value={g} onFocus={(ev) => ev.currentTarget.select()} onInput={(ev) => setG(ev.currentTarget.value)} />
        </label>
        <div class="muted">{fmt(e.kcal * k)} kcal · {fmt(e.proteines * k, 1)} g protéines</div>
        <button class="btn" onClick={enregistrer}>Enregistrer</button>
        <button class="btn contour" onClick={async () => { await supprimerEntree(e); fermer(); }}>Retirer du repas</button>
      </div>
    </div>
  );
}
