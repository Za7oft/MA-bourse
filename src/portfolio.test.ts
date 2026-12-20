import { describe, expect, it } from 'vitest';
import { calculerPositions, calculerResume } from './portfolio';
import type { Transaction } from './types';

let n = 0;
const tx = (t: Omit<Transaction, 'id' | 'nom'>): Transaction => ({ id: String(n++), nom: '', ...t });

describe('calculerPositions', () => {
  it('calcule le PRU frais inclus sur plusieurs achats', () => {
    const [p] = calculerPositions(
      [
        tx({ date: '2026-01-01', type: 'achat', ticker: 'AI', quantite: 10, prix: 100, frais: 5 }),
        tx({ date: '2026-02-01', type: 'achat', ticker: 'AI', quantite: 10, prix: 120, frais: 5 }),
      ],
      { AI: 130 },
    );
    expect(p.quantite).toBe(20);
    expect(p.investi).toBe(2210);
    expect(p.pru).toBeCloseTo(110.5);
    expect(p.valeur).toBe(2600);
    expect(p.plusValueLatente).toBe(390);
  });

  it('réalise la plus-value au PRU lors d’une vente partielle', () => {
    const [p] = calculerPositions(
      [
        tx({ date: '2026-01-01', type: 'achat', ticker: 'AI', quantite: 10, prix: 100, frais: 0 }),
        tx({ date: '2026-03-01', type: 'vente', ticker: 'AI', quantite: 4, prix: 150, frais: 2 }),
      ],
      {},
    );
    expect(p.quantite).toBe(6);
    expect(p.pru).toBe(100);
    expect(p.plusValueRealisee).toBe(198);
    expect(p.coursActuel).toBeNull();
  });

  it('refuse une vente supérieure aux titres détenus', () => {
    expect(() =>
      calculerPositions(
        [tx({ date: '2026-01-01', type: 'vente', ticker: 'AI', quantite: 1, prix: 10, frais: 0 })],
        {},
      ),
    ).toThrow(/seulement 0/);
  });

  it('cumule les dividendes nets et le résumé', () => {
    const txs = [
      tx({ date: '2026-01-01', type: 'achat', ticker: 'AI', quantite: 10, prix: 100, frais: 0 }),
      tx({ date: '2026-05-01', type: 'dividende', ticker: 'AI', quantite: 0, prix: 30, frais: 9 }),
    ];
    const pos = calculerPositions(txs, {});
    const r = calculerResume(pos, txs);
    expect(r.dividendes).toBe(21);
    expect(r.valeur).toBe(1000);
    expect(r.coursManquants).toEqual(['AI']);
  });
});
