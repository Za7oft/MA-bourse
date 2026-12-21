import { describe, expect, it } from 'vitest';
import { heureCours, normaliserRelais } from './coursAuto';
// @ts-expect-error : module JavaScript du relais (dossier api), sans types
import { codeStooq, plusieursCours, rechercheYahoo } from '../api/_yahoo.js';

const reponse = (status: number, corps: unknown) => Promise.resolve(new Response(JSON.stringify(corps), { status }));

describe('cours automatiques', () => {
  it('nettoie l’adresse du relais', () => {
    expect(normaliserRelais(' ma-bourse.vercel.app/ ')).toBe('https://ma-bourse.vercel.app');
    expect(normaliserRelais('https://x.vercel.app/api')).toBe('https://x.vercel.app');
    expect(normaliserRelais('')).toBe('');
  });

  it('écrit l’heure du cours, avec la date si ce n’est pas aujourd’hui', () => {
    const maintenant = new Date(2026, 11, 21, 18, 0);
    expect(heureCours(new Date(2026, 11, 21, 17, 35).getTime(), maintenant)).toBe('17:35');
    expect(heureCours(new Date(2026, 11, 19, 17, 35).getTime(), maintenant)).toBe('19/12 17:35');
  });

  it('le relais traduit les codes pour Stooq et lit son fichier', async () => {
    expect(codeStooq('AI.PA')).toEqual({ code: 'ai.fr', devise: 'EUR' });
    expect(codeStooq('SAP.DE')).toEqual({ code: 'sap.de', devise: 'EUR' });
    expect(codeStooq('AAPL')).toEqual({ code: 'aapl.us', devise: 'USD' });
    const chercher = (url: string) =>
      Promise.resolve(
        new Response(
          url.includes('ai.fr')
            ? 'Symbol,Date,Time,Open,High,Low,Close,Volume\nAI.FR,2026-12-18,17:35:12,181,183,180,182.18,1000\n'
            : 'Symbol,Date,Time,Open,High,Low,Close,Volume\nX.FR,N/D,N/D,N/D,N/D,N/D,N/D,N/D\n',
        ),
      );
    const r = await plusieursCours(['AI.PA'], chercher);
    expect(r.cours['AI.PA']).toMatchObject({ prix: 182.18, devise: 'EUR', place: 'Stooq' });
    expect(new Date(r.cours['AI.PA'].heure).toISOString()).toBe('2026-12-18T16:35:12.000Z');
  });

  it('le relais lit les cours de Yahoo et signale les codes inconnus', async () => {
    const chercher = (url: string) =>
      url.includes('AI.PA')
        ? reponse(200, { chart: { result: [{ meta: { regularMarketPrice: 182.18, currency: 'EUR', regularMarketTime: 1797611717, fullExchangeName: 'Paris', longName: "L'Air Liquide S.A." } }] } })
        : reponse(404, { chart: { result: null, error: { code: 'Not Found' } } });
    const r = await plusieursCours(['AI.PA', 'INCONNU.PA', 'AI.PA', 'pas bon !'], chercher);
    expect(r.cours['AI.PA']).toEqual({ prix: 182.18, devise: 'EUR', heure: 1797611717000, place: 'Paris', nom: "L'Air Liquide S.A." });
    expect(r.erreurs).toEqual({ 'INCONNU.PA': 'introuvable' });
  });

  it('le relais cherche par nom ou ISIN et ne garde que les actions et fonds', async () => {
    const chercher = () =>
      reponse(200, {
        quotes: [
          { symbol: 'AI.PA', longname: "L'Air Liquide S.A.", exchDisp: 'Paris', quoteType: 'EQUITY' },
          { symbol: 'AI=F', shortname: 'Contrat', exchDisp: 'CME', quoteType: 'FUTURE' },
        ],
      });
    expect(await rechercheYahoo('FR0000120073', chercher)).toEqual([{ code: 'AI.PA', nom: "L'Air Liquide S.A.", place: 'Paris', type: 'EQUITY' }]);
  });
});
