import { describe, expect, it } from 'vitest';
import { adresseLecture, codeGoogle, formuleGoogle, lireCase } from './coursGoogle';

describe('cours par Google Sheets', () => {
  it('traduit les codes pour Google', () => {
    expect(codeGoogle('AI.PA')).toBe('EPA:AI');
    expect(codeGoogle('sap.de')).toBe('ETR:SAP');
    expect(codeGoogle('AAPL')).toBe('AAPL');
    expect(codeGoogle('FR0000120073')).toBeNull();
    expect(codeGoogle('X.ZZ')).toBeNull();
  });

  it('fabrique une formule sans virgule ni point-virgule', () => {
    const { formule, refuses } = formuleGoogle(['AI.PA', 'AAPL', 'AI.PA', 'FR0000120073']);
    expect(formule).toBe('="AAPL="&IFERROR(GOOGLEFINANCE("AAPL"))&" AI.PA="&IFERROR(GOOGLEFINANCE("EPA:AI"))');
    expect(formule).not.toMatch(/[,;]/);
    expect(refuses).toEqual(['FR0000120073']);
  });

  it('lit la case, en français comme en anglais', () => {
    expect(lireCase('"AAPL=337,76 AI.PA=182.18 X.PA= Y.PA=0,0012"\n')).toEqual({
      cours: { AAPL: 337.76, 'AI.PA': 182.18, 'Y.PA': 0.0012 },
      presents: ['AAPL', 'AI.PA', 'X.PA', 'Y.PA'],
    });
  });

  it('comprend les liens de partage et de publication', () => {
    expect(adresseLecture('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/edit?usp=sharing')).toBe(
      'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/gviz/tq?tqx=out:csv&headers=0&range=A1',
    );
    expect(adresseLecture('https://docs.google.com/spreadsheets/d/e/2PACX-1vAbc/pubhtml')).toBe(
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vAbc/pub?output=csv&range=A1',
    );
    expect(adresseLecture('https://exemple.fr')).toBeNull();
  });
});
