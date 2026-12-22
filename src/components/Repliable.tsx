import { useEffect, useRef, useState, type ReactNode } from 'react';

const cleStockage = (cle: string) => `ma-bourse:replie:${cle}`;

/** Titre de partie avec une petite flèche : toucher pour replier ou déplier. Le choix est gardé sur l'appareil. */
export function TitreRepliable({
  titre,
  ouvert,
  onBasculer,
}: {
  titre: string;
  ouvert: boolean;
  onBasculer: () => void;
}) {
  return (
    <button type="button" className="titre-repliable" aria-expanded={ouvert} onClick={onBasculer}>
      <span className="fleche" aria-hidden="true">
        {ouvert ? '▾' : '▸'}
      </span>
      {titre}
    </button>
  );
}

/** État ouvert/replié d'une partie, gardé sur l'appareil. */
export function useRepli(cle: string, ouvertParDefaut: boolean): [boolean, () => void] {
  const [ouvert, setOuvert] = useState(() => {
    try {
      const v = localStorage.getItem(cleStockage(cle));
      return v == null ? ouvertParDefaut : v === '1';
    } catch {
      return ouvertParDefaut;
    }
  });
  const basculer = () =>
    setOuvert((o) => {
      try {
        localStorage.setItem(cleStockage(cle), o ? '0' : '1');
      } catch {
        /* rien */
      }
      return !o;
    });
  return [ouvert, basculer];
}

/**
 * Partie de la page repliable. Le contenu reste en mémoire quand il est replié
 * (un simulateur ouvert ou un formulaire en cours ne sont pas perdus).
 */
export function Repliable({
  cle,
  titre,
  ouvertParDefaut = true,
  ouvrir,
  children,
}: {
  cle: string;
  titre: string;
  ouvertParDefaut?: boolean;
  /** Change de valeur pour ouvrir la partie et l'amener à l'écran. */
  ouvrir?: number;
  children: ReactNode;
}) {
  const [ouvert, basculer] = useRepli(cle, ouvertParDefaut);
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouvrir) return;
    if (!ouvert) basculer();
    setTimeout(() => boite.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvrir]);
  return (
    <div ref={boite} className={`repliable ${ouvert ? '' : 'ferme'}`}>
      <TitreRepliable titre={titre} ouvert={ouvert} onBasculer={basculer} />
      <div className="contenu-repliable" hidden={!ouvert}>
        {children}
      </div>
    </div>
  );
}
