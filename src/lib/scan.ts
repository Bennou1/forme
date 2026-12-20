// Lecture des codes-barres alimentaires (EAN-13, EAN-8, UPC-A, UPC-E), pensée pour aller vite sur iPhone :
//  - caméra arrière en haute définition, mise au point continue, léger zoom (meilleure netteté de près) ;
//  - lecteur natif du navigateur quand il existe (BarcodeDetector), sinon ZXing limité aux codes 1D alimentaires ;
//  - on lit la bande centrale (là où est le viseur), et une bande verticale pour les codes tenus debout ;
//  - un code n'est accepté que si sa clé de contrôle est bonne et qu'il est relu (codes longs prioritaires).

export interface ControleScan {
  stop: () => void;
  torche?: (allumee: boolean) => Promise<void>;
}

/** Clé de contrôle GTIN (EAN-8, UPC-A, EAN-13, GTIN-14). UPC-E (6 à 8 chiffres) est validé par le lecteur. */
export function codeValide(code: string) {
  if (!/^\d+$/.test(code)) return false;
  if (code.length < 8 && code.length >= 6) return true;
  if (![8, 12, 13, 14].includes(code.length)) return false;
  const chiffres = code.split('').map(Number);
  const cle = chiffres.pop()!;
  const somme = chiffres.reverse().reduce((s, c, i) => s + c * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (somme % 10)) % 10 === cle;
}

type Decodeur = (source: HTMLCanvasElement) => Promise<string | null>;

async function creerDecodeur(): Promise<{ decoder: Decodeur; natif: boolean }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const BD = (window as any).BarcodeDetector;
  if (BD) {
    try {
      const formats: string[] = await BD.getSupportedFormats();
      const voulus = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter((f) => formats.includes(f));
      if (voulus.includes('ean_13')) {
        const d = new BD({ formats: voulus });
        return {
          natif: true,
          decoder: async (c) => {
            const l = ((await d.detect(c)) as { rawValue: string }[]).map((x) => x.rawValue);
            return l.find((x) => x.length >= 12) ?? l[0] ?? null;   // un code long avant un code court
          },
        };
      }
    } catch { /* on passe à ZXing */ }
  }
  const [{ BrowserMultiFormatOneDReader, BarcodeFormat }, { DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
  // TRY_HARDER : lit toutes les lignes de l'image et la tourne si besoin. Sur un code un peu flou ou de biais,
  // c'est la différence entre « jamais » et « du premier coup » (≈ 12 ms par image sur la bande centrale).
  const lecteur = (f: number[]) => new BrowserMultiFormatOneDReader(new Map<number, unknown>([[DecodeHintType.POSSIBLE_FORMATS, f], [DecodeHintType.TRY_HARDER, true]]));
  // ZXing peut « voir » un faux EAN-8 à l'intérieur d'un EAN-13 : on cherche toujours d'abord les codes longs.
  const longs = lecteur([BarcodeFormat.EAN_13, BarcodeFormat.UPC_A]);
  const courts = lecteur([BarcodeFormat.EAN_8, BarcodeFormat.UPC_E]);
  const essai = (r: typeof longs, c: HTMLCanvasElement) => { try { return r.decodeFromCanvas(c).getText(); } catch { return null; } };
  return { natif: false, decoder: async (c) => essai(longs, c) ?? essai(courts, c) };
}

/** Précharge le lecteur pendant que l'utilisateur ouvre le scanner. */
export const prechargerScan = () => { if (!('BarcodeDetector' in window)) { import('@zxing/browser').catch(() => {}); import('@zxing/library').catch(() => {}); } };

export async function demarrerScan(video: HTMLVideoElement, trouve: (code: string) => void): Promise<ControleScan> {
  const [flux, { decoder, natif }] = await Promise.all([
    navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
    }),
    creerDecodeur(),
  ]);
  video.srcObject = flux;
  video.setAttribute('playsinline', '');
  await video.play().catch(() => {});

  const piste = flux.getVideoTracks()[0];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cap: any = piste.getCapabilities?.() ?? {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reglages: any = {};
  if (cap.focusMode?.includes?.('continuous')) reglages.focusMode = 'continuous';
  if (cap.zoom?.max >= 1.6) reglages.zoom = Math.min(cap.zoom.max, 1.6);
  if (Object.keys(reglages).length) await piste.applyConstraints({ advanced: [reglages] }).catch(() => {});

  const toile = document.createElement('canvas');
  const ctx = toile.getContext('2d', { willReadFrequently: true })!;
  let actif = true, tour = 0, dernier = '', vu = 0, minuteur = 0;

  // Cycle : bande centrale horizontale deux fois, puis bande centrale verticale tournée d'un quart de tour
  // (code tenu à la verticale). Les bandes sont lues à pleine résolution : les réduire floute les barres.
  // On ne lit jamais l'image entière : avec TRY_HARDER, ZXing la tourne lui-même, ce qui coûte ~0,6 s.
  const image = (etape: number) => {
    const w = video.videoWidth, h = video.videoHeight;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (etape < 2) {
      const bw = Math.round(w * 0.86), bh = Math.round(h * 0.34);
      toile.width = bw; toile.height = bh;
      ctx.drawImage(video, (w - bw) / 2, (h - bh) / 2, bw, bh, 0, 0, bw, bh);
    } else {
      const bw = Math.round(w * 0.34), bh = Math.round(h * 0.86);
      toile.width = bh; toile.height = bw;
      ctx.translate(bh, 0); ctx.rotate(Math.PI / 2);
      ctx.drawImage(video, (w - bw) / 2, (h - bh) / 2, bw, bh, 0, 0, bw, bh);
    }
    return toile;
  };

  const lire = async () => {
    if (!actif) return;
    if (video.videoWidth && video.readyState >= 2) {
      const code = await decoder(image(tour++ % 3));
      if (code && codeValide(code)) {
        vu = code === dernier ? vu + 1 : 1;
        dernier = code;
        // Code long : 2 lectures identiques (1 avec le lecteur natif). Code court : 3, plus risqué.
        const requis = code.length >= 12 ? (natif ? 1 : 2) : 3;
        if (vu >= requis) { actif = false; trouve(code); return; }
      }
    }
    minuteur = window.setTimeout(lire, natif ? 60 : 25);
  };
  lire();

  return {
    stop: () => { actif = false; clearTimeout(minuteur); flux.getTracks().forEach((t) => t.stop()); video.srcObject = null; },
    torche: cap.torch ? (allumee) => piste.applyConstraints({ advanced: [{ torch: allumee } as MediaTrackConstraintSet] }) : undefined,
  };
}
