import { useState } from 'react';
import type { Position } from '../types';
import { euros, pourcent } from '../format';

const COULEURS = ['#2a6fdb', '#e8833a', '#3aa676', '#c4475b', '#8a63d2', '#d4a72c', '#4aa3b8', '#7d7d7d'];

export function Repartition({ positions }: { positions: Position[] }) {
  const parTicker = new Map<string, { nom: string; valeur: number }>();
  for (const p of positions.filter((p) => p.quantite > 0)) {
    const prec = parTicker.get(p.ticker);
    parTicker.set(p.ticker, {
      nom: prec?.nom || p.nom || p.ticker,
      valeur: (prec?.valeur ?? 0) + (p.valeur ?? p.investi),
    });
  }
  const lignes = [...parTicker]
    .map(([ticker, v]) => ({ ticker, nom: v.nom, valeur: v.valeur }))
    .sort((a, b) => b.valeur - a.valeur);
  const total = lignes.reduce((s, l) => s + l.valeur, 0);
  if (total <= 0) return null;

  // Au-delà de 10 lignes, on regroupe le reste dans « Autres » (détail à ouvrir).
  const autres = lignes.length > 11 ? lignes.slice(10) : [];
  const affichees = autres.length
    ? [
        ...lignes.slice(0, 10),
        { ticker: 'Autres', nom: `Autres (${autres.length})`, valeur: autres.reduce((s, l) => s + l.valeur, 0) },
      ]
    : lignes;
  const [voirAutres, setVoirAutres] = useState(false);
  const pct = (x: number) => pourcent(x).replace('+', '');

  const R = 60;
  const C = 2 * Math.PI * R;
  let cumul = 0;

  return (
    <section>
      <h2>Répartition</h2>
      <div className="repartition">
        <svg viewBox="0 0 160 160" width="180" height="180" role="img" aria-label="Répartition du portefeuille">
          {affichees.map((l, i) => {
            const part = l.valeur / total;
            const arc = (
              <circle
                key={l.ticker}
                cx="80"
                cy="80"
                r={R}
                fill="none"
                stroke={COULEURS[i % COULEURS.length]}
                strokeWidth="28"
                strokeDasharray={`${part * C} ${C}`}
                strokeDashoffset={-cumul * C}
                transform="rotate(-90 80 80)"
              />
            );
            cumul += part;
            return arc;
          })}
        </svg>
        <ul className="legende">
          {affichees.map((l, i) => (
            <li key={l.ticker}>
              <span className="pastille" style={{ background: COULEURS[i % COULEURS.length] }} />
              {l.ticker === 'Autres' ? (
                <button type="button" className="lien legende-nom" onClick={() => setVoirAutres(!voirAutres)}>
                  {l.nom} {voirAutres ? '▴' : '▾'}
                </button>
              ) : (
                <span className="legende-nom" title={l.ticker}>
                  {l.nom}
                </span>
              )}
              <span className="num">{pct(l.valeur / total)}</span>
              <span className="num sous">{euros(l.valeur)}</span>
            </li>
          ))}
          {voirAutres &&
            autres.map((l) => (
              <li key={l.ticker} className="legende-autre">
                <span />
                <span className="legende-nom" title={l.ticker}>
                  {l.nom}
                </span>
                <span className="num">{pct(l.valeur / total)}</span>
                <span className="num sous">{euros(l.valeur)}</span>
              </li>
            ))}
        </ul>
      </div>
    </section>
  );
}
