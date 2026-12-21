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

describe('rendement des ventes', () => {
  it('au PRU et avec la ligne choisie', async () => {
    const { rendementVentes } = await import('./performance');
    const t = [
      { id: 'a', compteId: 'c', ticker: 'X', type: 'achat', date: '2026-01-01', quantite: 10, prix: 100, frais: 0 },
      { id: 'b', compteId: 'c', ticker: 'X', type: 'achat', date: '2026-02-01', quantite: 10, prix: 140, frais: 0 },
      {
        id: 'v',
        compteId: 'c',
        ticker: 'X',
        type: 'vente',
        date: '2026-03-01',
        quantite: 10,
        prix: 150,
        frais: 0,
        affectations: [{ achatId: 'a', quantite: 10 }],
      },
    ] as Transaction[];
    const r = rendementVentes(t, ['c']);
    expect(r.pvPru).toBe(300);
    expect(r.coutPru).toBe(1200);
    expect(r.pctPru).toBe(0.25);
    expect(r.pvLignes).toBe(500);
    expect(r.pctLignes).toBe(0.5);
    expect(rendementVentes(t, ['c'], '2025').ventes).toBe(0);
  });
});

describe('une seule ligne d’achat', () => {
  it('est choisie d’office pour la vente', async () => {
    const { detailPosition } = await import('./portfolio');
    const t = [
      { id: 'a', compteId: 'c', ticker: 'X', type: 'achat', date: '2026-01-01', quantite: 10, prix: 100, frais: 0 },
      { id: 'v', compteId: 'c', ticker: 'X', type: 'vente', date: '2026-03-01', quantite: 4, prix: 150, frais: 0 },
      { id: 'b', compteId: 'c', ticker: 'X', type: 'achat', date: '2026-04-01', quantite: 10, prix: 140, frais: 0 },
      { id: 'w', compteId: 'c', ticker: 'X', type: 'vente', date: '2026-05-01', quantite: 4, prix: 150, frais: 0 },
    ] as Transaction[];
    const d = detailPosition(t, 'c', 'X');
    expect(d.ventes[0].plusValueLignes).toBe(200);
    expect(d.ventes[1].plusValueLignes).toBe(null);
  });
});
