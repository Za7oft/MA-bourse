import { describe, expect, it } from 'vitest';
import {
  actionsRachetables,
  dividendeParAction,
  planDeVentes,
  prixPourRecuperer,
  prixRachatEquilibre,
  quantitePourRecuperer,
  venteSimulee,
  type ContexteSimulation,
} from './simulateur';
import type { Transaction } from './types';

const sansFrais = { fixe: 0, pourcent: 0, minimum: 0, change: 0 };
const ctx = (o: Partial<ContexteSimulation> = {}): ContexteSimulation => ({
  quantite: 20,
  pru: 100,
  investi: 2000,
  typeCompte: 'PEA',
  tarif: sansFrais,
  tauxTTF: 0,
  tauxImpot: 0,
  dividende: { brut: 0, net: 0 },
  ...o,
});

describe('simulateur de vente', () => {
  it('exemple de la feuille de route : 20 à 100 €, cours 160 €, il faut en vendre 13', () => {
    expect(quantitePourRecuperer(ctx(), 160, 1)).toBe(13);
  });
  it('impôt et frais sur un compte-titres', () => {
    const c = ctx({ typeCompte: 'CTO', tauxImpot: 0.314, tarif: { ...sansFrais, pourcent: 0.25 } });
    const v = venteSimulee(c, 10, 150);
    expect(v.frais).toBe(3.75);
    expect(v.plusValue).toBe(496.25);
    expect(v.impot).toBe(155.82);
    expect(v.net).toBe(1340.43);
    // Il faut vendre davantage quand on compte l'impôt.
    expect(quantitePourRecuperer(c, 160, 1)).toBe(15);
  });
  it('prix pour récupérer la mise en vendant 10 actions', () => {
    expect(prixPourRecuperer(ctx(), 10, 1)).toBe(200);
  });
  it('rachat avec frais', () => {
    const c = ctx({ tarif: { ...sansFrais, pourcent: 1 } });
    expect(actionsRachetables(c, 1000, 100)).toBe(9);
    expect(prixRachatEquilibre(c, 1000, 10)).toBe(99.01);
  });
  it('plan de ventes : mise restante', () => {
    const p = planDeVentes(ctx(), [
      { quantite: 5, prix: 160 },
      { quantite: 8, prix: 200 },
    ]);
    expect(p.map((e) => [e?.reste, e?.miseRestante])).toEqual([
      [15, 1200],
      [7, -400],
    ]);
  });
  it('dividende par action selon les actions détenues le jour du versement', () => {
    const t = (id: string, type: Transaction['type'], date: string, quantite: number, prix: number, frais = 0) =>
      ({ id, compteId: 'c', ticker: 'X', nom: '', type, date, quantite, prix, frais }) as Transaction;
    const d = dividendeParAction(
      [
        t('a', 'achat', '2025-01-01', 10, 10),
        t('d1', 'dividende', '2026-03-01', 0, 10, 3.14),
        t('a2', 'achat', '2026-04-01', 10, 10),
        t('d2', 'dividende', '2026-09-01', 0, 20, 6.28),
      ],
      'c',
      'X',
      '2026',
    );
    expect(d).toEqual({ brut: 2, net: 1.372 });
  });
});
