import { useEffect, useState } from 'preact/hooks';
import { ecrireProfil } from '../lib/db';
import { exporterDonnees, restaurerDonnees } from '../lib/sauvegarde';
import { PROFIL_DEFAUT, objectifsCourants } from '../lib/etat';
import { importerCSVHevy } from '../lib/import';
import { calculerObjectifs } from '../lib/objectifs';
import { LienPerso } from '../ui/LienPerso';
import { partagerForme } from '../lib/partage';
import { noterSauvegarde } from '../lib/sauvegarde';
import { lireNombre } from '../lib/nombre';
import type { Profil as TProfil } from '../lib/types';
import { BarreHaut, THEMES, appliquerTheme, fmt, themeChoisi, useDonnees, type Theme } from '../ui/base';
import { changerFond } from '../lib/fond';
import { LIEN_CREER_CLE, enregistrerJeton, suivreSynchro, synchroPossible, synchroniser, type EtatSynchro } from '../lib/synchro';
import { MODELES_CLAUDE, MODELE_GEMINI_DEFAUT, ecrireReglagesIA, lireReglagesIA, verifierCle, type ReglagesIA } from '../lib/photoIA';


export function Profil() {
  const d = useDonnees(objectifsCourants);
  const [p, setP] = useState<TProfil | null>(null);
  const [theme, setTheme] = useState<Theme>(themeChoisi());
  const [msg, setMsg] = useState('');
  const [partage, setPartage] = useState('');
  useEffect(() => { if (d && !p) setP(d.profil.prenom ? d.profil : { ...PROFIL_DEFAUT, ...d.profil }); }, [d]);
  if (!d || !p) return null;

  const apercu = calculerObjectifs(p, d.poids);
  const modifie = JSON.stringify(p) !== JSON.stringify(d.profil);
  const set = <K extends keyof TProfil>(k: K, v: TProfil[K]) => setP({ ...p, [k]: v });
  const nombre = (k: keyof TProfil, label: string, pas = 1) => (
    <label class="etiquette">{label}
      <input class="champ" inputMode="decimal" step={pas} value={String(p[k])} onChange={(e) => { const n = lireNombre(e.currentTarget.value); if (n === null) e.currentTarget.value = String(p[k]); else { e.currentTarget.value = String(n); set(k, n as never); } }} />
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
    const nom = `forme-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    const f = new File([JSON.stringify(await exporterDonnees())], nom, { type: 'application/json' });
    // Téléphone : feuille de partage (« Enregistrer dans Fichiers »). Ailleurs : téléchargement.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f] }); noterSauvegarde(); setMsg('Sauvegarde faite. Garde bien ce fichier.'); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(f);
    Object.assign(document.createElement('a'), { href: url, download: nom }).click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    noterSauvegarde();
    setMsg('Sauvegarde faite. Garde bien ce fichier.');
  }

  async function restaurer(f: File) {
    try {
      await restaurerDonnees(JSON.parse(await f.text()));
      setMsg('Sauvegarde restaurée (les données les plus récentes ont été gardées).');
      setP(null);
    } catch { setMsg('Fichier de sauvegarde illisible.'); }
  }

  return (
    <>
      <BarreHaut titre="Profil & objectifs" />

      <section class="hero">
        <div class="muted petit">Jour sans sport{modifie ? ' (aperçu)' : ''}</div>
        <div class="gros">{fmt(modifie ? apercu.kcal : d.sansSport.kcal)} <small>kcal</small></div>
        <div class="grid4" style="text-align:left">
          {([['Prot.', 'proteines'], ['Gluc.', 'glucides'], ['Lip.', 'lipides'], ['Fibres', 'fibres']] as const).map(([n, k]) => (
            <div class="pill-macro" key={k}><b>{(modifie ? apercu : d.sansSport)[k]} g</b><span>{n}</span></div>
          ))}
        </div>
        <div class="muted petit">{d.objectifs.sport.kcal > 0
          ? `Aujourd’hui : ${fmt(d.objectifs.kcal)} kcal avec ton sport (+${fmt(d.objectifs.kcal - d.sansSport.kcal)}).`
          : 'Chaque course et chaque séance de muscu ajoute ses calories à l’objectif du jour.'}</div>
      </section>

      <section class="shell">
        <div class="entete"><span>Comment c’est calculé</span></div>
        <div class="inner">{(modifie ? apercu : d.sansSport).explication.map((l, i) => <div class="ligne petit" key={i}>{l}</div>)}</div>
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
        <div class="grid3">{nombre('pasParJour', 'Pas / jour')}{nombre('seancesMuscuParSemaine', 'Muscu visées / sem.')}{nombre('sortiesCourseParSemaine', 'Courses visées / sem.', 0.5)}</div>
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

      <section class="card col">
        <h2>Partager Forme</h2>
        <div class="muted petit">Envoie l’appli à tes proches : chacun a la sienne, vide au départ. Tes données ne partent pas avec le lien.</div>
        <button class="btn petit" onClick={async () => setPartage(await partagerForme())}>Envoyer le lien</button>
        {partage && <div class="petit" role="status">{partage}</div>}
      </section>

      <Synchro />
      <ReglagesPhoto />

      <section class="card col" ref={(x) => { if (x && location.hash.includes('vers=donnees')) { history.replaceState(null, '', '#/profil'); setTimeout(() => x.scrollIntoView({ block: 'center' }), 60); } }}>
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
        {!synchroPossible() && <details><summary class="muted petit" style="cursor:pointer;padding:8px 0">J’ai un lien perso</summary><LienPerso pourSynchro /></details>}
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
      <h2>Estimation photo <span class="muted" style="font-weight:400">(facultatif)</span></h2>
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

/** Widget iPhone : fait avec l'appli Claude, il lit le résumé que la synchro envoie. */
function WidgetIphone({ refuse }: { refuse?: boolean }) {
  return (
    <section class="card col">
      <div class="between"><h2>Widget iPhone</h2><span class={`tag ${refuse ? 'warn' : 'ok'}`}>{refuse ? 'À autoriser' : 'Relié'}</span></div>
      {refuse ? (
        <>
          <div class="muted petit">
            Ta clé GitHub doit pouvoir envoyer tes chiffres au widget. À faire une seule fois :<br />
            1. Ouvre la page ci-dessous, touche <b>Forme synchro</b>, puis <b>Edit</b>.<br />
            2. Dans <b>Permissions</b> › <b>Account</b>, ajoute <b>Gists</b> en <b>Read and write</b>.<br />
            3. Touche <b>Update</b>. La clé reste la même, rien à recoller.
          </div>
          <a class="btn petit" href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">Ouvrir mes clés GitHub</a>
        </>
      ) : (
        <div class="muted petit">Calories restantes, macros, pas et poids, envoyés à chaque changement. Le widget se place depuis l’appli Claude et se met à jour toutes les 15 à 60 minutes. Ce résumé n’est pas chiffré : il est à une adresse secrète, à ne pas partager.</div>
      )}
    </section>
  );
}

function Synchro() {
  const [etat, setEtat] = useState<EtatSynchro>({});
  const [jeton, setJeton] = useState('');
  const [attente, setAttente] = useState(false);
  useEffect(() => suivreSynchro(setEtat), []);
  if (!synchroPossible()) return null; // synchro : seulement avec un lien perso
  const il = etat.derniere ? Math.round((Date.now() - etat.derniere) / 60000) : null;
  async function lancer(f: () => Promise<void>) { setAttente(true); try { await f(); } finally { setAttente(false); } }

  return (
    <>
    <section class="card col">
      <div class="between"><h2>Synchronisation</h2>{etat.jeton && <span class={`tag ${etat.erreur ? 'warn' : 'ok'}`}>{etat.erreur ? 'En pause' : 'Active'}</span>}</div>
      {etat.jeton ? (
        <>
          <div class="muted petit">
            Tes données passent toutes seules entre l’iPhone et le Mac, chiffrées avant de quitter l’appareil (GitHub ne voit que des octets illisibles).
            {' '}{il === null ? 'Pas encore synchronisé.' : il < 1 ? 'Synchronisé à l’instant.' : `Dernière synchro il y a ${il} min.`}
          </div>
          {etat.erreur && <div class="petit" role="status">{etat.erreur}</div>}
          <div class="grid2">
            <button class="btn petit" disabled={attente} onClick={() => lancer(synchroniser)}>{attente ? 'Synchro…' : 'Synchroniser'}</button>
            <button class="btn contour petit" onClick={() => confirm('Retirer la clé GitHub de cet appareil ? La synchro s’arrêtera ici.') && enregistrerJeton(undefined)}>Retirer la clé</button>
          </div>
        </>
      ) : (
        <>
          <div class="muted petit">Pour retrouver les mêmes données sur l’iPhone et le Mac. À faire une seule fois par appareil :</div>
          <div class="muted petit">
            1. Ouvre la page GitHub ci-dessous, choisis <b>« Only select repositories »</b> › <b>forme-donnees</b>, puis <b>Generate token</b>.<br />
            2. Copie la clé et colle-la ici.
          </div>
          <a class="btn contour petit" href={LIEN_CREER_CLE} target="_blank" rel="noopener">Créer la clé sur GitHub</a>
          <input class="champ" style="text-align:left;font-weight:400" type="password" autoComplete="off" spellcheck={false}
            placeholder="github_pat_…" aria-label="Clé GitHub" value={jeton} onInput={(e) => setJeton(e.currentTarget.value)} />
          <button class="btn petit" disabled={!jeton.trim() || attente} onClick={() => lancer(async () => { await enregistrerJeton(jeton); setJeton(''); })}>
            {attente ? 'Connexion…' : 'Activer la synchro'}
          </button>
          {etat.erreur && <div class="petit" role="status">{etat.erreur}</div>}
          <div class="muted petit">La clé reste sur cet appareil. Elle ne sert qu’à ce dépôt privé et au résumé du widget.</div>
        </>
      )}
    </section>
    {etat.jeton && etat.derniere && <WidgetIphone refuse={etat.widgetRefuse} />}
    </>
  );
}
