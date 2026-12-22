// Partage de l'appli et installation. Le lien partagé est toujours l'adresse nue : jamais la clé du lien perso.
export const LIEN_PUBLIC = `${location.origin}${location.pathname}`;

/** Ouvre la feuille de partage du téléphone, ou copie le lien. Renvoie le message à afficher. */
export async function partagerForme(): Promise<string> {
  const texte = 'Forme : muscu, repas, course et poids au même endroit, gratuit et sans compte.';
  if (navigator.share) {
    try { await navigator.share({ title: 'Forme', text: texte, url: LIEN_PUBLIC }); return ''; }
    catch (e) { if ((e as Error).name === 'AbortError') return ''; }
  }
  try { await navigator.clipboard.writeText(LIEN_PUBLIC); return 'Lien copié : colle-le dans un message.'; }
  catch { return `Copie ce lien : ${LIEN_PUBLIC}`; }
}

export type Appareil = 'iphone' | 'android' | 'ordinateur';
export const appareil = (): Appareil => (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iphone' : /Android/.test(navigator.userAgent) ? 'android' : 'ordinateur');
export const installee = () => matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
/** Navigateur intégré à une appli (Instagram, Messenger, TikTok…) : l'installation y est impossible. */
export const dansUneAppli = () => /Instagram|FBAN|FBAV|Messenger|Snapchat|musical_ly|TikTok|Bytedance|LinkedInApp|Line\//i.test(navigator.userAgent);

// Android et ordinateur : le navigateur prévient quand l'installation en un toucher est possible.
interface Invite extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let invite: Invite | null = null;
const attente = new Set<() => void>();
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e as Invite; attente.forEach((f) => f()); });
export const suivreInvite = (f: () => void) => { attente.add(f); return () => { attente.delete(f); }; };
export const invitePrete = () => !!invite;
export async function installer() {
  if (!invite) return false;
  await invite.prompt();
  const ok = (await invite.userChoice).outcome === 'accepted';
  invite = null; attente.forEach((f) => f());
  return ok;
}
