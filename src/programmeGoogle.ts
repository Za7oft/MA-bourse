import { codeGoogle } from './coursGoogle';

/**
 * « Programme Google » : un petit programme (Apps Script) que l'utilisatrice installe une fois dans sa feuille Google.
 * L'application lui envoie les codes des actions et reçoit les cours (GOOGLEFINANCE), sans rien coller
 * ni se connecter sur le téléphone. Le programme ne garde rien : sa feuille de travail est vidée après chaque réponse.
 */
export const TEXTE_PROGRAMME = `// Ma Bourse : donne les cours de Google à l'application.
// Reçoit seulement des codes d'actions, ne garde rien.
function doGet(e) {
  var demande = String((e && e.parameter && e.parameter.c) || '');
  var paires = demande.split('~').map(function (p) { return p.split('='); }).filter(function (p) {
    return p.length === 2 && /^[A-Z0-9][A-Z0-9.\\-]{0,24}$/.test(p[0]) && /^[A-Z0-9][A-Z0-9:.\\-]{0,30}$/.test(p[1]);
  }).slice(0, 300);
  var reponse = { programme: 'ma-bourse', version: 1, cours: {}, noms: {} };
  if (paires.length === 0) return sortie(reponse);
  var verrou = LockService.getScriptLock();
  verrou.waitLock(25000);
  try {
    var classeur = SpreadsheetApp.getActive();
    var feuille = classeur.getSheetByName('Ma Bourse programme') || classeur.insertSheet('Ma Bourse programme');
    feuille.clear();
    var zone = feuille.getRange(1, 1, paires.length, 2);
    zone.setFormulas(paires.map(function (p) {
      return ['=GOOGLEFINANCE("' + p[1] + '")', '=GOOGLEFINANCE("' + p[1] + '","name")'];
    }));
    var valeurs = [];
    for (var essai = 0; essai < 12; essai++) {
      SpreadsheetApp.flush();
      valeurs = zone.getValues();
      var attente = valeurs.some(function (v) { return /^(Loading|Chargement)/i.test(String(v[0])); });
      if (!attente) break;
      Utilities.sleep(1000);
    }
    paires.forEach(function (p, i) {
      var prix = valeurs[i][0];
      if (typeof prix === 'number' && prix > 0) reponse.cours[p[0]] = prix;
      var nom = String(valeurs[i][1] || '');
      if (nom && nom.charAt(0) !== '#') reponse.noms[p[0]] = nom;
    });
    feuille.clear();
  } finally {
    verrou.releaseLock();
  }
  return sortie(reponse);
}

function sortie(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}
`;

/** Adresse du programme (« application Web » Google) : https://script.google.com/macros/s/…/exec */
export function adresseProgramme(lien: string): string | null {
  const m = lien.trim().match(/^https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/([\w-]{20,})\/exec/);
  return m ? `https://script.google.com/macros/s/${m[1]}/exec` : null;
}

export interface ReponseProgramme {
  cours: Record<string, number>;
  noms: Record<string, string>;
  /** Codes demandés au programme (ceux que Google comprend). */
  demandes: string[];
  /** Codes que Google ne comprend pas (ISIN, place inconnue). */
  refuses: string[];
}

export async function coursDuProgramme(lien: string, codes: string[]): Promise<ReponseProgramme> {
  const url = adresseProgramme(lien);
  if (!url) throw new Error('Cette adresse n’est pas celle du programme Google (elle se termine par /exec).');
  const demandes: string[] = [];
  const refuses: string[] = [];
  const morceaux: string[] = [];
  for (const code of [...new Set(codes.map((c) => c.trim().toUpperCase()))]) {
    const g = codeGoogle(code);
    if (!g) refuses.push(code);
    else {
      demandes.push(code);
      morceaux.push(`${code}=${g}`);
    }
  }
  if (morceaux.length === 0) return { cours: {}, noms: {}, demandes, refuses };
  let r: Response;
  try {
    r = await fetch(`${url}?c=${encodeURIComponent(morceaux.join('~'))}`, { cache: 'no-store' });
  } catch {
    throw new Error(
      'Programme Google injoignable : vérifiez votre connexion, et qu’il est déployé avec « Qui a accès : Tout le monde ».',
    );
  }
  const texte = await r.text();
  let d: { programme?: string; cours?: Record<string, unknown>; noms?: Record<string, unknown> };
  try {
    d = JSON.parse(texte);
  } catch {
    throw new Error(
      /<html/i.test(texte.slice(0, 500))
        ? 'Google demande de se connecter : redéployez le programme avec « Qui a accès : Tout le monde ».'
        : 'Réponse illisible du programme Google.',
    );
  }
  if (d.programme !== 'ma-bourse') throw new Error('Cette adresse ne répond pas comme le programme Ma Bourse.');
  const cours: Record<string, number> = {};
  for (const [k, v] of Object.entries(d.cours ?? {})) if (typeof v === 'number' && v > 0) cours[k] = v;
  const noms: Record<string, string> = {};
  for (const [k, v] of Object.entries(d.noms ?? {})) if (typeof v === 'string' && v) noms[k] = v;
  return { cours, noms, demandes, refuses };
}
