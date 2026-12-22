import { describe, expect, it } from 'vitest';
import { adresseLecture, codeGoogle, formuleGoogle, lireCase, partieColonne } from './coursGoogle';

describe('cours par Google Sheets', () => {
  it('traduit les codes pour Google', () => {
    expect(codeGoogle('AI.PA')).toBe('EPA:AI');
    expect(codeGoogle('sap.de')).toBe('ETR:SAP');
    expect(codeGoogle('AAPL')).toBe('AAPL');
    expect(codeGoogle('FR0000120073')).toBeNull();
    expect(codeGoogle('X.ZZ')).toBeNull();
  });

  it('fabrique une formule sans virgule ni point-virgule', () => {
    const { formule, refuses } = formuleGoogle(['AI.PA', 'AAPL', 'AI.PA', 'FR0000120073'], ';');
    expect(formule).toBe(
      '="v2"&"~@MAJ="&TEXT(NOW();"dd/mm/yyyy hh:mm")&"~AAPL="&IFERROR(GOOGLEFINANCE("AAPL"))&"="&IFERROR(GOOGLEFINANCE("AAPL";"name"))&"~AI.PA="&IFERROR(GOOGLEFINANCE("EPA:AI"))&"="&IFERROR(GOOGLEFINANCE("EPA:AI";"name"))&' +
        partieColonne(';'),
    );
    // Codes tapés à la main dans la colonne A, à partir de A3.
    expect(partieColonne(';')).toContain('MAP(A3:A200;LAMBDA(x;LET(leCode;UPPER(REGEXREPLACE(x&"";"\\s";""))');
    expect(partieColonne(';')).not.toMatch(/TRIM|\bcode;|\bbase;/);
    expect(partieColonne(';')).toContain('REGEXEXTRACT(leCode;"\\.([A-Z]+)$")');
    expect(partieColonne(';')).toContain('SWITCH(leSuffixe;"PA";"EPA";"DE";"ETR"');
    expect(partieColonne(',')).not.toContain(';');
    expect(formuleGoogle(['AAPL'], ',').formule).toContain('GOOGLEFINANCE("AAPL","name")');
    expect(refuses).toEqual(['FR0000120073']);
  });

  it('lit l’ancienne formule, en français comme en anglais', () => {
    expect(lireCase('"AAPL=337,76 AI.PA=182.18 X.PA= Y.PA=0,0012"\n')).toEqual({
      cours: { AAPL: 337.76, 'AI.PA': 182.18, 'Y.PA': 0.0012 },
      noms: {},
      presents: ['AAPL', 'AI.PA', 'X.PA', 'Y.PA'],
      virgule: true,
      avecNoms: false,
      calculeeA: null,
    });
  });

  it('lit la formule avec les noms', () => {
    expect(lireCase('"v2~AAPL=337,76=Apple Inc~AI.PA=182,18=L\'Air Liquide S.A.~X.PA==~Y.PA=1,5="\n')).toEqual({
      cours: { AAPL: 337.76, 'AI.PA': 182.18, 'Y.PA': 1.5 },
      noms: { AAPL: 'Apple Inc', 'AI.PA': "L'Air Liquide S.A." },
      presents: ['AAPL', 'AI.PA', 'X.PA', 'Y.PA'],
      virgule: true,
      avecNoms: true,
      calculeeA: null,
    });
  });

  it('comprend les liens de partage et de publication', () => {
    expect(
      adresseLecture('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/edit?usp=sharing'),
    ).toBe(
      'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/gviz/tq?tqx=out:csv&headers=0&range=A1',
    );
    expect(adresseLecture('https://docs.google.com/spreadsheets/d/e/2PACX-1vAbc/pubhtml')).toBe(
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vAbc/pub?output=csv&range=A1',
    );
    expect(adresseLecture('https://exemple.fr')).toBeNull();
  });
});

describe('heure de calcul de la feuille', () => {
  it('lit @MAJ et garde les cours', async () => {
    const { lireCase, formuleGoogle } = await import('./coursGoogle');
    expect(formuleGoogle(['AI.PA']).formule).toContain('"~@MAJ="&TEXT(NOW();"dd/mm/yyyy hh:mm")');
    const r = lireCase('"v2~@MAJ=21/12/2026 17:12~AI.PA=182,18=Air Liquide"');
    expect(r.cours).toEqual({ 'AI.PA': 182.18 });
    expect(r.noms).toEqual({ 'AI.PA': 'Air Liquide' });
    expect(new Date(r.calculeeA!).getHours()).toBe(17);
  });
});
