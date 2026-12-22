// Pas du jour, de la semaine et moyenne : relus toutes les 5 minutes (Garmin les envoie plusieurs fois par jour), ou saisis à la main.
import { useState } from 'preact/hooks';
import { jour } from '../lib/db';
import { decaler, objectifsCourants } from '../lib/etat';
import { LIEN_INTERVALS, importerPas, lireMontre } from '../lib/montre';
import { causePas, kcalPas, kmPas, lirePasMontre, pasParDate, saisirPas, type CausePas } from '../lib/pas';
import { BarreHaut, fmt, pct, useDonnees } from '../ui/base';

export const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// Libellés du site en français, tel qu'il s'affiche sur l'iPhone de Ben (en anglais : « Download wellness data », « Steps », « Download Old Data »)
const DANS_INTERVALS = 'Dans intervals.icu, onglet Connexions (en bas), cadre Garmin Connect';
const APRES = 'Synchronise ta montre dans l’appli Garmin Connect, attends quelques minutes, puis reviens ici et touche Actualiser. (Pour les anciens jours : active aussi « Données historiques » chez Garmin, puis touche « Téléch. d’anciennes données » dans intervals.icu.)';
const GARMIN_CONNECT = 'Sur connect.garmin.com, page « Informations sur le compte », rubrique Intervals.icu : active « Statistiques de santé quotidiennes ».';

/** Ce qui bloque, et quoi toucher, dans l'ordre. */
const AIDE: Partial<Record<CausePas, { titre: string; etapes: string[] }>> = {
  'garmin-non-relie': { titre: 'intervals.icu n’a pas accès aux données de santé de ta Garmin.', etapes: [`${DANS_INTERVALS} : reconnecte Garmin et accepte toutes les autorisations.`, `${DANS_INTERVALS} : coche « Télécharger les données de santé », puis « Pas ».`, APRES] },
  'bien-etre-coupe': { titre: 'La case qui laisse passer les pas est décochée dans intervals.icu.', etapes: [`${DANS_INTERVALS} : coche « Télécharger les données de santé ». Dans la liste en dessous, vérifie que « Pas » est choisi.`, GARMIN_CONNECT, APRES] },
  'pas-decoches': { titre: 'intervals.icu reçoit tes données de santé, mais les pas ne sont pas cochés.', etapes: [`${DANS_INTERVALS} : ajoute « Pas » à la liste sous « Télécharger les données de santé ».`, APRES] },
  'sans-pas': { titre: 'intervals.icu répond, mais n’a aucun pas pour toi.', etapes: [GARMIN_CONNECT, `${DANS_INTERVALS} : vérifie que « Télécharger les données de santé » est coché, avec « Pas » dans la liste.`, APRES, 'Toujours rien demain ? Déconnecte puis reconnecte Garmin dans intervals.icu.'] },
};
const jourLong = (x: string) => new Date(`${x}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

export function Pas() {
  const d = useDonnees(async () => {
    const [jours, etat, montre, obj] = await Promise.all([pasParDate(), lirePasMontre(), lireMontre(), objectifsCourants()]);
    return { jours, etat, connectee: !!montre?.cle, poids: obj.poids, habituel: obj.profil.pasParJour };
  });
  const [saisie, setSaisie] = useState('');
  const [attente, setAttente] = useState(false);
  if (!d) return null;
  const { jours, etat, connectee, poids, habituel } = d;
  const auj = jour();
  const pas = jours[auj];
  const { cause, dernier } = causePas(etat, auj);
  const aide = AIDE[cause];
  const semaine = Array.from({ length: 7 }, (_, i) => decaler(auj, i - 6));
  const max = Math.max(1, habituel, ...semaine.map((x) => jours[x] ?? 0));
  // Moyenne sur les jours terminés : aujourd'hui, encore en cours, la ferait baisser
  const passes = Array.from({ length: 30 }, (_, i) => jours[decaler(auj, -i - 1)]).filter((x) => x !== undefined);
  const moyenne = passes.length ? passes.reduce((a, x) => a + x, 0) / passes.length : null;

  async function enregistrer() {
    const n = Number(saisie.replace(/\s/g, ''));
    if (saisie.trim() && n >= 0 && n <= 100000) { await saisirPas(auj, n); setSaisie(''); }
  }
  async function actualiser() { setAttente(true); await importerPas(); setAttente(false); }

  return (
    <>
      <BarreHaut titre="Pas" />
      <section class="hero">
        <div>
          <div class="muted petit">Aujourd’hui</div>
          <div class="gros">{pas !== undefined ? fmt(pas) : '–'} <small>pas</small></div>
        </div>
        <div class="jauge kcal"><div style={{ width: pct(pas ?? 0, habituel) }} /></div>
        <div class="muted petit">
          {pas !== undefined ? `≈ ${fmt(kmPas(pas), 1)} km · ≈ ${fmt(kcalPas(pas, poids))} kcal · ` : ''}d’habitude {fmt(habituel)} par jour
        </div>
      </section>

      <section class="card col">
        <div class="between"><h2>7 derniers jours</h2><span class="muted petit">{moyenne !== null ? `moyenne ${fmt(moyenne)} sur ${passes.length} j` : ''}</span></div>
        <div style="display:flex;align-items:flex-end;gap:6px;height:120px">
          {semaine.map((x) => (
            <div key={x} style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%;justify-content:flex-end">
              <span class="muted" style="font-size:10px;white-space:nowrap">{jours[x] !== undefined ? fmt(jours[x]) : '–'}</span>
              <div style={{ width: '100%', height: `${Math.max(3, ((jours[x] ?? 0) / max) * 75)}%`, borderRadius: '6px', background: x === auj ? 'var(--c-kcal)' : 'var(--line)' }} />
              <span class="muted" style="font-size:11px">{new Date(`${x}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short' })}</span>
            </div>
          ))}
        </div>
      </section>

      {connectee ? (
        <section class="card col" style="gap:8px">
          <div class="between">
            <div class="carte-titre" style="margin:0;gap:8px">Montre Garmin<span class={`tag${cause === 'recus' ? '' : ' neutre'}`}>{etat?.erreur ? 'Souci' : aide ? 'Réglage à faire' : cause === 'retard' ? 'En attente' : 'Connectée'}</span></div>
            <button class="lien petit" disabled={attente} onClick={actualiser}>{attente ? 'Lecture…' : 'Actualiser'}</button>
          </div>
          {etat?.erreur && <div class="petit" style="color:var(--bad-fg)">{etat.erreur}</div>}
          <div class="muted petit">
            {etat?.verifieLe ? `Dernière vérification à ${heure(etat.verifieLe)}` : 'Pas encore vérifié'}{etat?.envoyeLe ? ` · données du jour reçues à ${heure(etat.envoyeLe)}` : ''}. L’appli vérifie toutes les 5 minutes quand elle est ouverte.
          </div>
          {aide ? (
            <div class="inner col" style="gap:8px;padding:12px 14px">
              <b class="petit">{aide.titre}</b>
              {aide.etapes.map((x, i) => <div class="petit" key={i}><b>{i + 1}.</b> {x}</div>)}
              <a class="btn contour petit" href={`${LIEN_INTERVALS}/connections`} target="_blank" rel="noopener">Ouvrir les réglages intervals.icu</a>
            </div>
          ) : (
            <div class="muted petit">
              {cause === 'retard' && dernier ? `Derniers pas reçus : ${jourLong(dernier)}. ` : ''}
              C’est Garmin qui décide quand il envoie tes pas, plusieurs fois par jour et pas en continu. Pour l’aider, ouvre Garmin Connect et laisse la montre se synchroniser.
            </div>
          )}
        </section>
      ) : (
        <section class="card col" style="gap:8px">
          <div class="carte-titre" style="margin:0">Pas automatiques</div>
          <div class="muted petit">Connecte ta montre Garmin une fois : tes pas et tes courses arrivent ensuite tout seuls.</div>
          <a class="btn contour" href="#/muscu?vue=course">Connecter ma montre</a>
        </section>
      )}

      {!(connectee && etat?.jours[auj] !== undefined) && (
        <section class="card col" style="gap:10px">
          <h2>Saisir à la main</h2>
          <div class="row">
            <input class="champ" style="flex:1" inputMode="numeric" placeholder="Ex. 8 500" aria-label="Pas d’aujourd’hui" value={saisie}
              onInput={(e) => setSaisie(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && enregistrer()} />
            <button class="pill" style="padding:0 20px;height:44px" onClick={enregistrer}>Enregistrer</button>
          </div>
          {connectee && <div class="muted petit">Remplacé par le chiffre de la montre dès qu’il arrive.</div>}
        </section>
      )}
    </>
  );
}
