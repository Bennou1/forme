import { useEffect, useMemo, useState } from 'preact/hooks';
import { ajouterEntree, ecrireRecette, garderAliment, jour, lireRecette, mesRecettes, uid } from '../lib/db';
import { reduireImage } from '../lib/fond';
import { decaler } from '../lib/etat';
import { multiplier } from '../lib/nutriments';
import { VUES_INTEGREES, avecDetail, commeAliment, macrosVue, vuePerso, type RecetteVue } from '../lib/recettes';
import { REPAS, type IngredientRecette, type RecettePerso, type Repas } from '../lib/types';
import { BarreHaut, Icone, MACROS, aller, fmt, useDonnees } from '../ui/base';
import { RechercheAliment } from './AjoutAliment';

/** URL temporaire d'une photo stockée (libérée quand l'écran se ferme). */
function usePhoto(blob?: Blob) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

function Visuel({ src, titre, hauteur }: { src: string | null; titre: string; hauteur: number }) {
  return src ? <img class="photo" src={src} alt={titre} style={{ height: `${hauteur}px` }} loading="lazy" />
    : <div class="photo" style={{ height: `${hauteur}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', background: 'var(--raise)' }}><Icone n="recettes" t={28} e={1.4} /></div>;
}

function CarteRecette({ v }: { v: RecetteVue }) {
  const m = macrosVue(v);
  return (
    <a href={v.lien} class="card" style="padding:8px;text-decoration:none;display:flex;flex-direction:column;gap:8px">
      <Visuel src={v.image} titre={v.titre} hauteur={110} />
      <div style="padding:0 4px 4px">
        <div style="font-weight:600;font-size:14px;line-height:1.25">{v.titre}</div>
        <div class="muted petit" style="margin-top:4px">{fmt(m.kcal)} kcal · {fmt(m.proteines)} g prot. · {v.minutes} min</div>
      </div>
    </a>
  );
}

function CartePerso({ r }: { r: RecettePerso }) {
  return <CarteRecette v={vuePerso(r, usePhoto(r.photo))} />;
}

export function Recettes() {
  const [filtre, setFiltre] = useState<Repas | 'tout' | 'mes'>('tout');
  const perso = useDonnees(mesRecettes) ?? [];
  const parRepas = (repas: Repas) => filtre === 'tout' || filtre === 'mes' || filtre === repas;
  const miennes = perso.filter((r) => parRepas(r.repas));
  const idees = filtre === 'mes' ? [] : VUES_INTEGREES.filter((v) => parRepas(v.repas));
  return (
    <>
      <div class="titre-page"><h1>Recettes</h1><span class="muted petit">{VUES_INTEGREES.length + perso.length} recettes</span></div>
      <div class="row" style="gap:6px;overflow-x:auto;padding-bottom:2px;flex-wrap:nowrap">
        <button class={`chip${filtre === 'tout' ? ' actif' : ''}`} onClick={() => setFiltre('tout')}>Toutes</button>
        <button class={`chip${filtre === 'mes' ? ' actif' : ''}`} onClick={() => setFiltre('mes')}>Mes recettes</button>
        {REPAS.map((r) => <button key={r.id} class={`chip${filtre === r.id ? ' actif' : ''}`} onClick={() => setFiltre(r.id)}>{r.nom}</button>)}
      </div>

      <div class="section"><h2>Mes recettes</h2><span class="muted petit">{perso.length}</span></div>
      <div class="grid2">
        <a href="#/recettes/nouvelle" class="card" style="text-decoration:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:180px;border:1.5px dashed var(--line);background:transparent">
          <span class="rond"><Icone n="plus" t={20} e={2.2} /></span>
          <b style="font-size:14px">Créer une recette</b>
          <span class="muted petit" style="text-align:center;padding:0 8px">À partir de tes ingrédients</span>
        </a>
        {miennes.map((r) => <CartePerso key={r.id} r={r} />)}
      </div>

      {idees.length > 0 && (
        <>
          <div class="section"><h2>Idées de recettes</h2><span class="muted petit">{idees.length}</span></div>
          <div class="grid2">{idees.map((v) => <CarteRecette key={v.id} v={v} />)}</div>
        </>
      )}
    </>
  );
}

export function RecetteIntegree({ id }: { id: string }) {
  const v = VUES_INTEGREES.find((x) => x.id === id);
  return v ? <FicheRecette v={v} /> : <><BarreHaut titre="Recette" secours="/recettes" /><div class="vide">Recette introuvable.</div></>;
}

export function RecettePersoPage({ id }: { id: string }) {
  const r = useDonnees(async () => (await lireRecette(id)) ?? null, [id]);
  const photo = usePhoto(r?.photo);
  if (r === undefined) return null;
  if (r === null) return <><BarreHaut titre="Recette" secours="/recettes" /><div class="vide">Recette introuvable.</div></>;
  return <FicheRecette v={vuePerso(r, photo)} />;
}

function FicheRecette({ v }: { v: RecetteVue }) {
  const [portions, setPortions] = useState(1);
  const [repas, setRepas] = useState<Repas>(v.repas);
  const [date, setDate] = useState(jour());
  const m = macrosVue(v, portions);
  const k = portions / v.rendement;

  async function ajouter() {
    const a = commeAliment(await avecDetail(v));
    await garderAliment(a);
    await ajouterEntree({ date, repas, alimentId: a.id, nom: portions > 1 ? `${v.titre} (×${portions})` : v.titre, grammes: Math.round(m.grammes),
      kcal: Math.round(m.kcal), proteines: Math.round(m.proteines * 10) / 10, glucides: Math.round(m.glucides * 10) / 10, lipides: Math.round(m.lipides * 10) / 10, fibres: Math.round(m.fibres * 10) / 10, n: multiplier(a.n, m.grammes / 100) });
    aller(`/nutrition?date=${date}`);
  }

  return (
    <>
      <BarreHaut titre={v.perso ? 'Ma recette' : 'Recette'} secours="/recettes" droite={v.perso && <a href={`#/recettes/perso/${v.id}/modifier`} style="text-decoration:underline">Modifier</a>} />
      <Visuel src={v.image} titre={v.titre} hauteur={220} />
      <div>
        <h1 style="font-size:24px">{v.titre}</h1>
        <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">
          <span class="tag">{REPAS.find((x) => x.id === v.repas)!.nom}</span>
          <span class="tag neutre">{v.minutes} min</span>
          {v.rendement > 1 && <span class="tag neutre">recette pour {v.rendement} portions</span>}
        </div>
      </div>

      <section class="hero">
        <div class="between">
          <div><div class="muted petit">{portions} portion{portions > 1 ? 's' : ''}</div><div class="gros">{fmt(m.kcal)} <small>kcal</small></div></div>
          <div class="row" style="gap:6px">
            <button class="pill petite" style="width:36px;padding:0" aria-label="Une portion de moins" disabled={portions <= 1} onClick={() => setPortions(portions - 1)}>−</button>
            <button class="pill petite" style="width:36px;padding:0" aria-label="Une portion de plus" onClick={() => setPortions(Math.min(12, portions + 1))}>+</button>
          </div>
        </div>
        <div class="grid4" style="text-align:left">
          {MACROS.map((x) => <div class="pill-macro" key={x.cle} style={{ '--c': x.couleur }}><b>{fmt(m[x.cle])} g</b><i class="puce" /><span>{x.nom}</span></div>)}
        </div>
      </section>

      <section class="shell">
        <div class="entete"><span>Ingrédients</span><span class="petit">{fmt(m.grammes)} g au total</span></div>
        <div class="inner">
          {v.ingredients.map((i, n) => (
            <div class="ligne" key={n}>
              <span><span style="display:block">{i.nom}</span>{i.detail && <span class="muted petit">{i.detail}{k !== 1 ? ` ×${fmt(k, 2)}` : ''}</span>}</span>
              <b style="white-space:nowrap">{fmt(i.grammes * k)} g</b>
            </div>
          ))}
        </div>
      </section>

      {v.etapes.length > 0 && (
        <section class="shell">
          <div class="entete"><span>Préparation</span></div>
          <div class="inner">
            {v.etapes.map((e, i) => (
              <div class="ligne" key={i} style="justify-content:flex-start;align-items:flex-start">
                <span class="point fait" style="flex:none;font-size:11px;font-weight:700">{i + 1}</span><span>{e}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <div class="row" style="gap:6px;flex-wrap:wrap">
        {REPAS.map((x) => <button key={x.id} class={`chip${repas === x.id ? ' actif' : ''}`} onClick={() => setRepas(x.id)}>{x.nom}</button>)}
      </div>
      <div class="row" style="gap:6px;flex-wrap:wrap" role="group" aria-label="Jour">
        {([[-1, 'Hier'], [0, 'Aujourd’hui'], [1, 'Demain']] as const).map(([n, nom]) => {
          const x = decaler(jour(), n);
          return <button key={n} class={`chip${date === x ? ' actif' : ''}`} aria-pressed={date === x} onClick={() => setDate(x)}>{nom}</button>;
        })}
      </div>
      <button class="btn" onClick={ajouter}>Ajouter au {REPAS.find((x) => x.id === repas)!.nom.toLowerCase()}{date === jour() ? ' d’aujourd’hui' : date < jour() ? ' d’hier' : ' de demain'}</button>
      {v.perso && (
        <button class="btn contour petit" style="color:var(--bad-fg);border-color:var(--bad-fg)" onClick={async () => {
          if (!confirm(`Supprimer « ${v.titre} » de tes recettes ?`)) return;
          await ecrireRecette({ ...v.perso!, supprime: true });
          aller('/recettes');
        }}><Icone n="poubelle" t={16} />Supprimer la recette</button>
      )}
    </>
  );
}

// ---------- Création / modification d'une recette ----------
export function EditeurRecette({ id }: { id?: string }) {
  const [r, setR] = useState<RecettePerso | null>(id ? null : { id: uid(), titre: '', repas: 'dejeuner', minutes: 15, rendement: 1, ingredients: [], etapes: [], maj: 0 });
  const [etapes, setEtapes] = useState('');
  const [ajout, setAjout] = useState(false);
  useEffect(() => { if (id) lireRecette(id).then((x) => { if (x) { setR(x); setEtapes(x.etapes.join('\n')); } }); }, [id]);
  const photo = usePhoto(r?.photo);
  if (!r) return <BarreHaut titre="Ma recette" secours="/recettes" />;

  const set = <K extends keyof RecettePerso>(k: K, val: RecettePerso[K]) => setR({ ...r, [k]: val });
  const majIng = (n: number, g: number | null) => set('ingredients', g === null ? r.ingredients.filter((_, i) => i !== n) : r.ingredients.map((x, i) => (i === n ? { ...x, grammes: g } : x)));
  const vue = { ingredients: r.ingredients.map((i) => ({ grammes: i.grammes, m: i })), rendement: r.rendement };
  const parPortion = macrosVue(vue, 1);
  const ok = r.titre.trim() && r.ingredients.length > 0;

  async function enregistrer() {
    await ecrireRecette({ ...r!, titre: r!.titre.trim(), etapes: etapes.split('\n').map((x) => x.trim()).filter(Boolean) });
    aller(`/recettes/perso/${r!.id}`);
  }

  return (
    <>
      <BarreHaut titre={id ? 'Modifier la recette' : 'Nouvelle recette'} secours="/recettes" />

      <label style="cursor:pointer;display:block;position:relative">
        <Visuel src={photo} titre="Photo de la recette" hauteur={180} />
        <span class="pill petite" style="position:absolute;right:10px;bottom:10px">{photo ? 'Changer la photo' : 'Ajouter une photo'}</span>
        <input type="file" accept="image/*" class="sr" onChange={async (e) => { const f = e.currentTarget.files?.[0]; if (f) set('photo', await reduireImage(f, 1200)); }} />
      </label>

      <section class="card col">
        <label class="etiquette">Nom de la recette
          <input class="champ" style="text-align:left" placeholder="Ex. Bowl poulet curry" value={r.titre} onInput={(e) => set('titre', e.currentTarget.value)} />
        </label>
        <div class="row" style="gap:6px;flex-wrap:wrap">
          {REPAS.map((x) => <button key={x.id} class={`chip${r.repas === x.id ? ' actif' : ''}`} onClick={() => set('repas', x.id)}>{x.nom}</button>)}
        </div>
        <div class="grid2">
          <label class="etiquette">Temps (min)
            <input class="champ" inputMode="numeric" value={r.minutes} onChange={(e) => set('minutes', Number(e.currentTarget.value) || 0)} />
          </label>
          <label class="etiquette">Nombre de portions
            <input class="champ" inputMode="numeric" value={r.rendement} onChange={(e) => set('rendement', Math.max(1, Number(e.currentTarget.value) || 1))} />
          </label>
        </div>
      </section>

      <section class="shell">
        <div class="entete"><span>Ingrédients</span><span class="petit">{r.ingredients.length}</span></div>
        <div class="inner">
          {r.ingredients.map((i, n) => (
            <div class="ligne" key={`${i.alimentId}-${n}`}>
              <span style="min-width:0;flex:1">
                <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{i.nom}</span>
                <span class="muted petit">{fmt((i.kcal * i.grammes) / 100)} kcal · {fmt((i.proteines * i.grammes) / 100, 1)} g prot.</span>
              </span>
              <input class="champ" style="width:76px;height:38px" inputMode="decimal" aria-label={`Grammes de ${i.nom}`} value={i.grammes}
                onChange={(e) => majIng(n, Number(e.currentTarget.value.replace(',', '.')) || 0)} />
              <span class="muted petit">g</span>
              <button class="retour" style="width:36px" aria-label={`Retirer ${i.nom}`} onClick={() => majIng(n, null)}><Icone n="poubelle" t={16} /></button>
            </div>
          ))}
          {!r.ingredients.length && <div class="vide">Ajoute tes ingrédients : recherche, scan ou saisie manuelle.</div>}
        </div>
      </section>
      <button class="btn contour petit" onClick={() => setAjout(true)}><Icone n="plus" t={16} e={2.2} />Ajouter un ingrédient</button>

      <section class="card col">
        <h2>Préparation</h2>
        <textarea class="champ" style="height:auto;min-height:110px;text-align:left;padding:12px 14px;border-radius:16px;font-weight:400;font-size:15px;resize:vertical"
          placeholder={'Une étape par ligne\nEx. Cuire le riz 10 min'} value={etapes} onInput={(e) => setEtapes(e.currentTarget.value)} />
      </section>

      {r.ingredients.length > 0 && (
        <section class="hero">
          <div class="muted petit">Par portion{r.rendement > 1 ? ` (recette pour ${r.rendement})` : ''}</div>
          <div class="gros">{fmt(parPortion.kcal)} <small>kcal · {fmt(parPortion.grammes)} g</small></div>
          <div class="grid4" style="text-align:left">
            {MACROS.map((x) => <div class="pill-macro" key={x.cle} style={{ '--c': x.couleur }}><b>{fmt(parPortion[x.cle])} g</b><i class="puce" /><span>{x.nom}</span></div>)}
          </div>
        </section>
      )}

      <button class="btn" disabled={!ok} onClick={enregistrer}>Enregistrer la recette</button>

      {ajout && (
        <div class="feuille" onClick={(e) => e.target === e.currentTarget && setAjout(false)}>
          <div role="dialog" aria-label="Ajouter un ingrédient" style="min-height:80dvh">
            <div class="between"><h2 style="font-size:18px">Ajouter un ingrédient</h2><button class="lien" onClick={() => setAjout(false)}>Fermer</button></div>
            <RechercheAliment bouton="Ajouter à la recette" portions={false} valider={async (a, g) => {
              await garderAliment(a);
              const ing: IngredientRecette = { alimentId: a.id, nom: a.nom, grammes: g, kcal: a.kcal, proteines: a.proteines, glucides: a.glucides, lipides: a.lipides, fibres: a.fibres ?? 0, n: a.n };
              setR((x) => x && { ...x, ingredients: [...x.ingredients, ing] });
              setAjout(false);
            }} />
          </div>
        </div>
      )}
    </>
  );
}
