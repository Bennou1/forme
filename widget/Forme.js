// Variables used by Scriptable.
// icon-color: orange; icon-glyph: fire;
// Widget « Forme » : calories restantes, macros, pas et poids du jour.
// Réglage : dans Forme › Profil › Widget iPhone, touche « Activer le widget ». La clé copiée est rangée dans le
// trousseau de l'iPhone puis effacée du presse-papiers. Rien n'est écrit en clair dans ce fichier.
const DEPOT = "https://api.github.com/repos/Bennou1/forme-donnees/contents/widget.bin";
const TROUSSEAU = "forme-widget";
const fm = FileManager.local();
const CACHE = fm.joinPath(fm.documentsDirectory(), "forme-widget.json");

// --- crypto début (AES-256-GCM en JavaScript pur : pas de WebCrypto dans un widget)
const SBOX = (() => {
  const s = new Uint8Array(256); let p = 1, q = 1;
  do {
    p = (p ^ (p << 1) ^ (p & 0x80 ? 0x11b : 0)) & 255;
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 0x80) q ^= 0x09;
    s[p] = (q ^ ((q << 1) | (q >> 7)) ^ ((q << 2) | (q >> 6)) ^ ((q << 3) | (q >> 5)) ^ ((q << 4) | (q >> 4)) ^ 0x63) & 255;
  } while (p !== 1);
  s[0] = 0x63; return s;
})();
const x2 = (b) => ((b << 1) ^ (b & 0x80 ? 0x1b : 0)) & 255;
function etendre(cle) {
  const w = new Uint8Array(240); w.set(cle); let rcon = 1;
  for (let i = 32; i < 240; i += 4) {
    let t = [w[i - 4], w[i - 3], w[i - 2], w[i - 1]];
    if (i % 32 === 0) { t = [SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]; rcon = x2(rcon); }
    else if (i % 32 === 16) t = t.map((b) => SBOX[b]);
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 32 + j] ^ t[j];
  }
  return w;
}
function bloc(w, entree) {
  let s = entree.map((b, i) => b ^ w[i]);
  for (let tour = 1; tour <= 14; tour++) {
    const t = new Uint8Array(16);
    for (let i = 0; i < 16; i++) t[i] = SBOX[s[(i + 4 * (i % 4)) % 16]];
    if (tour < 14) for (let c = 0; c < 16; c += 4) {
      const [a, b, d, e] = [t[c], t[c + 1], t[c + 2], t[c + 3]], u = a ^ b ^ d ^ e;
      t[c] = a ^ u ^ x2(a ^ b); t[c + 1] = b ^ u ^ x2(b ^ d); t[c + 2] = d ^ u ^ x2(d ^ e); t[c + 3] = e ^ u ^ x2(e ^ a);
    }
    s = t.map((b, i) => b ^ w[tour * 16 + i]);
  }
  return s;
}
function fois(x, h) {   // produit dans GF(2^128)
  const z = new Uint8Array(16), v = Uint8Array.from(h);
  for (let i = 0; i < 128; i++) {
    if (x[i >> 3] & (128 >> (i & 7))) for (let j = 0; j < 16; j++) z[j] ^= v[j];
    const bas = v[15] & 1;
    for (let j = 15; j > 0; j--) v[j] = (v[j] >> 1) | ((v[j - 1] & 1) << 7);
    v[0] >>= 1; if (bas) v[0] ^= 0xe1;
  }
  return z;
}
function dechiffrer(cle, octets) {
  const iv = octets.slice(0, 12), ct = octets.slice(12, -16), sceau = octets.slice(-16), w = etendre(cle);
  const h = bloc(w, new Uint8Array(16)), cpt = new Uint8Array(16); cpt.set(iv);
  const flux = (n) => { cpt[12] = n >>> 24; cpt[13] = (n >>> 16) & 255; cpt[14] = (n >>> 8) & 255; cpt[15] = n & 255; return bloc(w, cpt); };
  let y = new Uint8Array(16);
  const clair = new Uint8Array(ct.length);
  for (let i = 0, n = 2; i < ct.length; i += 16, n++) {
    const f = flux(n);
    for (let j = 0; j < 16 && i + j < ct.length; j++) { y[j] ^= ct[i + j]; clair[i + j] = ct[i + j] ^ f[j]; }
    y = fois(y, h);
  }
  const bits = ct.length * 8;
  y[12] ^= bits >>> 24; y[13] ^= (bits >>> 16) & 255; y[14] ^= (bits >>> 8) & 255; y[15] ^= bits & 255;
  y = fois(y, h);
  const f1 = flux(1);
  let ecart = 0; for (let i = 0; i < 16; i++) ecart |= y[i] ^ f1[i] ^ sceau[i];
  if (ecart) throw new Error("clé ou fichier incorrect");
  let hexa = ""; for (const b of clair) hexa += "%" + b.toString(16).padStart(2, "0");
  return JSON.parse(decodeURIComponent(hexa));
}
// --- crypto fin

const octets64 = (s) => { const t = s.replace(/-/g, "+").replace(/_/g, "/"); return Uint8Array.from(Data.fromBase64String(t + "=".repeat((4 - (t.length % 4)) % 4)).getBytes()); };
const p2 = (n) => String(n).padStart(2, "0");
const aujourdhui = () => { const d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };

async function telecharger(reglage) {
  const r = new Request(DEPOT + "?t=" + Date.now()); r.timeoutInterval = 12;
  r.headers = { Authorization: "Bearer " + reglage.jeton, Accept: "application/vnd.github.raw+json", "X-GitHub-Api-Version": "2022-11-28", "Cache-Control": "no-cache" };
  const brut = await r.load(), code = r.response.statusCode;
  if (code === 404) throw new Error("vide");
  if (code !== 200) throw new Error(code === 401 ? "cle" : "reseau");
  return dechiffrer(octets64(reglage.cle), Uint8Array.from(brut.getBytes()));
}
/** Pas du jour, lus directement chez intervals.icu : ils avancent même si Forme reste fermée. */
async function lirePas(montre) {
  if (!montre) return null;
  try {
    const j = aujourdhui();
    const r = new Request("https://intervals.icu/api/v1/athlete/" + encodeURIComponent(montre.athlete) + "/wellness?oldest=" + j + "&newest=" + j); r.timeoutInterval = 8;
    r.headers = { Authorization: "Basic " + Data.fromString("API_KEY:" + montre.cle).toBase64String() };
    const l = await r.loadJSON(), n = Array.isArray(l) && l[0] ? l[0].steps : null;
    return typeof n === "number" ? n : null;
  } catch (e) { return null; }
}
async function donnees() {
  const reglage = JSON.parse(Keychain.get(TROUSSEAU));
  let d = null, souci = null;
  try { d = await telecharger(reglage); }
  catch (e) { souci = String(e.message); if (fm.fileExists(CACHE)) d = JSON.parse(fm.readString(CACHE)); }
  if (!d) return { souci };
  const pas = await lirePas(d.montre), j = aujourdhui();
  if (pas !== null) { d.pas = pas; d.pasDu = j; } else if (!d.pasDu) d.pasDu = d.jour;
  fm.writeString(CACHE, JSON.stringify(Object.assign({}, d, { montre: null })));   // la clé de la montre n'est pas gardée en clair
  return d;
}
/** Ramène les chiffres à aujourd'hui : un nouveau jour repart de zéro, avec l'objectif d'un jour sans sport. */
function duJour(d) {
  const j = aujourdhui(), neuf = d.jour !== j;
  return {
    mange: neuf ? { kcal: 0, proteines: 0, glucides: 0, lipides: 0 } : d.mange,
    objectif: neuf ? d.objectifBase : d.objectif,
    pas: d.pasDu === j ? d.pas : null, pasHabituel: d.pasHabituel, poids: d.poids, prochaine: d.prochaine,
  };
}

const nb = (v) => Math.round(v).toString().replace(/\B(?=(\d{3})+$)/g, "\u202f");
const C = {
  fond: Color.dynamic(Color.white(), new Color("#1c1c1e")),
  texte: Color.dynamic(Color.black(), Color.white()),
  gris: Color.dynamic(new Color("#6e6e73"), new Color("#98989f")),
  piste: new Color("#8e8e93", 0.25),
  kcal: new Color("#f47230"), proteines: new Color("#338ced"), glucides: new Color("#00a888"), lipides: new Color("#8a74ec"), trop: new Color("#ff453a"),
};
function texte(pile, t, police, couleur) {
  const x = pile.addText(t); x.font = police; if (couleur) x.textColor = couleur; x.minimumScaleFactor = 0.6; x.lineLimit = 1; return x;
}
function anneau(cote, epaisseur, part, couleur, piste) {
  const d = new DrawContext(); d.size = new Size(cote, cote); d.opaque = false; d.respectScreenScale = true;
  const r = (cote - epaisseur) / 2, c = cote / 2, n = 120;
  const point = (a) => new Point(c + r * Math.sin(a), c - r * Math.cos(a));
  const arc = (fraction, teinte) => {
    const pts = []; const m = Math.max(1, Math.round(n * fraction));
    for (let i = 0; i <= m; i++) pts.push(point((i / m) * fraction * 2 * Math.PI));
    const chemin = new Path(); chemin.addLines(pts); d.addPath(chemin); d.setStrokeColor(teinte); d.setLineWidth(epaisseur); d.strokePath();
    if (fraction < 1) { d.setFillColor(teinte); for (const p of [pts[0], pts[m]]) d.fillEllipse(new Rect(p.x - epaisseur / 2, p.y - epaisseur / 2, epaisseur, epaisseur)); }
  };
  arc(1, piste);
  const f = Math.max(0, Math.min(1, part)); if (f > 0) arc(f, couleur);
  return d.getImage();
}
function barre(pile, part, largeur, couleur) {
  const h = 6, d = new DrawContext(); d.size = new Size(largeur, h); d.opaque = false; d.respectScreenScale = true;
  const trait = (l, teinte) => { const p = new Path(); p.addRoundedRect(new Rect(0, 0, l, h), h / 2, h / 2); d.addPath(p); d.setFillColor(teinte); d.fillPath(); };
  trait(largeur, C.piste);
  if (part > 0) trait(Math.max(h, largeur * Math.min(1, part)), couleur);
  pile.addImage(d.getImage()).imageSize = new Size(largeur, h);
}
function symbole(pile, nom, taille, couleur) {
  const s = SFSymbol.named(nom); if (!s) return;
  s.applyFont(Font.semiboldSystemFont(taille));
  const i = pile.addImage(s.image); i.imageSize = new Size(taille + 3, taille + 3); if (couleur) i.tintColor = couleur;
}
function cercleKcal(pile, x, cote, epaisseur) {
  const reste = x.objectif.kcal - x.mange.kcal, z = pile.addStack();
  z.size = new Size(cote, cote); z.layoutVertically(); z.centerAlignContent();
  z.backgroundImage = anneau(cote, epaisseur, x.objectif.kcal ? x.mange.kcal / x.objectif.kcal : 0, reste < 0 ? C.trop : C.kcal, C.piste);
  const ligne = (t, police, couleur) => { const l = z.addStack(); l.size = new Size(cote, 0); l.addSpacer(); texte(l, t, police, couleur); l.addSpacer(); };
  ligne(nb(Math.abs(reste)), Font.boldSystemFont(Math.round(cote * 0.23)), reste < 0 ? C.trop : C.texte);
  ligne(reste < 0 ? "kcal en trop" : "kcal restantes", Font.systemFont(Math.max(9, Math.round(cote * 0.092))), C.gris);
}
function pastille(pile, icone, valeur) {
  const l = pile.addStack(); l.centerAlignContent();
  symbole(l, icone, 11, C.gris); l.addSpacer(4);
  texte(l, valeur, Font.semiboldSystemFont(12), C.texte);
}
const textePas = (x) => (x.pas === null || x.pas === undefined ? "–" : nb(x.pas));

function widget(d, famille) {
  const w = new ListWidget();
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const verrou = String(famille).startsWith("accessory");
  if (!verrou) w.backgroundColor = C.fond;
  if (!d || !d.mange) {
    const m = !d ? "Forme › Profil › Activer le widget" : d.souci === "cle" ? "Clé refusée : réactive le widget dans Forme › Profil." : d.souci === "vide" ? "Ouvre Forme une fois pour envoyer tes chiffres." : "Pas de réseau pour l’instant.";
    if (!verrou) { texte(w, "Forme", Font.semiboldSystemFont(15), C.texte); w.addSpacer(6); }
    texte(w, m, Font.systemFont(verrou ? 11 : 13), verrou ? null : C.gris).lineLimit = 4;
    return w;
  }
  const x = duJour(d), reste = x.objectif.kcal - x.mange.kcal;
  if (famille === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const z = w.addStack(); z.size = new Size(58, 58); z.layoutVertically(); z.centerAlignContent();
    z.backgroundImage = anneau(58, 5, x.objectif.kcal ? x.mange.kcal / x.objectif.kcal : 0, Color.white(), new Color("#ffffff", 0.3));
    for (const [t, police] of [[nb(reste), Font.boldSystemFont(14)], ["kcal", Font.systemFont(9)]]) { const l = z.addStack(); l.size = new Size(58, 0); l.addSpacer(); texte(l, t, police); l.addSpacer(); }
    return w;
  }
  if (famille === "accessoryInline") { texte(w, nb(Math.abs(reste)) + (reste < 0 ? " kcal en trop" : " kcal restantes"), Font.systemFont(12)); return w; }
  if (famille === "accessoryRectangular") {
    texte(w, nb(Math.abs(reste)) + (reste < 0 ? " kcal en trop" : " kcal restantes"), Font.boldSystemFont(15));
    texte(w, "Protéines " + nb(x.mange.proteines) + " / " + nb(x.objectif.proteines) + " g", Font.systemFont(12));
    texte(w, textePas(x) + " pas", Font.systemFont(12));
    return w;
  }
  if (famille === "small") {
    w.setPadding(12, 12, 12, 12);
    const h = w.addStack(); h.addSpacer(); cercleKcal(h, x, 94, 9); h.addSpacer();
    w.addSpacer(8);
    const b = w.addStack(); b.centerAlignContent();
    b.addSpacer(); pastille(b, "fork.knife", nb(x.mange.proteines) + "/" + nb(x.objectif.proteines) + " g"); b.addSpacer(); pastille(b, "figure.walk", textePas(x)); b.addSpacer();
    return w;
  }
  w.setPadding(14, 16, 14, 16);
  const h = w.addStack(); h.centerAlignContent();
  cercleKcal(h, x, 116, 11);
  h.addSpacer(18);
  const g = h.addStack(); g.layoutVertically();
  for (const [cle, nom] of [["proteines", "Protéines"], ["glucides", "Glucides"], ["lipides", "Lipides"]]) {
    const l = g.addStack(); l.size = new Size(170, 0); l.centerAlignContent();
    texte(l, nom, Font.systemFont(12), C.texte); l.addSpacer();
    texte(l, nb(x.mange[cle]) + " / " + nb(x.objectif[cle]) + " g", Font.semiboldSystemFont(12), C.texte);
    g.addSpacer(3); barre(g, x.objectif[cle] ? x.mange[cle] / x.objectif[cle] : 0, 170, C[cle]); g.addSpacer(8);
  }
  const b = g.addStack(); b.size = new Size(170, 0); b.centerAlignContent();
  pastille(b, "figure.walk", textePas(x) + " pas"); b.addSpacer();
  if (x.poids) pastille(b, "scalemass", String(x.poids.kg).replace(".", ",") + " kg");
  return w;
}

/** Range le réglage copié par Forme, puis vide le presse-papiers. */
async function regler(t) {
  t = (t || "").trim();
  if (!t.startsWith("FORME1:")) return false;
  const r = JSON.parse(Data.fromBase64String(t.slice(7)).toRawString());
  if (!r.jeton || !r.cle) return false;
  Keychain.set(TROUSSEAU, JSON.stringify({ jeton: r.jeton, cle: r.cle }));
  try { Pasteboard.copy(""); } catch (e) {}
  return true;
}
async function dire(titre, message) { const a = new Alert(); a.title = titre; a.message = message; a.addAction("OK"); await a.present(); }

if (config.runsInWidget) {
  Script.setWidget(widget(Keychain.contains(TROUSSEAU) ? await donnees() : null, config.widgetFamily));
} else {
  let neuf = false;
  try { neuf = await regler(Pasteboard.paste()); } catch (e) {}
  if (!neuf && !Keychain.contains(TROUSSEAU)) {   // collage automatique refusé par l'iPhone : on laisse coller à la main
    const a = new Alert();
    a.title = "Widget Forme"; a.message = "Appuie longtemps dans la case, touche Coller, puis Valider.\n\nRien à coller ? Dans Forme › Profil, touche d'abord « Activer le widget ».";
    a.addSecureTextField("Réglage copié par Forme", ""); a.addAction("Valider"); a.addCancelAction("Annuler");
    if ((await a.presentAlert()) !== -1) try { neuf = await regler(a.textFieldValue(0)); } catch (e) {}
  }
  if (neuf) await dire("C'est réglé", "Ajoute maintenant un widget Scriptable à ton écran d'accueil et choisis le script « Forme ».");
  if (!Keychain.contains(TROUSSEAU)) await dire("Pas encore réglé", "Ouvre Forme › Profil › Widget iPhone, touche « Activer le widget », puis reviens ici.");
  else {
    let d = await donnees();
    // Juste après l'activation, Forme peut mettre quelques secondes à envoyer les premiers chiffres
    for (let i = 0; neuf && d.souci === "vide" && i < 5; i++) { await new Promise((ok) => Timer.schedule(2000, false, ok)); d = await donnees(); }
    if (d.souci === "vide") await dire("Presque prêt", "Rouvre Forme quelques secondes pour envoyer tes chiffres, puis relance ce script.");
    else await widget(d, "medium").presentMedium();
  }
}
Script.complete();
