// Estimation d'un plat à partir d'une photo, par Gemini (Google) ou Claude (Anthropic).
// La clé API est saisie par l'utilisateur, gardée sur cet appareil et envoyée seulement au service choisi.
import { lire, ecrire } from './db';

export type Fournisseur = 'gemini' | 'claude';
export interface ReglagesIA {
  fournisseur: Fournisseur;
  cleGemini?: string;
  cleClaude?: string;
  modeleGemini?: string;
  modeleClaude?: string;
}
export const CLE_REGLAGES = 'ia';
export const lireReglagesIA = async (): Promise<ReglagesIA> => ({ fournisseur: 'gemini', ...(await lire<ReglagesIA>(CLE_REGLAGES)) });
export const ecrireReglagesIA = (r: ReglagesIA) => ecrire(CLE_REGLAGES, r);

export const MODELES_CLAUDE: [string, string][] = [
  ['claude-opus-5-5', 'Opus 5.5 · le plus précis'],
  ['claude-sonnet-5-5', 'Sonnet 5.5 · plus rapide'],
  ['claude-haiku-5-5', 'Haiku 5.5 · le moins cher'],
];
// Modèles Gemini « Flash » proposés en gratuit (ordre de préférence) ; la liste réelle vient de ta clé.
const PREFERES_GEMINI = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3-flash-preview', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'];
export const MODELE_GEMINI_DEFAUT = PREFERES_GEMINI[0];

export type Confiance = 'haute' | 'moyenne' | 'basse';
export interface AlimentEstime {
  nom: string;
  recherche: string;
  grammes: number;
  /** valeurs pour 100 g, tel que servi */
  kcal: number; proteines: number; glucides: number; lipides: number; fibres: number;
  confiance: Confiance;
}
export interface Estimation { plat: string; aliments: AlimentEstime[]; remarque: string }

const SCHEMA = {
  type: 'object',
  properties: {
    plat: { type: 'string', description: 'Nom court du plat, en français' },
    aliments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          nom: { type: 'string', description: 'Nom court en français, tel que servi (ex. « Riz blanc cuit »)' },
          recherche: { type: 'string', description: '2 à 4 mots pour retrouver l’aliment dans la table Ciqual (ex. « riz blanc cuit »)' },
          grammes: { type: 'number', description: 'Poids estimé dans l’assiette, en grammes, tel que servi' },
          kcal_100g: { type: 'number' },
          proteines_100g: { type: 'number' },
          glucides_100g: { type: 'number' },
          lipides_100g: { type: 'number' },
          fibres_100g: { type: 'number' },
          confiance: { type: 'string', enum: ['haute', 'moyenne', 'basse'] },
        },
        required: ['nom', 'recherche', 'grammes', 'kcal_100g', 'proteines_100g', 'glucides_100g', 'lipides_100g', 'fibres_100g', 'confiance'],
        additionalProperties: false,
      },
    },
    remarque: { type: 'string', description: 'Une phrase : ce qui est incertain, ou vide' },
  },
  required: ['plat', 'aliments', 'remarque'],
  additionalProperties: false,
};

function consigne(detail: string) {
  return [
    'Tu es diététicien. Voici la photo d’un repas que je vais manger. Estime ce qu’il contient pour mon suivi nutritionnel.',
    '- Liste chaque aliment visible séparément (féculent, viande ou poisson, légumes, sauce, fromage, pain, boisson…).',
    '- Estime le poids de chacun en grammes tel que servi (cuit), avec les repères de la photo : assiette plate ≈ 26 cm, assiette creuse ≈ 22 cm, fourchette ≈ 19 cm, cuillère à soupe ≈ 15 ml, main, emballage.',
    '- Donne les valeurs pour 100 g de l’aliment tel que servi, d’après les tables de référence françaises (Ciqual).',
    '- Ajoute la matière grasse de cuisson probable (huile, beurre) seulement si l’aliment est visiblement poêlé, frit ou en sauce, avec une confiance basse.',
    '- Si un produit de marque est reconnaissable, utilise ses valeurs.',
    '- Si la photo ne montre pas de nourriture, renvoie une liste vide et explique-le dans « remarque ».',
    detail ? `Précision donnée par moi, à respecter en priorité : « ${detail} »` : '',
    'Réponds uniquement avec le JSON demandé.',
  ].filter(Boolean).join('\n');
}

const enBase64 = (b: Blob) => new Promise<string>((ok, ko) => {
  const f = new FileReader();
  f.onload = () => ok(String(f.result).split(',')[1]);
  f.onerror = () => ko(new Error('Photo illisible'));
  f.readAsDataURL(b);
});

const nombre = (x: unknown, max: number) => { const v = Number(x); return isFinite(v) ? Math.min(max, Math.max(0, v)) : 0; };

/** Remet la réponse au propre : bornes, champs manquants, aliments vides retirés. */
function nettoyer(brut: unknown): Estimation {
  const d = (brut ?? {}) as Record<string, unknown>;
  const liste = Array.isArray(d.aliments) ? (d.aliments as Record<string, unknown>[]) : [];
  return {
    plat: String(d.plat ?? '').trim() || 'Mon plat',
    remarque: String(d.remarque ?? '').trim(),
    aliments: liste.filter((x) => x && String(x.nom ?? '').trim()).map((x) => ({
      nom: String(x.nom).trim(),
      recherche: String(x.recherche ?? x.nom).trim(),
      grammes: Math.round(nombre(x.grammes, 3000)),
      kcal: Math.round(nombre(x.kcal_100g, 900)),
      proteines: nombre(x.proteines_100g, 100),
      glucides: nombre(x.glucides_100g, 100),
      lipides: nombre(x.lipides_100g, 100),
      fibres: nombre(x.fibres_100g, 100),
      confiance: (['haute', 'moyenne', 'basse'] as const).includes(x.confiance as Confiance) ? (x.confiance as Confiance) : 'moyenne',
    })),
  };
}

function lireJSON(texte: string) {
  const t = texte.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  try { return JSON.parse(t); } catch { throw new Error('Réponse illisible, réessaie.'); }
}

// ---------- Claude (Anthropic) ----------
async function clientClaude(cle: string) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  // Appel direct depuis le navigateur : la clé est la tienne et ne quitte cet appareil que vers Anthropic.
  return { Anthropic, client: new Anthropic({ apiKey: cle, dangerouslyAllowBrowser: true }) };
}

async function estimerClaude(r: ReglagesIA, image: string, detail: string): Promise<Estimation> {
  if (!r.cleClaude) throw new Error('Ajoute ta clé Claude dans Profil.');
  const { Anthropic, client } = await clientClaude(r.cleClaude);
  const modele = r.modeleClaude || MODELES_CLAUDE[0][0];
  try {
    const rep = await client.beta.messages.create({
      model: modele,
      max_tokens: 16000,
      // si le modèle refuse la demande, l'API la relance sur un autre modèle (pas proposé pour Haiku)
      ...(modele.includes('haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
          { type: 'text', text: consigne(detail) },
        ],
      }],
    });
    if (rep.stop_reason === 'refusal') throw new Error('Claude n’a pas voulu analyser cette photo.');
    if (rep.stop_reason === 'max_tokens') throw new Error('Réponse coupée, réessaie.');
    const texte = rep.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    return nettoyer(lireJSON(texte));
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Clé Claude refusée. Vérifie-la dans Profil.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('Cette clé Claude n’a pas accès à ce modèle.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Trop de demandes d’un coup chez Claude, réessaie dans une minute.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Pas de connexion à Claude.');
    if (e instanceof Anthropic.APIError) throw new Error(`Claude : ${e.message}`);
    throw e;
  }
}

// ---------- Gemini (Google AI Studio) ----------
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

async function erreurGemini(rep: Response) {
  let msg = '';
  try { msg = (await rep.json())?.error?.message ?? ''; } catch { /* corps vide */ }
  if (rep.status === 400 && /api key/i.test(msg)) return new Error('Clé Gemini refusée. Vérifie-la dans Profil.');
  if (rep.status === 403) return new Error('Clé Gemini refusée ou sans accès à ce modèle.');
  if (rep.status === 429) return new Error('Quota gratuit Gemini atteint pour le moment, réessaie plus tard.');
  if (rep.status === 503 || /high demand|overload/i.test(msg)) return new Error('Gemini est saturé en ce moment, réessaie dans quelques minutes.');
  return new Error(`Gemini : ${msg || `erreur ${rep.status}`}`);
}

const TEMPS_MAX = 150_000;

interface OptionsGemini { schema: boolean; reflexion: boolean }

/** Réponse en flux (SSE) : Gemini envoie ses résumés de réflexion au fil de l'eau, ce qui garde la connexion
 *  vivante (Safari sur iPhone coupe une requête qui ne reçoit rien pendant ~60 s). Réflexion courte = plus rapide. */
function appelGemini(cle: string, modele: string, image: string, detail: string, o: OptionsGemini, signal: AbortSignal) {
  return fetch(`${GEMINI}/models/${encodeURIComponent(modele)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cle },
    signal,
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [
        { inline_data: { mime_type: 'image/jpeg', data: image } },
        { text: consigne(detail) + (o.schema ? '' : `\nFormat JSON attendu (schéma) : ${JSON.stringify(SCHEMA)}`) },
      ] }],
      generationConfig: {
        responseMimeType: 'application/json',
        ...(o.schema ? { responseJsonSchema: SCHEMA } : {}),
        ...(o.reflexion ? { thinkingConfig: { includeThoughts: true, ...(/gemini-[12]\./.test(modele) ? {} : { thinkingLevel: 'low' }) } } : {}),
      },
    }),
  });
}

interface MorceauGemini {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

/** Lit le flux « data: {...} » et ne garde que le texte de la réponse (pas les résumés de réflexion). */
async function lireFlux(rep: Response) {
  let texte = '', tampon = '', fin = '', bloque = '';
  const traiter = (ligne: string) => {
    if (!ligne.startsWith('data:')) return;
    let m: MorceauGemini;
    try { m = JSON.parse(ligne.slice(5)); } catch { return; }
    if (m.promptFeedback?.blockReason) bloque = m.promptFeedback.blockReason;
    const c = m.candidates?.[0];
    if (c?.finishReason) fin = c.finishReason;
    for (const p of c?.content?.parts ?? []) if (!p.thought && p.text) texte += p.text;
  };
  if (!rep.body) { (await rep.text()).split(/\r?\n/).forEach(traiter); return { texte, fin, bloque }; }
  const lecteur = rep.body.getReader();
  const decodeur = new TextDecoder();
  for (;;) {
    const { done, value } = await lecteur.read();
    tampon += decodeur.decode(value, { stream: !done });
    const lignes = tampon.split(/\r?\n/);
    tampon = done ? '' : lignes.pop() ?? '';
    lignes.forEach(traiter);
    if (done) return { texte, fin, bloque };
  }
}

/** Erreur qui vaut pour ce modèle seulement (saturé, quota du modèle épuisé, absent) : on passe au suivant. */
class ModeleIndisponible extends Error {}
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function essayerModele(cle: string, modele: string, image: string, detail: string): Promise<Estimation> {
  const o: OptionsGemini = { schema: true, reflexion: true };
  let coupures = 0, surcharges = 0;
  for (let essai = 0; essai < 5; essai++) {
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), TEMPS_MAX);
    try {
      const rep = await appelGemini(cle, modele, image, detail, o, ctrl.signal);
      if (rep.status === 400) {
        const msg = (await rep.clone().json().catch(() => null))?.error?.message ?? '';
        // modèle qui n'accepte pas un réglage : on redemande sans
        if (o.reflexion && /think/i.test(msg)) { o.reflexion = false; continue; }
        if (o.schema && /schema/i.test(msg)) { o.schema = false; continue; }
      }
      const sature = !rep.ok && /high demand|overload|unavailable|try again later/i.test((await rep.clone().json().catch(() => null))?.error?.message ?? '');
      if (rep.status === 500 || rep.status === 503 || sature) {
        if (surcharges++ < 1) { await pause(1500); continue; } // pic passager : un nouvel essai
        throw new ModeleIndisponible('saturé');
      }
      if (rep.status === 429) throw new ModeleIndisponible('quota');
      if (rep.status === 404) throw new ModeleIndisponible('absent');
      if (!rep.ok) throw await erreurGemini(rep);
      const { texte, fin, bloque } = await lireFlux(rep);
      if (!texte) throw new Error(bloque || fin === 'SAFETY' ? 'Gemini n’a pas voulu analyser cette photo.' : 'Gemini n’a rien renvoyé, réessaie.');
      if (fin === 'MAX_TOKENS') throw new Error('Réponse coupée, réessaie.');
      return nettoyer(lireJSON(texte));
    } catch (e) {
      if (!(e instanceof TypeError) && (e as Error).name !== 'AbortError') throw e; // erreur déjà expliquée
      if (ctrl.signal.aborted) throw new Error('Gemini met trop de temps à répondre. Réessaie, ou choisis un modèle « lite » dans Profil.');
      if (!navigator.onLine) throw new Error('Pas de réseau sur le téléphone. Réessaie une fois connecté.');
      if (coupures++ < 1) continue; // connexion coupée : un nouvel essai automatique
      throw new Error(`Connexion à Gemini coupée (${(e as Error).message || 'réseau'}). Réessaie.`);
    } finally { clearTimeout(minuteur); }
  }
  throw new ModeleIndisponible('saturé');
}

/** Le modèle choisi d'abord ; s'il est saturé ou à court de quota gratuit, les autres modèles Flash, tout seuls. */
async function estimerGemini(r: ReglagesIA, image: string, detail: string): Promise<Estimation> {
  if (!r.cleGemini) throw new Error('Ajoute ta clé Gemini dans Profil.');
  const choisi = r.modeleGemini || MODELE_GEMINI_DEFAUT;
  const raisons: string[] = [];
  for (const modele of [choisi, ...PREFERES_GEMINI.filter((m) => m !== choisi)]) {
    try {
      const est = await essayerModele(r.cleGemini, modele, image, detail);
      if (modele !== choisi) est.remarque = [est.remarque, `Analysé avec ${modele} (${choisi} était ${({ quota: 'à court de quota gratuit', absent: 'indisponible' } as Record<string, string>)[raisons[0]] ?? 'saturé'}).`].filter(Boolean).join(' ');
      return est;
    } catch (e) {
      if (!(e instanceof ModeleIndisponible)) throw e;
      raisons.push(e.message);
    }
  }
  throw new Error(raisons.includes('quota')
    ? 'Quota gratuit Gemini atteint sur tous les modèles pour le moment. Réessaie dans un moment ou saisis le plat à la main.'
    : 'Tous les modèles Gemini sont saturés en ce moment. Réessaie dans quelques minutes.');
}

/** Envoie la photo (déjà réduite) au service choisi et renvoie les aliments estimés. */
export async function estimerPlat(photo: Blob, detail = ''): Promise<Estimation> {
  const r = await lireReglagesIA();
  const image = await enBase64(photo);
  return r.fournisseur === 'claude' ? estimerClaude(r, image, detail.trim()) : estimerGemini(r, image, detail.trim());
}

/** Vérifie une clé sans rien facturer (liste des modèles). Pour Gemini, renvoie les modèles Flash utilisables. */
export async function verifierCle(f: Fournisseur, cle: string): Promise<string[]> {
  if (f === 'claude') {
    const { Anthropic, client } = await clientClaude(cle);
    try {
      const page = await client.models.list({ limit: 50 });
      return page.data.map((m) => m.id);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new Error('Clé refusée par Anthropic.');
      if (e instanceof Anthropic.APIConnectionError) throw new Error('Pas de connexion à Anthropic.');
      throw new Error(e instanceof Anthropic.APIError ? e.message : 'Vérification impossible.');
    }
  }
  let rep: Response;
  try { rep = await fetch(`${GEMINI}/models?pageSize=200`, { headers: { 'x-goog-api-key': cle } }); } catch { throw new Error('Pas de connexion à Google.'); }
  if (!rep.ok) throw await erreurGemini(rep);
  const d = await rep.json();
  const noms: string[] = (d.models ?? [])
    .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m: { name: string }) => m.name.replace(/^models\//, ''))
    .filter((n: string) => /flash/.test(n) && !/tts|image|live|audio|embed|transcri|thinking-exp/.test(n));
  return [...PREFERES_GEMINI.filter((p) => noms.includes(p)), ...noms.filter((n) => !PREFERES_GEMINI.includes(n))];
}
