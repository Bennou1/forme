// Photo d'un plat → estimation des aliments et des grammes par l'IA choisie dans Profil, à corriger avant d'ajouter.
import { useEffect, useState } from 'preact/hooks';
import { ajouterEntree, garderAliment, jour, uid } from '../lib/db';
import { chargerCiqual, chercherDans, pour } from '../lib/aliments';
import { reduireImage } from '../lib/fond';
import { estimerPlat, lireReglagesIA, type AlimentEstime } from '../lib/photoIA';
import { REPAS, type Aliment, type Repas } from '../lib/types';
import { BarreHaut, Icone, MACROS, aller, fmt, useDonnees } from '../ui/base';
import { RechercheAliment } from './AjoutAliment';

interface Ligne { cle: string; a: Aliment; quantite: number; estime?: AlimentEstime }

/** Valeurs Ciqual quand l'aliment est retrouvé avec des calories cohérentes, sinon les valeurs de l'IA. */
function versAliment(x: AlimentEstime, ciqual: Aliment[]): Aliment {
  const proche = chercherDans(ciqual, x.recherche || x.nom, 5).find((c) => Math.abs(c.kcal - x.kcal) <= Math.max(60, x.kcal * 0.35));
  if (proche) return proche;
  return { id: `photo:${uid()}`, nom: x.nom, source: 'photo', kcal: x.kcal, proteines: x.proteines, glucides: x.glucides, lipides: x.lipides, fibres: x.fibres, maj: Date.now() };
}

export function PhotoPlat({ repas, date }: { repas: string; date?: string }) {
  const reglages = useDonnees(lireReglagesIA);
  const jourCible = date ?? jour();
  const [repasChoisi, setRepas] = useState<Repas>(((REPAS.find((x) => x.id === repas) ?? REPAS[1]).id) as Repas);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [apercu, setApercu] = useState('');
  const [detail, setDetail] = useState('');
  const [etat, setEtat] = useState<'' | 'analyse' | 'ajout'>('');
  const [erreur, setErreur] = useState('');
  const [plat, setPlat] = useState('');
  const [remarque, setRemarque] = useState('');
  const [lignes, setLignes] = useState<Ligne[] | null>(null);
  const [cherche, setCherche] = useState<{ index: number | null; texte: string; grammes?: number } | null>(null);

  useEffect(() => () => { if (apercu) URL.revokeObjectURL(apercu); }, [apercu]);

  if (!reglages) return null;
  const fournisseur = reglages.fournisseur === 'claude' ? 'Claude' : 'Gemini';
  const cle = reglages.fournisseur === 'claude' ? reglages.cleClaude : reglages.cleGemini;

  async function analyser(p: Blob) {
    setEtat('analyse'); setErreur(''); setLignes(null);
    try {
      const [est, ciqual] = await Promise.all([estimerPlat(p, detail), chargerCiqual().catch(() => [] as Aliment[])]);
      setPlat(est.plat); setRemarque(est.remarque);
      setLignes(est.aliments.map((x) => ({ cle: uid(), a: versAliment(x, ciqual), quantite: x.grammes, estime: x })));
    } catch (e) {
      setErreur((e as Error).message || 'Estimation impossible.');
    } finally { setEtat(''); }
  }

  async function choisirPhoto(f?: File) {
    if (!f) return;
    let p: Blob;
    try { p = await reduireImage(f, 1280); } catch { setErreur('Cette photo ne peut pas être lue. Réessaie avec une autre (JPEG ou PNG).'); return; }
    setPhoto(p);
    setApercu(URL.createObjectURL(p));
    analyser(p);
  }

  const maj = (i: number, l: Partial<Ligne> | null) => setLignes((ls) => ls && (l ? ls.map((x, n) => (n === i ? { ...x, ...l } : x)) : ls.filter((_, n) => n !== i)));
  const totaux = (lignes ?? []).reduce((t, l) => {
    const v = pour(l.a, l.quantite);
    return { kcal: t.kcal + v.kcal, proteines: t.proteines + v.proteines, glucides: t.glucides + v.glucides, lipides: t.lipides + v.lipides, fibres: t.fibres + v.fibres };
  }, { kcal: 0, proteines: 0, glucides: 0, lipides: 0, fibres: 0 });
  const nomRepas = REPAS.find((x) => x.id === repasChoisi)?.nom ?? 'repas';

  async function ajouter() {
    if (!lignes?.length) return;
    setEtat('ajout');
    for (const l of lignes) {
      if (l.quantite <= 0) continue;
      if (l.a.source !== 'photo') await garderAliment(l.a);
      await ajouterEntree({
        date: jourCible, repas: repasChoisi, alimentId: l.a.id, unite: l.a.unite, grammes: l.quantite,
        nom: l.a.marque && (l.a.source === 'openfoodfacts' || l.a.source === 'fastfood') ? `${l.a.nom} · ${l.a.marque}` : l.a.nom,
        ...pour(l.a, l.quantite),
      });
    }
    aller(`/nutrition?date=${jourCible}`);
  }

  const boutonsPhoto = (principal: boolean) => (
    <div class="grid2">
      <label class={`btn${principal ? '' : ' contour'} petit`} style="cursor:pointer"><Icone n="photo" t={18} />Appareil photo
        <input type="file" accept="image/*" capture="environment" class="sr" onChange={(e) => choisirPhoto(e.currentTarget.files?.[0])} />
      </label>
      <label class="btn contour petit" style="cursor:pointer">Galerie
        <input type="file" accept="image/*" class="sr" onChange={(e) => choisirPhoto(e.currentTarget.files?.[0])} />
      </label>
    </div>
  );

  return (
    <>
      <BarreHaut titre="Photo du plat" secours="/nutrition" />

      {!cle ? (
        <section class="card col">
          <h2>Une clé est nécessaire</h2>
          <div class="muted petit">L’estimation passe par {fournisseur}. Colle ta clé API dans Profil › Estimation photo (elle reste sur cet appareil).</div>
          <button class="btn" onClick={() => aller('/profil')}>Ouvrir Profil</button>
        </section>
      ) : !photo ? (
        <section class="card col">
          <h2>Prends ton assiette en photo</h2>
          <div class="muted petit">Vue de dessus ou de trois quarts, toute l’assiette dans le cadre, avec les couverts si possible : ils servent de repère de taille.</div>
          <label class="etiquette">Un détail à savoir ? (facultatif)
            <input class="champ" style="text-align:left;font-weight:400" placeholder="Ex. 80 g de riz cru, sauce maison à la crème" value={detail} onInput={(e) => setDetail(e.currentTarget.value)} />
          </label>
          {boutonsPhoto(true)}
          {erreur && <div class="erreur" role="alert">{erreur}</div>}
          <div class="muted petit">La photo est envoyée à {fournisseur} pour l’analyse{reglages.fournisseur === 'gemini' ? ' (offre gratuite : Google peut utiliser les photos pour améliorer ses produits)' : ''}. Tu corriges tout avant d’ajouter.</div>
        </section>
      ) : (
        <>
          <img class="photo" src={apercu} alt="Ton plat" style="height:220px" />
          {etat === 'analyse' && <section class="card col" role="status"><div class="vide" style="padding:12px">Analyse par {fournisseur}… 10 à 40 secondes.</div></section>}
          {erreur && (
            <section class="card col">
              <div class="erreur" role="alert">{erreur}</div>
              <button class="btn contour petit" onClick={() => analyser(photo)}>Réessayer</button>
            </section>
          )}
        </>
      )}

      {lignes && (
        <>
          <section class="hero">
            <div class="muted petit">{plat} · estimation à vérifier</div>
            <div class="gros">{fmt(totaux.kcal)} <small>kcal</small></div>
            <div class="grid4" style="text-align:left">
              {MACROS.map((x) => <div class="pill-macro" key={x.cle} style={{ '--c': x.couleur }}><b>{fmt(totaux[x.cle])} g</b><i class="puce" /><span>{x.nom}</span></div>)}
            </div>
            {remarque && <div class="muted petit">{remarque}</div>}
          </section>

          <section class="shell">
            <div class="entete"><span>Ce que je vois</span><span class="petit">corrige les grammes</span></div>
            <div class="inner">
              {lignes.map((l, i) => {
                const portion = l.a.unite === 'portion';
                const v = pour(l.a, l.quantite);
                const titre = l.estime && l.a.source !== 'openfoodfacts' && l.a.source !== 'fastfood' ? l.estime.nom : l.a.nom;
                const origine = l.a.source === 'photo' ? 'valeurs estimées' : l.a.source === 'ciqual' ? (titre === l.a.nom ? 'Ciqual' : `Ciqual : ${l.a.nom}`) : l.a.marque ?? 'ta recherche';
                return (
                  <div class="ligne" key={l.cle} style="flex-wrap:wrap">
                    <span style="min-width:0;flex:1 1 140px">
                      <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600">{titre}</span>
                      <span class="muted petit" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                        {fmt(v.kcal)} kcal · {fmt(v.proteines, 1)} g prot. · {origine}
                      </span>
                      {l.estime?.confiance === 'basse' && <span class="petit" style="color:var(--bad-fg)">Pas sûr : vérifie</span>}
                    </span>
                    <span class="row" style="gap:4px;flex:none">
                      <button class="retour" style="width:32px" aria-label={`Moins de ${l.a.nom}`} onClick={() => maj(i, { quantite: Math.max(0, l.quantite - (portion ? 0.5 : 10)) })}>−</button>
                      <input class="champ" style="width:64px;height:38px;padding:0 4px" inputMode="decimal" aria-label={`${portion ? 'Portions' : 'Grammes'} de ${l.a.nom}`} value={l.quantite}
                        onChange={(e) => maj(i, { quantite: Math.max(0, Number(e.currentTarget.value.replace(',', '.')) || 0) })} />
                      <button class="retour" style="width:32px" aria-label={`Plus de ${l.a.nom}`} onClick={() => maj(i, { quantite: l.quantite + (portion ? 0.5 : 10) })}>+</button>
                      <span class="muted petit" style="width:14px">{portion ? 'p.' : 'g'}</span>
                      <button class="retour" style="width:32px" aria-label={`Remplacer ${l.a.nom}`} onClick={() => setCherche({ index: i, texte: l.estime?.recherche ?? l.a.nom, grammes: portion ? undefined : l.quantite })}><Icone n="loupe" t={16} /></button>
                      <button class="retour" style="width:32px" aria-label={`Retirer ${l.a.nom}`} onClick={() => maj(i, null)}><Icone n="poubelle" t={16} /></button>
                    </span>
                  </div>
                );
              })}
              {!lignes.length && <div class="vide">{remarque || 'Aucun aliment reconnu.'} Ajoute-les à la main ou reprends une photo.</div>}
            </div>
          </section>
          <button class="btn contour petit" onClick={() => setCherche({ index: null, texte: '' })}><Icone n="plus" t={16} e={2.2} />Ajouter un aliment oublié</button>

          <section class="card col">
            <label class="etiquette">Un détail pour affiner ?
              <input class="champ" style="text-align:left;font-weight:400" placeholder="Ex. c’est du riz complet, pas de sauce" value={detail} onInput={(e) => setDetail(e.currentTarget.value)} />
            </label>
            <div class="grid2">
              <button class="btn contour petit" disabled={etat !== '' || !photo} onClick={() => photo && analyser(photo)}>Relancer</button>
              <label class="btn contour petit" style="cursor:pointer">Autre photo
                <input type="file" accept="image/*" capture="environment" class="sr" onChange={(e) => choisirPhoto(e.currentTarget.files?.[0])} />
              </label>
            </div>
          </section>

          <div class="row" style="gap:6px;flex-wrap:wrap">
            {REPAS.map((x) => <button key={x.id} class={`chip${repasChoisi === x.id ? ' actif' : ''}`} onClick={() => setRepas(x.id as Repas)}>{x.nom}</button>)}
          </div>
          <button class="btn" disabled={etat !== '' || !lignes.some((l) => l.quantite > 0)} onClick={ajouter}>
            {etat === 'ajout' ? 'Ajout…' : `Ajouter au ${nomRepas.toLowerCase()} · ${fmt(totaux.kcal)} kcal`}
          </button>
        </>
      )}

      {cherche && (
        <div class="feuille" onClick={(e) => e.target === e.currentTarget && setCherche(null)}>
          <div role="dialog" aria-label={cherche.index === null ? 'Ajouter un aliment' : 'Remplacer l’aliment'} style="min-height:80dvh">
            <div class="between"><h2 style="font-size:18px">{cherche.index === null ? 'Ajouter un aliment' : 'Remplacer par'}</h2><button class="lien" onClick={() => setCherche(null)}>Fermer</button></div>
            <RechercheAliment initial={cherche.texte} grammes={cherche.grammes} bouton={cherche.index === null ? 'Ajouter au plat' : 'Remplacer'} valider={(a, q) => {
              if (cherche.index === null) setLignes((ls) => [...(ls ?? []), { cle: uid(), a, quantite: q }]);
              else maj(cherche.index, { a, quantite: q, estime: undefined });
              setCherche(null);
            }} />
          </div>
        </div>
      )}
    </>
  );
}
