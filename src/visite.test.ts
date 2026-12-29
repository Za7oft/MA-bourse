import { describe, expect, it } from 'vitest';
import type { Position } from './types';
import { depuisPhoto, photographier, texteVisite } from './visite';

const pos = (compteId: string, ticker: string, quantite: number, cours: number, pru: number) =>
  ({
    compteId,
    ticker,
    nom: '',
    quantite,
    coursActuel: cours,
    plusValueLatente: quantite > 0 ? (cours - pru) * quantite : null,
  }) as unknown as Position;

describe('depuis la dernière visite', () => {
  it('trouve les actions qui expliquent la variation', () => {
    const avant = photographier([
      pos('pea', 'A', 10, 100, 110),
      pos('pea', 'B', 5, 50, 40),
      pos('cto', 'C', 1, 10, 10),
    ]);
    // A : −100 → −400 (cours 100 → 70) ; B : +50 → +75 ; C est sur un autre compte.
    const r = depuisPhoto(
      avant,
      [pos('pea', 'A', 10, 70, 110), pos('pea', 'B', 5, 55, 40), pos('cto', 'C', 1, 5, 10)],
      ['pea'],
    );
    expect(r.total).toBe(-275);
    expect(r.mouvements.map((m) => [m.ticker, m.ecart])).toEqual([
      ['A', -300],
      ['B', 25],
    ]);
    expect(r.mouvements[0].coursPct).toBeCloseTo(-0.3);
  });

  it('signale une action vendue ou nouvelle', () => {
    const avant = photographier([pos('pea', 'A', 10, 100, 110)]);
    const r = depuisPhoto(avant, [pos('pea', 'A', 0, 100, 110), pos('pea', 'N', 2, 20, 25)], ['pea']);
    expect(r.mouvements.map((m) => [m.ticker, m.etat, m.ecart])).toEqual([
      ['A', 'vendue', 100],
      ['N', 'nouvelle', -10],
    ]);
  });

  it('écrit le moment de la visite', () => {
    const m = new Date(2026, 11, 29, 10, 0);
    expect(texteVisite(new Date(2026, 11, 29, 8, 5).toISOString(), m)).toBe('aujourd’hui 08:05');
    expect(texteVisite(new Date(2026, 11, 28, 18, 40).toISOString(), m)).toBe('hier 18:40');
    expect(texteVisite(new Date(2026, 10, 2, 18, 40).toISOString(), m)).toBe('02/11 18:40');
  });
});
