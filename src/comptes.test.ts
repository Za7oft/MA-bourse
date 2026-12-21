import { describe, expect, it } from 'vitest';
import { avisEligibilitePea, etatPea, isinValide } from './comptes';
import { valider } from './storage';
import type { Transaction } from './types';

describe('code ISIN', () => {
  it('reconnaît des codes valides', () => {
    for (const c of ['FR0000120073', 'US0378331005', 'LU1681043599', 'IE00B4L5Y983']) expect(isinValide(c)).toBe(true);
  });
  it('repère une faute de frappe', () => {
    expect(isinValide('FR0000120074')).toBe(false);
    expect(isinValide('FR000012007')).toBe(false);
  });
});

describe('éligibilité PEA', () => {
  it('alerte pour une action américaine', () => {
    const a = avisEligibilitePea('US0378331005');
    expect(a.niveau).toBe('alerte');
    expect(a.niveau === 'alerte' && a.message).toMatch(/américaine/);
  });
  it('accepte une action française', () => expect(avisEligibilitePea('FR0000120073').niveau).toBe('ok'));
  it('demande de vérifier un fonds irlandais ou luxembourgeois', () => {
    expect(avisEligibilitePea('LU1681043599').niveau).toBe('info');
  });
  it('invite à saisir le code s’il manque', () => expect(avisEligibilitePea(undefined).niveau).toBe('info'));
});

describe('suivi du PEA', () => {
  const versement = (prix: number): Transaction => ({
    id: 'v', compteId: 'pea', date: '2022-01-01', type: 'versement', ticker: '', nom: '', quantite: 0, prix, frais: 0,
  });
  it('calcule la date des 5 ans et le plafond restant', () => {
    const e = etatPea({ id: 'pea', nom: 'PEA', type: 'PEA', dateOuverture: '2022-03-15' }, [versement(20000)], new Date(2026, 11, 20));
    expect(e.dateCinqAns).toBe('2027-03-15');
    expect(e.cinqAnsAtteints).toBe(false);
    expect(e.resteAVerser).toBe(130000);
  });
  it('signale les 5 ans atteints', () => {
    const e = etatPea({ id: 'pea', nom: 'PEA', type: 'PEA', dateOuverture: '2020-01-10' }, [], new Date(2026, 11, 20));
    expect(e.cinqAnsAtteints).toBe(true);
  });
});

describe('anciennes sauvegardes', () => {
  it('rattache les opérations d’avant les comptes à un « Compte principal »', () => {
    const d = valider({
      version: 1,
      transactions: [{ id: '1', date: '2026-01-01', type: 'achat', ticker: 'AI', nom: '', quantite: 1, prix: 1, frais: 0 }],
      cours: {},
    });
    expect(d.comptes).toEqual([{ id: 'compte-principal', nom: 'Compte principal', type: 'CTO' }]);
    expect(d.transactions[0].compteId).toBe('compte-principal');
  });
  it('refuse un fichier qui n’est pas une sauvegarde', () => {
    expect(() => valider({ hello: 1 })).toThrow(/pas une sauvegarde/);
  });
});

describe('tri des opérations', () => {
  const op = (id: string, ticker: string, date: string, ordre?: number): Transaction => ({
    id, compteId: 'c', date, type: 'achat', ticker, nom: '', quantite: 0, prix: 1, frais: 0, ordre,
  });
  const liste = [op('a', 'TTE', '2026-05-01', 2), op('b', 'AI', '2020-01-01', 1), op('c', 'BNP', '2026-01-01'), op('d', 'TTE', '2017-01-01', 0)];
  it('garde l’ordre du tableau, puis les opérations ajoutées à la main', async () => {
    const { trierOperations } = await import('./types');
    expect(trierOperations(liste, 'tableau').map((t) => t.id)).toEqual(['d', 'b', 'a', 'c']);
    expect(trierOperations(liste, 'action').map((t) => t.id)).toEqual(['b', 'c', 'd', 'a']);
    expect(trierOperations(liste, 'date', true).map((t) => t.id)).toEqual(['a', 'c', 'b', 'd']);
  });
});

import { calculerFrais, placeDuCode, tarifPour } from './frais';

describe('frais par défaut', () => {
  const cto = { id: 'c', nom: 'CTO', type: 'CTO' as const };
  const pea = { id: 'p', nom: 'PEA', type: 'PEA' as const };

  it('devine la place d’après le code', () => {
    expect(placeDuCode('TTE.PA')).toBe('paris');
    expect(placeDuCode('CON.DE')).toBe('allemagne');
    expect(placeDuCode('ASML.AS')).toBe('europe');
    expect(placeDuCode('AAPL')).toBe('usa');
    expect(placeDuCode('XYZ', 'FR0000120271')).toBe('paris');
  });

  it('0,25 % par défaut sur le compte-titres, rien sur le PEA tant que rien n’est saisi', () => {
    expect(tarifPour(undefined, cto, 'paris').pourcent).toBe(0.25);
    expect(tarifPour(undefined, pea, 'paris').pourcent).toBe(0);
    const saisi = { fixe: 1, pourcent: 0.1, minimum: 2, change: 0.5 };
    expect(tarifPour({ tarifs: { p: { usa: saisi } }, tauxTTF: 0.4 }, pea, 'usa')).toEqual(saisi);
  });

  it('applique minimum, part fixe, change et taxe (achats seulement)', () => {
    const t = { fixe: 1, pourcent: 0.1, minimum: 2, change: 0.5 };
    // 500 € : 1 + 0,50 = 1,50 → minimum 2 ; change 2,50 ; taxe 2
    expect(calculerFrais(500, t, { achat: true, ttf: true, tauxTTF: 0.4 })).toEqual({ courtage: 2, change: 2.5, ttf: 2, total: 6.5 });
    expect(calculerFrais(500, t, { achat: false, ttf: true, tauxTTF: 0.4 }).ttf).toBe(0);
    // 3 057 € à 0,25 % = 7,64 €
    expect(calculerFrais(3057.3, { fixe: 0, pourcent: 0.25, minimum: 0, change: 0 }, { achat: true, ttf: false, tauxTTF: 0.4 }).total).toBe(7.64);
  });
});

import { lireCsvBce } from './taux';

describe('taux de la Banque centrale européenne', () => {
  it('lit la dernière observation du fichier', () => {
    const csv = 'KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE\n' +
      'EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-06-11,1.1432\nEXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-06-12,1.1501\n';
    expect(lireCsvBce(csv)).toEqual({ date: '2026-06-12', taux: 1.1501 });
    expect(lireCsvBce('')).toBeNull();
  });
});
