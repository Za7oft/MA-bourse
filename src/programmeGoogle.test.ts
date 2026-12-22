import { describe, expect, it, vi } from 'vitest';
import { adresseProgramme, coursDuProgramme, TEXTE_PROGRAMME } from './programmeGoogle';

const URL_OK = 'https://script.google.com/macros/s/AKfycbx_abcdefghijklmnopqrstuvwxyz0123456789/exec';

describe('programme Google', () => {
  it('reconnaît l’adresse', () => {
    expect(adresseProgramme(URL_OK + '?x=1')).toBe(URL_OK);
    expect(adresseProgramme('https://docs.google.com/spreadsheets/d/x')).toBeNull();
  });

  it('envoie les codes et lit la réponse', async () => {
    const f = vi.fn(async (url: string) => {
      expect(decodeURIComponent(url.split('?c=')[1])).toBe('AI.PA=EPA:AI~MC.PA=EPA:MC');
      return new Response(
        JSON.stringify({ programme: 'ma-bourse', cours: { 'AI.PA': 182.5 }, noms: { 'AI.PA': 'Air Liquide' } }),
      );
    });
    vi.stubGlobal('fetch', f);
    const r = await coursDuProgramme(URL_OK, ['AI.PA', 'mc.pa', 'FR0000120073']);
    expect(r.cours).toEqual({ 'AI.PA': 182.5 });
    expect(r.refuses).toEqual(['FR0000120073']);
    vi.unstubAllGlobals();
  });

  it('le programme lui-même tourne (Google simulé)', () => {
    let formules: string[][] = [];
    const zone = {
      setFormulas: (f: string[][]) => (formules = f),
      getValues: () =>
        formules.map((l) => [
          l[0].includes('EPA:AI') ? 182.5 : '#N/A',
          l[0].includes('EPA:AI') ? 'Air Liquide' : '#N/A',
        ]),
    };
    const feuille = { clear: () => undefined, getRange: () => zone };
    let a1 = '="v2"&"ancienne"';
    const principale = {
      getName: () => 'Feuille 1',
      getRange: () => ({ getFormula: () => a1, setFormula: (f: string) => (a1 = f) }),
    };
    const google = {
      SpreadsheetApp: {
        getActive: () => ({
          getSheetByName: () => feuille,
          insertSheet: () => feuille,
          getNumSheets: () => 1,
          getSheets: () => [principale],
        }),
        flush: () => undefined,
      },
      LockService: { getScriptLock: () => ({ waitLock: () => undefined, releaseLock: () => undefined }) },
      Utilities: { sleep: () => undefined },
      ContentService: {
        createTextOutput: (t: string) => ({ setMimeType: () => t }),
        MimeType: { JSON: 'json', JAVASCRIPT: 'js' },
      },
    };
    const doGet = new Function(...Object.keys(google), TEXTE_PROGRAMME + '\nreturn doGet;')(...Object.values(google));
    const sortie = JSON.parse(doGet({ parameter: { c: 'AI.PA=EPA:AI~X.PA=EPA:X~bad"=1' } }));
    expect(sortie).toEqual({
      programme: 'ma-bourse',
      version: 3,
      cours: { 'AI.PA': 182.5 },
      noms: { 'AI.PA': 'Air Liquide' },
    });
    expect(formules).toEqual([
      ['=GOOGLEFINANCE("EPA:AI")', '=GOOGLEFINANCE("EPA:AI","name")'],
      ['=GOOGLEFINANCE("EPA:X")', '=GOOGLEFINANCE("EPA:X","name")'],
    ]);
    const ecrit = JSON.parse(doGet({ parameter: { c: 'AI.PA=EPA:AI~MC.PA=EPA:MC', ecrire: '1' } }));
    expect(ecrit.ecrit).toBe(2);
    expect(a1).toBe(
      '="v2"&"~@MAJ="&TEXT(NOW(),"dd/mm/yyyy hh:mm")&"~AI.PA="&IFERROR(GOOGLEFINANCE("EPA:AI"))&"="&IFERROR(GOOGLEFINANCE("EPA:AI","name"))&"~MC.PA="&IFERROR(GOOGLEFINANCE("EPA:MC"))&"="&IFERROR(GOOGLEFINANCE("EPA:MC","name"))',
    );
    expect(doGet({ parameter: { c: 'AI.PA=EPA:AI', rappel: 'maBourse1' } })).toMatch(
      /^maBourse1\(\{"programme":"ma-bourse"/,
    );
    expect(doGet({ parameter: { c: 'AI.PA=EPA:AI', rappel: 'alert(1)//' } })).toMatch(/^\{/);
  });
});
