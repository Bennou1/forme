import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ajouterEntree, alimentsConnus, garderAliment, jour, uid } from '../lib/db';
import { SOURCE_CIQUAL, chargerCiqual, chargerFastFood, chercherDans, chercherLocal, chercherOFF, detailDeBase, memeProduit, pour, produitParCode } from '../lib/aliments';
import { demarrerScan, prechargerScan, type ControleScan } from '../lib/scan';
import { objectifsCourants } from '../lib/etat';
import { ListeNutriments, Nova, Nutriscore } from '../ui/Nutriments';
import { REPAS, type Aliment, type Repas } from '../lib/types';
import { BarreHaut, Icone, aller, fmt, retour, useDonnees } from '../ui/base';

export function AjoutAliment({ repas, date }: { repas: string; date?: string }) {
  const r = (REPAS.find((x) => x.id === repas) ?? REPAS[1]);
  const jourCible = date ?? jour();
  async function ajouter(a: Aliment, grammes: number) {
    await garderAliment(a);
    await ajouterEntree({ date: jourCible, repas: r.id as Repas, alimentId: a.id, nom: a.marque && (a.source === 'openfoodfacts' || a.source === 'fastfood') ? `${a.nom} · ${a.marque}` : a.nom, grammes, unite: a.unite, ...pour(a, grammes) });
    retour(`/nutrition?date=${jourCible}`);
  }
  return (
    <>
      <BarreHaut titre={r.nom} secours="/nutrition" />
      <RechercheAliment bouton={`Ajouter au ${r.nom.toLowerCase()}`} valider={ajouter} photo={() => aller(`/photo?repas=${r.id}&date=${jourCible}`)} />
    </>
  );
}

/** Recherche d'aliments (tes aliments, base de départ, Open Food Facts), scan et saisie manuelle. */
export function RechercheAliment({ bouton, valider, portions = true, initial = '', grammes, photo }: { bouton: string; valider: (a: Aliment, quantite: number) => void; portions?: boolean; initial?: string; grammes?: number; photo?: () => void }) {
  const [q, setQ] = useState(initial);
  const [enLigne, setEnLigne] = useState<Aliment[]>([]);
  const [etat, setEtat] = useState<'' | 'cherche' | 'erreur'>('');
  const [choisi, setChoisi] = useState<Aliment | null>(null);
  const [scan, setScan] = useState(false);
  const [manuel, setManuel] = useState<{ code?: string } | null>(null);
  const [ciq, setCiq] = useState<Aliment[]>([]);
  const [ff, setFf] = useState<{ chaines: { nom: string; source: string }[]; aliments: Aliment[] }>({ chaines: [], aliments: [] });
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => { champ.current?.focus(); prechargerScan(); }, []);
  useEffect(() => {
    chargerCiqual().then(setCiq).catch(() => {});
    if (portions) chargerFastFood().then(setFf).catch(() => {});
  }, []);
  const connus = (useDonnees(alimentsConnus) ?? []).filter((a) => portions || a.unite !== 'portion');

  useEffect(() => {
    setEnLigne([]);
    if (q.trim().length < 2) { setEtat(''); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      setEtat('cherche');
      chercherOFF(q.trim(), ctl.signal).then((l) => { setEnLigne(l); setEtat(''); }).catch((e) => { if (e.name !== 'AbortError') setEtat('erreur'); });
    }, 350);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);

  const texte = q.trim();
  const locaux = texte ? chercherLocal(q, connus) : [...connus].sort((a, b) => b.maj - a.maj).slice(0, 15);
  const vus = new Set(locaux.map((a) => a.id));
  const fastfood = useMemo(() => (texte.length >= 2 ? chercherDans(ff.aliments, texte, 60) : []), [texte, ff]).filter((a) => !vus.has(a.id));
  const generiques = useMemo(() => (texte.length >= 2 ? chercherDans(ciq, texte, 60) : []), [texte, ciq]).filter((a) => !vus.has(a.id));
  const commerce = enLigne.filter((a) => !vus.has(a.id));

  /** Code lu : d'abord tes aliments, puis Open Food Facts. Le scanner reste ouvert pendant la recherche. */
  async function codeLu(code: string): Promise<'trouve' | 'inconnu' | 'hors-ligne'> {
    const local = connus.find((a) => memeProduit(a.id, code));
    if (local) { setScan(false); setChoisi(local); return 'trouve'; }
    try {
      const a = await produitParCode(code);
      if (a) { setScan(false); setChoisi(a); return 'trouve'; }
      return 'inconnu';
    } catch {
      return 'hors-ligne';
    }
  }

  /** Les aliments de base prennent leurs vitamines et minéraux dans la fiche Ciqual équivalente. */
  const choisir = (a: Aliment) => setChoisi(!a.n && a.id.startsWith('base:') ? { ...a, n: detailDeBase(a.nom, ciq) } : a);

  return (
    <>
      <div class="row">
        <label class="recherche" style="flex:1">
          <Icone n="loupe" t={18} />
          <span class="sr">Rechercher un aliment</span>
          <input ref={champ} type="search" placeholder="Big Mac, whey Prozis, poulet…" value={q} onInput={(e) => setQ(e.currentTarget.value)} autoFocus enterKeyHint="search" />
        </label>
        <button class="rond" style="width:48px;height:48px;border-radius:24px" aria-label="Scanner un code-barres" onClick={() => setScan(true)}><Icone n="scan" t={20} /></button>
      </div>
      <div class="row defile" style="gap:6px;overflow-x:auto;flex-wrap:nowrap;padding-bottom:2px">
        {photo && <button class="chip actif" style="flex:none" onClick={photo}><Icone n="photo" t={15} />&nbsp;Photo du plat</button>}
        <button class="chip" style="flex:none" onClick={() => setManuel({})}><Icone n="plus" t={14} e={2.2} />&nbsp;Saisie manuelle</button>
        {texte && <button class="chip" style="flex:none" onClick={() => { setQ(''); champ.current?.focus(); }}>Effacer</button>}
      </div>
      <Resultats key={`l${texte}`} titre={texte ? 'Dans tes aliments' : 'Récents'} liste={locaux} choisir={choisir} base={8}
        vide={texte ? undefined : 'Tes aliments apparaîtront ici après ton premier ajout.'} />
      {texte.length >= 2 && <Resultats key={`f${texte}`} titre="Fast-food et chaînes" source="valeurs par portion" liste={fastfood} choisir={choisir} />}
      {texte.length >= 2 && <Resultats key={`c${texte}`} titre="Aliments génériques" source="Ciqual · Anses" liste={generiques} choisir={choisir} />}
      {texte.length >= 2 && (
        <Resultats key={`o${texte}`} titre="Produits de marque" source="Open Food Facts" liste={commerce} choisir={choisir}
          vide={etat === 'cherche' ? 'Recherche…' : etat === 'erreur' ? 'Pas de connexion ou base indisponible. Essaie la saisie manuelle.' : 'Aucun produit trouvé.'} />
      )}

      {choisi && <FeuilleQuantite a={choisi} grammes={grammes} bouton={bouton} fermer={() => setChoisi(null)} valider={(g) => { const a = choisi; setChoisi(null); valider(a, g); }} />}
      {scan && <FeuilleScan fermer={() => setScan(false)} lu={codeLu} manuel={(code) => { setScan(false); setManuel({ code }); }} />}
      {manuel && <FeuilleManuelle code={manuel.code} fermer={() => setManuel(null)} creer={(a) => { setManuel(null); setChoisi(a); }} />}
    </>
  );
}

function Resultats({ titre, source, liste, choisir, base = 6, vide }: { titre: string; source?: string; liste: Aliment[]; choisir: (a: Aliment) => void; base?: number; vide?: string }) {
  const [tout, setTout] = useState(false);
  if (!liste.length && !vide) return null;
  const vis = tout ? liste : liste.slice(0, base);
  return (
    <section class="shell">
      <div class="entete"><span>{titre}{liste.length > 0 && <span class="muted"> · {liste.length}{liste.length >= 60 ? '+' : ''}</span>}</span>{source && <span class="petit">{source}</span>}</div>
      <div class="inner">
        {vis.map((a) => <LigneAliment key={a.id} a={a} onClick={() => choisir(a)} />)}
        {!liste.length && <div class="vide">{vide}</div>}
        {liste.length > base && (
          <button class="lien petit" style="min-height:0;padding:10px 0;width:100%;text-align:left" onClick={() => setTout(!tout)}>
            {tout ? 'Voir moins' : `Voir les ${liste.length} résultats`}
          </button>
        )}
      </div>
    </section>
  );
}

function sousTitre(a: Aliment) {
  if (a.unite === 'portion') return [a.marque, a.categorie, `${fmt(a.proteines, 1)} g prot. par portion`].filter(Boolean).join(' · ');
  if (a.source === 'ciqual') return `${a.categorie ? `${a.categorie[0].toUpperCase()}${a.categorie.slice(1)} · ` : ''}${fmt(a.proteines, 1)} g prot. / 100 g`;
  return `${a.marque ? `${a.marque} · ` : ''}${fmt(a.proteines, 1)} g prot. / 100 g`;
}

function LigneAliment({ a, onClick }: { a: Aliment; onClick: () => void }) {
  return (
    <button class="ligne" onClick={onClick} style="width:100%;background:none;border-left:0;border-right:0;border-top:0;text-align:left;padding-left:0;padding-right:0">
      <span style="min-width:0">
        <span style="display:block;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{a.nom}</span>
        <span class="muted petit" style="display:flex;gap:6px;align-items:center;min-width:0">
          {a.nutriscore && <Nutriscore g={a.nutriscore} />}
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{sousTitre(a)}</span>
        </span>
      </span>
      <span style="white-space:nowrap;font-weight:600">{fmt(a.kcal)} <span class="muted petit" style="font-weight:500">kcal{a.unite === 'portion' ? '' : '/100 g'}</span></span>
    </button>
  );
}

const SOURCES: Record<Aliment['source'], string> = {
  openfoodfacts: 'Open Food Facts', ciqual: SOURCE_CIQUAL, fastfood: 'valeurs publiées par l’enseigne, par portion', perso: 'valeur moyenne', recette: 'ta recette', photo: 'estimé sur photo',
};

export function FeuilleQuantite({ a, bouton, fermer, valider, grammes }: { a: Aliment; bouton: string; fermer: () => void; valider: (g: number) => void; grammes?: number }) {
  const parPortion = a.unite === 'portion';
  const [g, setG] = useState(String(parPortion ? 1 : grammes || (a.portions?.[0]?.grammes ?? 100)));
  const obj = useDonnees(objectifsCourants);
  const n = Number(g.replace(',', '.')) || 0;
  const m = pour(a, n);
  const ref = (a.n ? pour(a, parPortion ? 1 : 100) : null);
  return (
    <div class="feuille" onClick={(e) => e.target === e.currentTarget && fermer()}>
      <div role="dialog" aria-label={`Quantité de ${a.nom}`} style="max-height:92dvh;overflow-y:auto">
        <div>
          <h2 style="font-size:18px">{a.nom}</h2>
          <div class="muted petit">{[a.marque, a.categorie ? a.categorie[0].toUpperCase() + a.categorie.slice(1) : undefined, SOURCES[a.source]].filter(Boolean).join(' · ')}</div>
          <div class="muted petit">{parPortion ? 'pour 1 portion' : 'pour 100 g'} : {fmt(a.kcal)} kcal · P {fmt(a.proteines, 1)} · G {fmt(a.glucides, 1)} · L {fmt(a.lipides, 1)}{a.fibres ? ` · F ${fmt(a.fibres, 1)}` : ''}</div>
          {(a.nutriscore || a.nova) && <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">{a.nutriscore && <Nutriscore g={a.nutriscore} grand />}{a.nova && <Nova n={a.nova} />}</div>}
        </div>
        <label class="etiquette">{parPortion ? 'Nombre de portions' : 'Quantité (g ou ml)'}
          <input class="champ" type="text" inputMode="decimal" value={g} onInput={(e) => setG(e.currentTarget.value)} onFocus={(e) => e.currentTarget.select()} />
        </label>
        <div class="row" style="flex-wrap:wrap;gap:6px">
          {parPortion
            ? [['½', 0.5], ['1', 1], ['2', 2], ['3', 3]].map(([t, x]) => <button class="chip" key={t} onClick={() => setG(String(x))}>{t} portion{Number(x) > 1 ? 's' : ''}</button>)
            : <>
              {(a.portions ?? []).map((p) => <button class="chip" key={p.nom} onClick={() => setG(String(p.grammes))}>{p.nom}</button>)}
              {[50, 100, 150, 200].map((x) => <button class="chip" key={x} onClick={() => setG(String(x))}>{x} g</button>)}
            </>}
        </div>
        <div class="grid4 card" style="padding:12px">
          <div><b>{fmt(m.kcal)}</b><div class="muted petit">kcal</div></div>
          <div><b>{fmt(m.proteines, 1)}</b><div class="muted petit">prot.</div></div>
          <div><b>{fmt(m.glucides, 1)}</b><div class="muted petit">gluc.</div></div>
          <div><b>{fmt(m.lipides, 1)}</b><div class="muted petit">lip.</div></div>
        </div>
        {ref && n > 0 ? (
          <div class="card" style="padding:4px 14px 8px">
            <div class="muted petit" style="padding-top:8px">Détail pour {parPortion ? `${fmt(n, 1)} portion${n > 1 ? 's' : ''}` : `${fmt(n)} g`} · % des repères du jour</div>
            <ListeNutriments n={m.n} kcal={obj?.objectifs.kcal ?? 2200} />
          </div>
        ) : (
          <div class="muted petit">{a.source === 'fastfood' ? 'L’enseigne publie les calories et les macros de ce produit, pas le détail des vitamines et minéraux.' : 'Pas de détail des vitamines et minéraux pour ce produit.'}</div>
        )}
        <button class="btn" disabled={!n} onClick={() => valider(n)}>{bouton}</button>
      </div>
    </div>
  );
}

function FeuilleScan({ fermer, lu, manuel }: { fermer: () => void; lu: (code: string) => Promise<'trouve' | 'inconnu' | 'hors-ligne'>; manuel: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const controle = useRef<ControleScan | null>(null);
  const [erreur, setErreur] = useState('');
  const [code, setCode] = useState('');
  const [lecture, setLecture] = useState<{ code: string; etat: 'cherche' | 'inconnu' | 'hors-ligne' } | null>(null);
  const [torche, setTorche] = useState<boolean | null>(null);
  const [relance, setRelance] = useState(0);

  async function traiter(c: string) {
    navigator.vibrate?.(35);
    setLecture({ code: c, etat: 'cherche' });
    const r = await lu(c);
    if (r !== 'trouve') setLecture({ code: c, etat: r });
  }

  useEffect(() => {
    let fini = false;
    setLecture(null);
    demarrerScan(video.current!, (c) => { controle.current?.stop(); traiter(c); })
      .then((ctl) => { if (fini) ctl.stop(); else { controle.current = ctl; setTorche(ctl.torche ? false : null); } })
      .catch((e) => setErreur(e?.name === 'NotAllowedError'
        ? 'Accès à la caméra refusé. Autorise-le dans Réglages › Safari › Caméra (ou dans les réglages du site), ou tape le code ci-dessous.'
        : 'Caméra indisponible. Tape le code ci-dessous.'));
    return () => { fini = true; controle.current?.stop(); controle.current = null; };
  }, [relance]);

  const basculerTorche = async () => {
    if (!controle.current?.torche || torche === null) return;
    await controle.current.torche(!torche).catch(() => {});
    setTorche(!torche);
  };

  return (
    <div class="feuille" onClick={(e) => e.target === e.currentTarget && fermer()}>
      <div role="dialog" aria-label="Scanner un code-barres">
        <div class="between"><h2 style="font-size:18px">Scanner</h2><button class="lien" onClick={fermer}>Fermer</button></div>
        <div class={`viseur${lecture ? ' lu' : ''}`}>
          <video ref={video} class="scan" muted playsInline />
          {!erreur && <div class="cadre" aria-hidden="true"><span /></div>}
          {torche !== null && (
            <button class={`torche${torche ? ' allumee' : ''}`} aria-label={torche ? 'Éteindre la lampe' : 'Allumer la lampe'} aria-pressed={torche} onClick={basculerTorche}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2h8v4l-2 4v11a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V10L8 6zM8 6h8M12 13v2" /></svg>
            </button>
          )}
        </div>
        <div aria-live="polite">
          {erreur ? <div class="erreur">{erreur}</div>
            : !lecture ? <div class="muted petit">Mets le code-barres dans le cadre, à une vingtaine de centimètres : il est lu tout seul.</div>
            : lecture.etat === 'cherche' ? <div class="petit"><b>{lecture.code}</b> · recherche du produit…</div>
            : (
              <div class="col" style="gap:8px">
                <div class="petit"><b>{lecture.code}</b> · {lecture.etat === 'inconnu' ? 'produit absent d’Open Food Facts.' : 'pas de réseau pour trouver le produit.'}</div>
                <div class="row" style="gap:8px">
                  <button class="btn" style="flex:1" onClick={() => manuel(lecture.code)}>Saisir ses valeurs</button>
                  <button class="btn contour" style="flex:1" onClick={() => setRelance(relance + 1)}>Rescanner</button>
                </div>
              </div>
            )}
        </div>
        <div class="row">
          <input class="champ" style="flex:1" inputMode="numeric" placeholder="Ou tape le code" value={code} onInput={(e) => setCode(e.currentTarget.value.replace(/\D/g, ''))}
            onKeyDown={(e) => { if (e.key === 'Enter' && code.length >= 6) { controle.current?.stop(); traiter(code); } }} />
          <button class="rond" disabled={code.length < 6} aria-label="Chercher ce code" onClick={() => { controle.current?.stop(); traiter(code); }}><Icone n="fleche" t={18} /></button>
        </div>
      </div>
    </div>
  );
}


function FeuilleManuelle({ code, fermer, creer }: { code?: string; fermer: () => void; creer: (a: Aliment) => void }) {
  const [f, setF] = useState({ nom: '', marque: '', kcal: '', proteines: '', glucides: '', lipides: '', fibres: '', sucres: '', satures: '', sel: '', portion: '' });
  const num = (s: string) => Number(s.replace(',', '.')) || 0;
  const ok = f.nom.trim() && f.kcal;
  const champ = (k: keyof typeof f, label: string, mode: 'text' | 'decimal' = 'decimal') => (
    <label class="etiquette">{label}
      <input class="champ" style={mode === 'text' ? 'text-align:left' : ''} inputMode={mode} value={f[k]} onInput={(e) => setF({ ...f, [k]: e.currentTarget.value })} />
    </label>
  );
  return (
    <div class="feuille" onClick={(e) => e.target === e.currentTarget && fermer()}>
      <div role="dialog" aria-label="Nouvel aliment">
        <div class="between"><h2 style="font-size:18px">Nouvel aliment</h2><button class="lien" onClick={fermer}>Annuler</button></div>
        {code && <div class="muted petit">Code {code} introuvable dans Open Food Facts : recopie l’étiquette, il sera reconnu au prochain scan.</div>}
        {champ('nom', 'Nom', 'text')}
        {champ('marque', 'Marque (facultatif)', 'text')}
        <div class="muted petit">Valeurs pour 100 g, comme sur l’étiquette</div>
        <div class="grid2">
          {champ('kcal', 'Calories (kcal)')}
          {champ('proteines', 'Protéines (g)')}
          {champ('glucides', 'Glucides (g)')}
          {champ('lipides', 'Lipides (g)')}
          {champ('sucres', 'dont sucres (g)')}
          {champ('satures', 'dont AG saturés (g)')}
          {champ('fibres', 'Fibres (g)')}
          {champ('sel', 'Sel (g)')}
          {champ('portion', 'Une portion (g)')}
        </div>
        <button class="btn" disabled={!ok} onClick={() => creer({
          id: code ?? `perso:${uid()}`, nom: f.nom.trim(), marque: f.marque.trim() || undefined, source: 'perso',
          kcal: num(f.kcal), proteines: num(f.proteines), glucides: num(f.glucides), lipides: num(f.lipides), fibres: num(f.fibres),
          n: f.sucres || f.satures || f.sel ? { ...(f.sucres ? { sucres: num(f.sucres) } : {}), ...(f.satures ? { satures: num(f.satures) } : {}), ...(f.sel ? { sel: num(f.sel) } : {}) } : undefined,
          portions: num(f.portion) ? [{ nom: `1 portion (${num(f.portion)} g)`, grammes: num(f.portion) }] : undefined, maj: Date.now(),
        })}>Continuer</button>
      </div>
    </div>
  );
}
