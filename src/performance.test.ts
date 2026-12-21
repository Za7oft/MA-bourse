import { describe, expect, it } from 'vitest';
import { latenteApresImpot } from './performance';
import type { Position, Transaction } from './types';

const pos = (pv: number): Position =>
  ({ compteId: 'c', ticker: 'X', quantite: 10, investi: 1000, plusValueLatente: pv }) as Position;
const achats = (date: string) =>
  [{ id: '1', compteId: 'c', ticker: 'X', type: 'achat', date, quantite: 10, prix: 100, frais: 0 }] as Transaction[];

describe('plus-value latente après impôt', () => {
  it('CTO : abattement 65 % au barème pour des actions de plus de 8 ans', () => {
    const r = latenteApresImpot([pos(1000)], achats('2010-01-01'), 'CTO', 11, { aujourdhui: '2026-12-21' });
    expect(r.abattement).toBe(650);
    expect(r.impotFlat).toBe(314);
    expect(r.impotBareme).toBe(224.5);
  });
  it('CTO : actions récentes, pas d’abattement', () => {
    const r = latenteApresImpot([pos(1000)], achats('2024-01-01'), 'CTO', 11, { aujourdhui: '2026-12-21' });
    expect(r.impotBareme).toBe(296);
  });
  it('PEA de plus de 5 ans : prélèvements sociaux seulement', () => {
    const r = latenteApresImpot([pos(1000)], achats('2024-01-01'), 'PEA', 11, {
      aujourdhui: '2026-12-21',
      peaPlusDe5Ans: true,
    });
    expect(r.netFlat).toBe(814);
  });
});

describe('frais avec palier', () => {
  it('0,5 % sous 2 000 €, 0,25 % au-dessus', async () => {
    const { calculerFrais } = await import('./frais');
    const t = { fixe: 0, pourcent: 0.25, minimum: 0, change: 0, seuil: 2000, pourcentSousSeuil: 0.5 };
    const o = { achat: true, ttf: false, tauxTTF: 0 };
    expect(calculerFrais(1000, t, o).total).toBe(5);
    expect(calculerFrais(4000, t, o).total).toBe(10);
  });
});
