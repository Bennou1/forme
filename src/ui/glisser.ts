// Glisser au doigt, comme une appli native :
// - sur les onglets (Accueil, Nutrition, Muscu, Recettes, Bilan), gauche/droite passe à l'onglet voisin ;
// - sur les pages de détail, glisser vers la droite revient en arrière.
// La page suit le doigt ; on relâche après un tiers d'écran (ou d'un geste rapide) pour changer de page.
import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';
import { ONGLETS, aller, retour } from './base';

let entree: 'gauche' | 'droite' | null = null; // côté d'où arrive la nouvelle page

function nePasGlisser(el: Element | null) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.matches('input, textarea, select, .feuille, [data-pas-glisser]')) return true;
    const st = getComputedStyle(n);
    if ((st.overflowX === 'auto' || st.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true;
  }
  return false;
}

const ANIM = 'transform .24s cubic-bezier(.22,.9,.3,1), opacity .24s ease-out';

function remettre(el: HTMLElement) {
  // Pas de transform permanent : il casserait les feuilles en position fixe.
  el.style.transition = ''; el.style.transform = ''; el.style.opacity = '';
}

export function useGlisser(ref: RefObject<HTMLElement | null>, onglet: string | null, page: string) {
  // Arrivée de la nouvelle page, du côté opposé au geste.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!entree) { remettre(el); return; }
    const depart = entree === 'droite' ? 70 : -70;
    entree = null;
    el.style.transition = 'none';
    el.style.transform = `translate3d(${depart}px,0,0)`;
    el.style.opacity = '0';
    void el.offsetWidth;
    el.style.transition = ANIM;
    el.style.transform = 'translate3d(0,0,0)';
    el.style.opacity = '1';
    const fin = setTimeout(() => remettre(el), 260);
    return () => clearTimeout(fin);
  }, [page]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const i = onglet ? ONGLETS.findIndex((o) => o.id === onglet) : -1;
    const precedent: (() => void) | null = onglet ? (i > 0 ? () => aller(ONGLETS[i - 1].href.slice(1)) : null) : () => retour();
    const suivant: (() => void) | null = onglet && i < ONGLETS.length - 1 ? () => aller(ONGLETS[i + 1].href.slice(1)) : null;

    let x0 = 0, y0 = 0, t0 = 0, dx = 0, sens: 'rien' | 'h' | 'v' = 'rien', actif = false;

    const debut = (e: TouchEvent) => {
      actif = e.touches.length === 1 && !nePasGlisser(e.target as Element);
      if (!actif) return;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = performance.now(); dx = 0; sens = 'rien';
    };
    const bouge = (e: TouchEvent) => {
      if (!actif) return;
      const ddx = e.touches[0].clientX - x0, ddy = e.touches[0].clientY - y0;
      if (sens === 'rien') {
        if (Math.abs(ddx) < 10 && Math.abs(ddy) < 10) return;
        sens = Math.abs(ddx) > Math.abs(ddy) * 1.3 ? 'h' : 'v';
        if (sens === 'h') { el.style.transition = 'none'; x0 += ddx > 0 ? 10 : -10; }
      }
      if (sens !== 'h') return;
      e.preventDefault(); // la page ne défile pas pendant qu'on glisse
      const d = e.touches[0].clientX - x0;
      const possible = d > 0 ? !!precedent : !!suivant;
      dx = possible ? d : d * 0.22; // résistance au bout de la liste
      el.style.transform = `translate3d(${dx}px,0,0)`;
      el.style.opacity = String(1 - Math.min(Math.abs(dx) / innerWidth, 1) * 0.35);
    };
    const fin = () => {
      if (!actif || sens !== 'h') { actif = false; return; }
      actif = false;
      const vitesse = dx / Math.max(1, performance.now() - t0);
      const W = innerWidth;
      const va = (dx > W * 0.3 || (vitesse > 0.5 && dx > 40)) && precedent ? 'precedent'
        : (dx < -W * 0.3 || (vitesse < -0.5 && dx < -40)) && suivant ? 'suivant' : null;
      el.style.transition = ANIM;
      if (!va) { el.style.transform = 'translate3d(0,0,0)'; el.style.opacity = '1'; setTimeout(() => remettre(el), 260); return; }
      el.style.transform = `translate3d(${va === 'precedent' ? W : -W}px,0,0)`;
      el.style.opacity = '0';
      navigator.vibrate?.(8);
      setTimeout(() => { entree = va === 'precedent' ? 'gauche' : 'droite'; (va === 'precedent' ? precedent : suivant)!(); }, 170);
      setTimeout(() => { if (entree) { entree = null; remettre(el); } }, 800); // sécurité si la page n'a pas changé
    };

    el.addEventListener('touchstart', debut, { passive: true });
    el.addEventListener('touchmove', bouge, { passive: false });
    el.addEventListener('touchend', fin);
    el.addEventListener('touchcancel', fin);
    return () => {
      el.removeEventListener('touchstart', debut);
      el.removeEventListener('touchmove', bouge);
      el.removeEventListener('touchend', fin);
      el.removeEventListener('touchcancel', fin);
    };
  }, [onglet, page]);
}
