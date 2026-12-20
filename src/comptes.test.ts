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
