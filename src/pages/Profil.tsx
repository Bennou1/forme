import { useEffect, useState } from 'preact/hooks';
import { db, ecrireProfil, signaler } from '../lib/db';
import { PROFIL_DEFAUT, objectifsCourants } from '../lib/etat';
import { importerCSVHevy } from '../lib/import';
import { calculerObjectifs } from '../lib/objectifs';
import type { Profil as TProfil } from '../lib/types';
import { BarreHaut, THEMES, appliquerTheme, fmt, themeChoisi, useDonnees, type Theme } from '../ui/base';
import { changerFond } from '../lib/fond';
import { CLE_REGLAGES, MODELES_CLAUDE, MODELE_GEMINI_DEFAUT, ecrireReglagesIA, lireReglagesIA, verifierCle, type ReglagesIA } from '../lib/photoIA';

const enTexte = (b: Blob) => new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.readAsDataURL(b); });

export function Profil() {
  const d = useDonnees(objectifsCourants);
  const [p, setP] = useState<TProfil | null>(null);
  const [theme, setTheme] = useState<Theme>(themeChoisi());
  const [msg, setMsg] = useState('');
  useEffect(() => { if (d && !p) setP(d.profil.prenom ? d.profil : { ...PROFIL_DEFAUT, ...d.profil }); }, [d]);
  if (!d || !p) return null;

  const apercu = calculerObjectifs(p, d.poids);
  const modifie = JSON.stringify(p) !== JSON.stringify(d.profil);
  const set = <K extends keyof TProfil>(k: K, v: TProfil[K]) => setP({ ...p, [k]: v });
  const nombre = (k: keyof TProfil, label: string, pas = 1) => (
    <label class="etiquette">{label}
      <input class="champ" inputMode="decimal" step={pas} value={String(p[k])} onChange={(e) => set(k, Number(e.currentTarget.value.replace(',', '.')) as never)} />
    </label>
  );
  const choix = <K extends keyof TProfil>(k: K, options: [TProfil[K], string][]) => (
    <div class="row" style="gap:6px;flex-wrap:wrap">
      {options.map(([v, n]) => <button key={String(v)} class={`chip${p[k] === v ? ' actif' : ''}`} onClick={() => set(k, v)}>{n}</button>)}
    </div>
  );

  async function importer(f: File) {
    setMsg('Import en cours…');
    try {
      const r = await importerCSVHevy(await f.text());
      setMsg(`${r.lues} séances lues, ${r.ajoutees} ajoutées (les autres étaient déjà là).`);
    } catch (e) { setMsg((e as Error).message); }
  }

  async function exporter() {
    const base = await db();
    const data = {
      version: 1, exporteLe: new Date().toISOString(),
      kv: Object.fromEntries(await Promise.all((await base.getAllKeys('kv')).map(async (k) => [k, await base.get('kv', k)]))),
      aliments: await base.getAll('aliments'), entrees: await base.getAll('entrees'), seances: await base.getAll('seances'),
      routines: await base.getAll('routines'), pesees: await base.getAll('pesees'),
      // Les photos de recettes sont converties en texte pour tenir dans le fichier.
      recettes: await Promise.all((await base.getAll('recettes')).map(async (r) => ({ ...r, photo: r.photo ? await enTexte(r.photo) : undefined }))),
    };
    delete (data.kv as Record<string, unknown>).fond;
    delete (data.kv as Record<string, unknown>)[CLE_REGLAGES]; // la clé API ne sort jamais de l'appareil
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `forme-sauvegarde-${new Date().toISOString().slice(0, 10)}.json` });
    a.click();
    URL.revokeObjectURL(url);
  }

  async function restaurer(f: File) {
    try {
      const data = JSON.parse(await f.text());
      const base = await db();
      for (const [k, v] of Object.entries(data.kv ?? {})) if (k !== CLE_REGLAGES) await base.put('kv', v, k);
      for (const r of data.recettes ?? []) {
        const exist = await base.get('recettes', r.id);
        if (!exist || exist.maj <= r.maj) await base.put('recettes', { ...r, photo: r.photo ? await (await fetch(r.photo)).blob() : undefined });
      }
      for (const store of ['aliments', 'entrees', 'seances', 'routines', 'pesees'] as const) {
        for (const x of data[store] ?? []) {
          const cle = store === 'pesees' ? x.date : x.id;
          const exist = await base.get(store, cle);
          if (!exist || (exist.maj ?? 0) <= (x.maj ?? 0)) await base.put(store, x);
        }
      }
      signaler();
      setMsg('Sauvegarde restaurée (les données les plus récentes ont été gardées).');
      setP(null);
    } catch { setMsg('Fichier de sauvegarde illisible.'); }
  }

  return (
    <>
      <BarreHaut titre="Profil & objectifs" />

      <section class="hero">
        <div class="muted petit">Tes objectifs par jour{modifie ? ' (aperçu)' : ''}</div>
        <div class="gros">{fmt(modifie ? apercu.kcal : d.objectifs.kcal)} <small>kcal</small></div>
        <div class="grid4" style="text-align:left">
          {([['Prot.', 'proteines'], ['Gluc.', 'glucides'], ['Lip.', 'lipides'], ['Fibres', 'fibres']] as const).map(([n, k]) => (
            <div class="pill-macro" key={k}><b>{(modifie ? apercu : d.objectifs)[k]} g</b><span>{n}</span></div>
          ))}
        </div>
      </section>

      <section class="shell">
        <div class="entete"><span>Comment c’est calculé</span></div>
        <div class="inner">{(modifie ? apercu : d.objectifs).explication.map((l, i) => <div class="ligne petit" key={i}>{l}</div>)}</div>
      </section>

      <section class="card col">
        <h2>Toi</h2>
        <label class="etiquette">Prénom
          <input class="champ" style="text-align:left" value={p.prenom} onInput={(e) => set('prenom', e.currentTarget.value)} />
        </label>
        {choix('sexe', [['homme', 'Homme'], ['femme', 'Femme']])}
        <div class="grid3">{nombre('age', 'Âge')}{nombre('tailleCm', 'Taille (cm)')}{nombre('masseGrassePct', 'Masse grasse %')}</div>
        <div class="muted petit">La masse grasse est une estimation : 20–25 % si tu ne vois pas encore le haut des abdos. Elle n’influence qu’une partie du calcul.</div>
      </section>

      <section class="card col">
        <h2>Activité</h2>
        <div class="grid3">{nombre('pasParJour', 'Pas / jour')}{nombre('seancesMuscuParSemaine', 'Muscu / sem.')}{nombre('sortiesCourseParSemaine', 'Course / sem.', 0.5)}</div>
        {choix('journeeAssise', [[true, 'Journée plutôt assise'], [false, 'Journée active']])}
      </section>

      <section class="card col">
        <h2>Objectif</h2>
        {choix('objectif', [['seche', 'Sèche'], ['maintien', 'Maintien'], ['masse', 'Prise de muscle']])}
        {p.objectif === 'seche' && choix('rythme', [['doux', 'Doux · 0,5 %/sem'], ['moyen', 'Moyen · 0,75 %'], ['rapide', 'Rapide · 1 %']])}
      </section>

      {modifie && <button class="btn" onClick={async () => { await ecrireProfil(p); setMsg('Profil enregistré.'); }}>Enregistrer le profil</button>}

      <section class="card col">
        <h2>Apparence</h2>
        <div class="row" style="gap:6px">
          {THEMES.map(([t, n]) => (
            <button key={t} class={`chip${theme === t ? ' actif' : ''}`} onClick={() => { setTheme(t); localStorage.setItem('theme', t); appliquerTheme(t); }}>{n}</button>
          ))}
        </div>
        <label class="btn contour petit" style="cursor:pointer">Changer la photo de fond
          <input type="file" accept="image/*" class="sr" onChange={async (e) => { const f = e.currentTarget.files?.[0]; if (f) { await changerFond(f); setMsg('Photo de fond changée.'); } }} />
        </label>
        <div class="muted petit">La photo reste sur cet appareil. Prends l’originale en pleine résolution pour un fond net.</div>
      </section>

      <ReglagesPhoto />

      <section class="card col">
        <h2>Données</h2>
        <div class="muted petit">Tout est stocké sur cet appareil, rien n’est envoyé ailleurs, sauf la recherche d’aliments sur Open Food Facts et, quand tu l’utilises, la photo du plat envoyée au service choisi.</div>
        <div class="muted petit">Sources : table Ciqual 2025 (Anses, Licence Ouverte Etalab), Open Food Facts (ODbL), valeurs publiées par les enseignes de restauration rapide.</div>
        <label class="btn contour petit" style="cursor:pointer">Importer l’historique Hevy (CSV)
          <input type="file" accept=".csv,text/csv" class="sr" onChange={(e) => e.currentTarget.files?.[0] && importer(e.currentTarget.files[0])} />
        </label>
        <div class="muted petit">Dans Hevy : Profil › Réglages › Exporter les données › Exporter les séances.</div>
        <button class="btn contour petit" onClick={exporter}>Exporter une sauvegarde</button>
        <label class="btn contour petit" style="cursor:pointer">Restaurer une sauvegarde
          <input type="file" accept=".json,application/json" class="sr" onChange={(e) => e.currentTarget.files?.[0] && restaurer(e.currentTarget.files[0])} />
        </label>
        {msg && <div class="petit" role="status">{msg}</div>}
      </section>
    </>
  );
}

/** Estimation des plats en photo : service choisi, clé API (saisie par toi, gardée sur l'appareil) et modèle. */
function ReglagesPhoto() {
  const enregistre = useDonnees(lireReglagesIA);
  const [r, setR] = useState<ReglagesIA | null>(null);
  const [modeles, setModeles] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [verif, setVerif] = useState(false);
  useEffect(() => { if (enregistre && !r) setR(enregistre); }, [enregistre]);
  if (!r || !enregistre) return null;

  const claude = r.fournisseur === 'claude';
  const cle = (claude ? r.cleClaude : r.cleGemini) ?? '';
  const modifie = JSON.stringify(r) !== JSON.stringify(enregistre);
  const set = (x: Partial<ReglagesIA>) => { setR({ ...r, ...x }); setMsg(''); };

  async function verifier() {
    setVerif(true); setMsg('');
    try {
      const liste = await verifierCle(r!.fournisseur, cle.trim());
      if (claude) setMsg('Clé valide.');
      else {
        setModeles(liste);
        const choisi = liste.includes(r!.modeleGemini ?? '') ? r!.modeleGemini : liste[0];
        if (choisi && choisi !== r!.modeleGemini) setR({ ...r!, modeleGemini: choisi });
        setMsg(liste.length ? `Clé valide · ${liste.length} modèles Flash disponibles.` : 'Clé valide, mais aucun modèle Flash trouvé.');
      }
    } catch (e) { setMsg((e as Error).message); }
    setVerif(false);
  }

  const modelesGemini = modeles.length ? modeles : [r.modeleGemini || MODELE_GEMINI_DEFAUT];
  return (
    <section class="card col">
      <h2>Estimation photo</h2>
      <div class="muted petit">Prends ton assiette en photo : l’IA estime les aliments et les grammes, tu corriges avant d’ajouter.</div>
      <div class="row" style="gap:6px">
        <button class={`chip${!claude ? ' actif' : ''}`} aria-pressed={!claude} onClick={() => { set({ fournisseur: 'gemini' }); setModeles([]); }}>Gemini · gratuit</button>
        <button class={`chip${claude ? ' actif' : ''}`} aria-pressed={claude} onClick={() => { set({ fournisseur: 'claude' }); setModeles([]); }}>Claude · payant</button>
      </div>
      <label class="etiquette">Clé API {claude ? 'Claude' : 'Gemini'}
        <input class="champ" style="text-align:left;font-weight:400" type="password" autoComplete="off" spellcheck={false}
          placeholder={claude ? 'sk-ant-…' : 'AIza…'} value={cle}
          onInput={(e) => set(claude ? { cleClaude: e.currentTarget.value.trim() } : { cleGemini: e.currentTarget.value.trim() })} />
      </label>
      <div class="muted petit">
        {claude
          ? 'Crée la clé dans la console Claude (platform.claude.com › API keys). Chaque photo est facturée sur ton crédit prépayé Anthropic.'
          : 'Crée une clé gratuite sur aistudio.google.com › Get API key. Avec l’offre gratuite, Google peut utiliser les photos envoyées pour améliorer ses produits.'}
        {' '}La clé reste sur cet appareil, n’est jamais exportée et n’est envoyée qu’à {claude ? 'Anthropic' : 'Google'}.
      </div>
      <label class="etiquette">Modèle
        {claude ? (
          <select class="champ" value={r.modeleClaude || MODELES_CLAUDE[0][0]} onChange={(e) => set({ modeleClaude: e.currentTarget.value })}>
            {MODELES_CLAUDE.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
          </select>
        ) : (
          <select class="champ" value={r.modeleGemini || MODELE_GEMINI_DEFAUT} onChange={(e) => set({ modeleGemini: e.currentTarget.value })}>
            {modelesGemini.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        )}
      </label>
      <div class="grid2">
        <button class="btn contour petit" disabled={!cle || verif} onClick={verifier}>{verif ? 'Vérification…' : 'Vérifier la clé'}</button>
        <button class="btn petit" disabled={!modifie} onClick={async () => { await ecrireReglagesIA(r); setMsg('Réglages enregistrés.'); }}>Enregistrer</button>
      </div>
      {cle && <button class="lien petit" style="align-self:flex-start" onClick={() => set(claude ? { cleClaude: undefined } : { cleGemini: undefined })}>Effacer la clé {claude ? 'Claude' : 'Gemini'}</button>}
      {msg && <div class="petit" role="status">{msg}</div>}
    </section>
  );
}
