import { describe, expect, it } from 'vitest';
import { calculerPositions, calculerResume } from './portfolio';
import type { Transaction } from './types';

let n = 0;
const tx = (t: Omit<Transaction, 'id' | 'nom' | 'compteId'> & { compteId?: string }): Transaction => ({
  id: String(n++),
  nom: '',
  compteId: 'cto',
  ...t,
});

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
    ).toThrow(/seulement 0 sur ce compte/);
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

describe('comptes', () => {
  it('sépare la même action détenue dans deux comptes, chacune avec son PRU', () => {
    const pos = calculerPositions(
      [
        tx({ compteId: 'pea', date: '2026-01-01', type: 'achat', ticker: 'AI', quantite: 10, prix: 100, frais: 0 }),
        tx({ compteId: 'cto', date: '2026-01-02', type: 'achat', ticker: 'AI', quantite: 10, prix: 140, frais: 0 }),
      ],
      { AI: 150 },
    );
    expect(pos).toHaveLength(2);
    expect(pos.find((p) => p.compteId === 'pea')!.pru).toBe(100);
    expect(pos.find((p) => p.compteId === 'cto')!.pru).toBe(140);
  });

  it('refuse de vendre dans un compte des actions détenues dans l’autre', () => {
    expect(() =>
      calculerPositions(
        [
          tx({ compteId: 'pea', date: '2026-01-01', type: 'achat', ticker: 'AI', quantite: 10, prix: 100, frais: 0 }),
          tx({ compteId: 'cto', date: '2026-02-01', type: 'vente', ticker: 'AI', quantite: 5, prix: 120, frais: 0 }),
        ],
        {},
      ),
    ).toThrow();
  });

  it('compte versements, retraits et frais de compte à part', () => {
    const txs = [
      tx({ date: '2026-01-01', type: 'versement', ticker: '', quantite: 0, prix: 5000, frais: 0 }),
      tx({ date: '2026-01-02', type: 'achat', ticker: 'AI', quantite: 10, prix: 100, frais: 2.5 }),
      tx({ date: '2026-06-01', type: 'frais_compte', ticker: '', quantite: 0, prix: 30, frais: 0 }),
      tx({ date: '2026-07-01', type: 'retrait', ticker: '', quantite: 0, prix: 1000, frais: 0 }),
    ];
    const r = calculerResume(calculerPositions(txs, {}), txs);
    expect(r).toMatchObject({ versements: 5000, retraits: 1000, fraisCompte: 30, fraisOperations: 2.5, investi: 1002.5 });
  });
});
