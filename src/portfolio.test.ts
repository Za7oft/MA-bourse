import { describe, expect, it } from 'vitest';
import {
  appliquerModifications,
  calculerPositions,
  calculerResume,
  calculerDividendes,
  detailPosition,
} from './portfolio';
import { reprendreQuantites, type Donnees } from './storage';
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
      calculerPositions([tx({ date: '2026-01-01', type: 'vente', ticker: 'AI', quantite: 1, prix: 10, frais: 0 })], {}),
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
    expect(r).toMatchObject({
      versements: 5000,
      retraits: 1000,
      fraisCompte: 30,
      fraisOperations: 2.5,
      investi: 1002.5,
    });
  });
});

describe('lignes d’une action', () => {
  it('donne chaque achat et chaque vente, avec la plus-value au PRU (exemple de la feuille de route)', () => {
    const d = detailPosition(
      [
        tx({ date: '2026-01-01', type: 'achat', ticker: 'X', quantite: 10, prix: 100, frais: 0 }),
        tx({ date: '2026-02-01', type: 'achat', ticker: 'X', quantite: 10, prix: 140, frais: 0 }),
        tx({ date: '2026-03-01', type: 'vente', ticker: 'X', quantite: 10, prix: 150, frais: 0 }),
        tx({ date: '2026-04-01', type: 'vente', ticker: 'X', quantite: 0, prix: 160, frais: 0 }),
        tx({ date: '2026-01-01', type: 'achat', ticker: 'Y', quantite: 5, prix: 1, frais: 0 }),
      ],
      'cto',
      'X',
    );
    expect(d.achats.map((a) => a.coutUnitaire)).toEqual([100, 140]);
    expect(d.ventes).toHaveLength(1);
    expect(d.ventes[0].pru).toBe(120);
    expect(d.ventes[0].plusValuePru).toBe(300);
    expect(d.incompletes).toHaveLength(1);
  });
});

describe('appliquerModifications', () => {
  it('garde les modifications valables et signale les autres', () => {
    const achat = tx({ date: '2026-01-01', type: 'achat', ticker: 'X', quantite: 0, prix: 10, frais: 0 });
    const vente = tx({ date: '2026-02-01', type: 'vente', ticker: 'X', quantite: 0, prix: 12, frais: 0 });
    const r1 = appliquerModifications([achat, vente], [{ ...vente, quantite: 5 }]);
    expect(r1.erreurs[vente.id]).toMatch(/seulement 0/);
    expect(r1.transactions[1].quantite).toBe(0);
    // Achat et vente complétés ensemble : les deux passent.
    const r2 = appliquerModifications(
      [achat, vente],
      [
        { ...vente, quantite: 5 },
        { ...achat, quantite: 5 },
      ],
    );
    expect(r2.erreurs).toEqual({});
    expect(r2.transactions.map((t) => t.quantite)).toEqual([5, 5]);
  });
});

describe('reprendreQuantites', () => {
  it('recopie les quantités déjà saisies dans le fichier restauré', () => {
    const donnees = (compteId: string, q: number[]): Donnees => ({
      version: 2,
      comptes: [{ id: compteId, nom: 'CTO', type: 'CTO' }],
      cours: {},
      transactions: [
        { ...tx({ date: '2026-01-01', type: 'achat', ticker: 'X', quantite: q[0], prix: 10, frais: q[0] }), compteId },
        { ...tx({ date: '2026-02-01', type: 'achat', ticker: 'X', quantite: q[1], prix: 10, frais: 0 }), compteId },
        { ...tx({ date: '2026-03-01', type: 'achat', ticker: 'Y', quantite: q[2], prix: 10, frais: 0 }), compteId },
      ],
    });
    const anciennes = donnees('a', [3, 4, 0]);
    anciennes.transactions[1].date = '2025-06-01'; // date corrigée dans l'application
    anciennes.transactions.push({
      ...tx({ date: '2026-04-01', type: 'vente', ticker: 'X', quantite: 2, prix: 12, frais: 0 }),
      compteId: 'a',
      affectations: [{ achatId: anciennes.transactions[0].id, quantite: 2 }],
    });
    const nouvelles = donnees('b', [0, 0, 0]);
    nouvelles.transactions.push({
      ...tx({ date: '2026-04-01', type: 'vente', ticker: 'X', quantite: 0, prix: 12, frais: 0 }),
      compteId: 'b',
    });
    const { donnees: d, reprises } = reprendreQuantites(nouvelles, anciennes);
    expect(reprises).toBe(3);
    expect(d.transactions.map((t) => t.quantite)).toEqual([3, 4, 0, 2]);
    expect(d.transactions[3].affectations).toEqual([{ achatId: d.transactions[0].id, quantite: 2 }]);
    expect(d.transactions[0].frais).toBe(3);
    expect(d.transactions[0].compteId).toBe('b');
    expect(d.transactions[1].date).toBe('2025-06-01');
  });
});

describe('plus-value par ligne d’achat choisie', () => {
  const a1 = tx({ date: '2026-01-01', type: 'achat', ticker: 'X', quantite: 10, prix: 100, frais: 0 });
  const a2 = tx({ date: '2026-02-01', type: 'achat', ticker: 'X', quantite: 10, prix: 140, frais: 0 });
  const vente = (affectations: Transaction['affectations'], frais = 0) =>
    tx({ date: '2026-03-01', type: 'vente', ticker: 'X', quantite: 10, prix: 150, frais, affectations });
  const pv = (v: Transaction) => detailPosition([a1, a2, v], 'cto', 'X').ventes[0];

  it('exemple de la feuille de route : +500 (1re ligne), +100 (2e ligne), +300 (PRU)', () => {
    expect(pv(vente([{ achatId: a1.id, quantite: 10 }])).plusValueLignes).toBe(500);
    expect(pv(vente([{ achatId: a2.id, quantite: 10 }])).plusValueLignes).toBe(100);
    const v = pv(
      vente([
        { achatId: a1.id, quantite: 5 },
        { achatId: a2.id, quantite: 5 },
      ]),
    );
    expect(v.plusValueLignes).toBe(300);
    expect(v.plusValuePru).toBe(300);
    expect(v.aRevoir).toBeNull();
  });

  it('compte les frais d’achat et de vente, au prorata pour une partie de ligne', () => {
    const b = tx({ date: '2026-01-01', type: 'achat', ticker: 'X', quantite: 10, prix: 100, frais: 10 });
    const v = tx({
      date: '2026-03-01',
      type: 'vente',
      ticker: 'X',
      quantite: 4,
      prix: 150,
      frais: 2,
      affectations: [{ achatId: b.id, quantite: 4 }],
    });
    const [l] = detailPosition([b, v], 'cto', 'X').ventes;
    // (4 × 150 − 2) − (4 × 100 + 4 de frais d'achat) = 598 − 404
    expect(l.plusValueLignes).toBeCloseTo(194);
  });

  it('signale un choix qui ne correspond pas à la vente', () => {
    expect(pv(vente([{ achatId: a1.id, quantite: 6 }])).aRevoir).toMatch(/6 actions choisies pour une vente de 10/);
    expect(pv(vente([{ achatId: 'disparu', quantite: 10 }])).aRevoir).toMatch(/n’existe plus/);
    expect(pv(vente(undefined)).plusValueLignes).toBeNull();
  });
});

describe('actions cotées en dollars', () => {
  const ctx = { deviseDe: (t: string) => (t === 'US' ? ('USD' as const) : ('EUR' as const)), tauxActuel: 1.2 };

  it('convertit le cours en dollars au taux du jour et sépare la part action / la part dollar', () => {
    // Achat de 10 à 100 € quand 1 € = 1,10 $ (soit 110 $ l'action). Aujourd'hui : 132 $ et 1 € = 1,20 $.
    const [p] = calculerPositions(
      [tx({ date: '2026-01-01', type: 'achat', ticker: 'US', quantite: 10, prix: 100, frais: 0, taux: 1.1 })],
      { US: 132 },
      ctx,
    );
    expect(p.devise).toBe('USD');
    expect(p.coursDevise).toBe(132);
    expect(p.coursActuel).toBeCloseTo(110); // 132 / 1,2
    expect(p.pruDevise).toBeCloseTo(110);
    expect(p.plusValueLatente).toBeCloseTo(100); // 1 100 − 1 000
    expect(p.partAction).toBeCloseTo(183.33); // (132 − 110) × 10 / 1,2
    expect(p.partDevise).toBeCloseTo(-83.33); // le dollar a baissé
  });

  it('PRU en dollars avec plusieurs taux, et inconnu s’il manque un taux', () => {
    const [p] = calculerPositions(
      [
        tx({ date: '2026-01-01', type: 'achat', ticker: 'US', quantite: 10, prix: 100, frais: 0, taux: 1.1 }),
        tx({ date: '2026-02-01', type: 'achat', ticker: 'US', quantite: 10, prix: 100, frais: 0, taux: 1.3 }),
        tx({ date: '2026-03-01', type: 'vente', ticker: 'US', quantite: 10, prix: 100, frais: 0 }),
      ],
      {},
      ctx,
    );
    expect(p.pruDevise).toBeCloseTo(120);
    const [q] = calculerPositions(
      [tx({ date: '2026-01-01', type: 'achat', ticker: 'US', quantite: 10, prix: 100, frais: 0 })],
      { US: 132 },
      ctx,
    );
    expect(q.pruDevise).toBeNull();
    expect(q.partAction).toBeNull();
  });
});

describe('montant des cessions', () => {
  it('additionne les ventes par année et par compte, brut et net', async () => {
    const { calculerCessions } = await import('./portfolio');
    const v = (id: string, compteId: string, date: string, quantite: number, prix: number, frais: number) =>
      ({ id, compteId, date, type: 'vente', ticker: 'X.PA', nom: '', quantite, prix, frais }) as Transaction;
    const r = calculerCessions([
      v('1', 'cto', '2026-03-01', 10, 150, 3.75),
      v('2', 'cto', '2026-05-01', 5, 20, 1),
      v('3', 'pea', '2026-06-01', 2, 50, 0),
      v('4', 'cto', '2025-06-01', 1, 10, 0),
      v('5', 'cto', '2026-07-01', 0, 99, 0),
    ]);
    expect(r).toEqual([
      { annee: '2026', compteId: 'cto', nbVentes: 2, brut: 1600, frais: 4.75, net: 1595.25 },
      { annee: '2026', compteId: 'pea', nbVentes: 1, brut: 100, frais: 0, net: 100 },
      { annee: '2025', compteId: 'cto', nbVentes: 1, brut: 10, frais: 0, net: 10 },
    ]);
  });
});

describe('+/- values imposables (CTO)', () => {
  const op = (
    id: string,
    type: 'achat' | 'vente',
    date: string,
    quantite: number,
    prix: number,
    extra: Partial<Transaction> = {},
  ) =>
    ({ id, compteId: 'cto', date, type, ticker: 'X.PA', nom: '', quantite, prix, frais: 0, ...extra }) as Transaction;

  it('abattement selon la durée, seulement pour les achats d’avant 2018', async () => {
    const { tauxAbattement } = await import('./portfolio');
    expect(tauxAbattement('2017-06-01', '2019-05-31')).toBe(0);
    expect(tauxAbattement('2017-06-01', '2019-06-01')).toBe(0.5);
    expect(tauxAbattement('2016-01-10', '2024-01-10')).toBe(0.65);
    expect(tauxAbattement('2018-01-01', '2030-01-01')).toBe(0);
  });

  it('PRU, premier acheté premier vendu pour la durée, et report des pertes', async () => {
    const { calculerPlusValuesFiscales } = await import('./portfolio');
    const r = calculerPlusValuesFiscales(
      [
        op('a1', 'achat', '2015-01-01', 10, 100),
        op('a2', 'achat', '2024-01-01', 10, 140),
        // PRU 120 ; vente de 10 à 150 : +300, actions de 2015 (plus de 8 ans) : 65 % d'abattement.
        op('v1', 'vente', '2025-03-01', 10, 150),
        // Autre action : perte de 200 en 2024.
        { ...op('b1', 'achat', '2023-01-01', 10, 50), ticker: 'Y.PA' },
        { ...op('b2', 'vente', '2024-06-01', 10, 30), ticker: 'Y.PA' },
        // Ventes d'un autre compte : ignorées.
        { ...op('p1', 'achat', '2023-01-01', 1, 10), compteId: 'pea' },
        { ...op('p2', 'vente', '2025-01-01', 1, 1000), compteId: 'pea' },
      ],
      ['cto'],
    );
    expect(r).toEqual([
      {
        annee: '2025',
        plusValue: 300,
        gains: 300,
        pertes: 0,
        plusValueAbattue: 105,
        pfu: { reportUtilise: 200, imposable: 100, reportRestant: 0 },
        bareme: { reportUtilise: 105, imposable: 0, reportRestant: 95 },
        incertain: false,
      },
      {
        annee: '2024',
        plusValue: -200,
        gains: 0,
        pertes: -200,
        plusValueAbattue: -200,
        pfu: { reportUtilise: 0, imposable: 0, reportRestant: 200 },
        bareme: { reportUtilise: 0, imposable: 0, reportRestant: 200 },
        incertain: false,
      },
    ]);
  });
});

describe('prix retrouvé à partir du PRU du courtier', () => {
  it('donne le prix de la ligne ancienne', async () => {
    const { prixPourPru, calculerPositions } = await import('./portfolio');
    const op = (id: string, type: 'achat' | 'vente', date: string, quantite: number, prix: number, frais = 0) =>
      ({ id, compteId: 'cto', date, type, ticker: 'X.PA', nom: '', quantite, prix, frais }) as Transaction;
    const txs = [
      op('vieux', 'achat', '2016-01-01', 100, 0),
      op('r', 'achat', '2025-01-01', 240, 16, 10),
      op('v', 'vente', '2025-06-01', 40, 30, 2),
    ];
    const prix = prixPourPru(txs, 'cto', 'X.PA', 'vieux', 20)!;
    const p = calculerPositions(
      txs.map((t) => (t.id === 'vieux' ? { ...t, prix } : t)),
      {},
    )[0];
    expect(p.pru).toBeCloseTo(20, 6);
    expect(prix).toBeCloseTo((20 * 340 - 240 * 16 - 10) / 100, 3);
  });
});

describe('impôt sur les plus-values', () => {
  it('flat tax et barème (prélèvements sociaux sans abattement)', async () => {
    const { impotPlusValues } = await import('./portfolio');
    const pv = {
      annee: '2025',
      plusValue: 1000,
      gains: 1000,
      pertes: 0,
      plusValueAbattue: 350,
      pfu: { reportUtilise: 0, imposable: 1000, reportRestant: 0 },
      bareme: { reportUtilise: 0, imposable: 350, reportRestant: 0 },
      incertain: false,
    };
    // Flat tax : 1000 × 31,4 %. Barème à 30 % : 350 × 30 % + 1000 × 18,6 %.
    expect(impotPlusValues(pv, 30)).toEqual({ flatTax: 314, bareme: 291, abattement: 650 });
  });
});

describe('dividende brut ou net', () => {
  it('calcule le brut et les prélèvements', async () => {
    const { brutEtRetenues } = await import('./portfolio');
    expect(brutEtRetenues(null, 68.6, 'CTO')).toEqual({ brut: 100, retenues: 31.4 });
    expect(brutEtRetenues(100, null, 'CTO')).toEqual({ brut: 100, retenues: 31.4 });
    expect(brutEtRetenues(100, 80, 'CTO')).toEqual({ brut: 100, retenues: 20 });
    expect(brutEtRetenues(null, 50, 'PEA')).toEqual({ brut: 50, retenues: 0 });
    expect(brutEtRetenues(50, 60, 'PEA')).toBeNull();
    expect(brutEtRetenues(null, null, 'PEA')).toBeNull();
  });
});

describe('calculerDividendes', () => {
  it('additionne brut, impôts et net par année et par compte', () => {
    const t = (date: string, prix: number, frais: number) =>
      ({ id: date, compteId: 'c', ticker: 'X.PA', type: 'dividende', date, quantite: 0, prix, frais }) as Transaction;
    const r = calculerDividendes([t('2026-05-01', 100, 31.4), t('2026-09-01', 50, 15.7), t('2025-05-01', 10, 0)]);
    expect(r.map((d) => [d.annee, d.brut, Math.round(d.retenues * 100) / 100])).toEqual([
      ['2026', 150, 47.1],
      ['2025', 10, 0],
    ]);
  });
});

describe('impôts des dividendes', () => {
  it('brut et net selon l’imposition', async () => {
    const { brutEtRetenues } = await import('./portfolio');
    expect(brutEtRetenues(null, 50, 'CTO', 'non_impose')).toEqual({ brut: 50, retenues: 0 });
    expect(brutEtRetenues(100, null, 'CTO', 'abattement', 15)).toEqual({ brut: 100, retenues: 46.4 });
  });
  it('flat tax et barème, crédit d’impôt', async () => {
    const { impotDividendes } = await import('./portfolio');
    const i = impotDividendes({ brutAbattement: 1000, brutSansAbattement: 100, retenueEtrangere: 15 }, 11);
    expect(i.acompte).toBe(140.8);
    expect(i.prelevementsSociaux).toBe(204.6);
    expect(i.credit).toBe(155.8);
    expect(i.abattement).toBe(400);
    expect(i.flatTax.solde).toBe(-15);
    expect(i.bareme.impot).toBe(77);
    expect(i.bareme.solde).toBe(-78.8);
  });
});

describe('gainAnnuelCto', () => {
  it('plus-value et dividendes, brut et net', async () => {
    const { gainAnnuelCto } = await import('./portfolio');
    const t = (id: string, type: Transaction['type'], date: string, quantite: number, prix: number, frais: number) =>
      ({ id, compteId: 'cto', ticker: 'X.PA', nom: '', type, date, quantite, prix, frais }) as Transaction;
    const g = gainAnnuelCto(
      [
        t('a', 'achat', '2025-01-02', 20, 100, 0),
        t('v', 'vente', '2026-03-01', 10, 150, 0),
        t('d', 'dividende', '2026-05-01', 0, 100, 31.4),
      ],
      ['cto'],
      '2026',
      11,
    );
    expect(g.plusValue).toBe(500);
    expect(g.brut).toBe(600);
    expect(g.investi).toBe(1000);
    // Flat tax : 500 − 157 + 68,6 − 0
    expect(g.netFlat).toBe(411.6);
    // Barème 11 % : 500 − (55 + 93) + 68,6 − (6,6 − 12,8)
    expect(g.netBareme).toBe(426.8);
  });
});
