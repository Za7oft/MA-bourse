/**
 * Cours automatiques par Google Sheets : l'utilisatrice colle une formule dans une feuille
 * Google Sheets (fonction GOOGLEFINANCE) et partage la feuille « avec le lien ».
 * L'application lit ensuite la case A1 de cette feuille. Seuls les codes des actions y figurent.
 */

/** Places : suffixe du code (façon Yahoo) → préfixe de la place chez Google. */
const PLACES_GOOGLE: Record<string, string> = {
  PA: 'EPA',
  DE: 'ETR',
  F: 'FRA',
  AS: 'AMS',
  BR: 'EBR',
  MI: 'BIT',
  MC: 'BME',
  L: 'LON',
  SW: 'SWX',
  LS: 'ELI',
  VI: 'VIE',
  ST: 'STO',
  CO: 'CPH',
  HE: 'HEL',
  OL: 'OSL',
};

/** Code GOOGLEFINANCE d'une action : AI.PA → EPA:AI, SAP.DE → ETR:SAP, AAPL → AAPL. null si impossible. */
export function codeGoogle(code: string): string | null {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9.\-]*$/.test(c)) return null;
  // Un code ISIN (FR0000120073) n'est pas compris par Google.
  if (/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(c)) return null;
  const point = c.lastIndexOf('.');
  if (point < 0) return c;
  const place = PLACES_GOOGLE[c.slice(point + 1)];
  return place ? `${place}:${c.slice(0, point)}` : null;
}

/** Séparateur des arguments d'une formule : « ; » si Google Sheets est en français (virgule décimale), sinon « , ». */
const CLE_SEPARATEUR = 'ma-bourse:separateur-google';
export function separateurGoogle(): ';' | ',' {
  try {
    return localStorage.getItem(CLE_SEPARATEUR) === ',' ? ',' : ';';
  } catch {
    return ';';
  }
}

/**
 * Formule à coller dans la case A1. Résultat dans la case :
 * « v2~AI.PA=182,18=L'Air Liquide~AAPL=337,76=Apple Inc. » (vide si Google n'a pas le cours ou le nom).
 * « sep » sépare les arguments : « ; » pour une feuille en français, « , » sinon.
 */
export function formuleGoogle(codes: string[], sep: ';' | ',' = ';'): { formule: string; refuses: string[] } {
  const refuses: string[] = [];
  const morceaux: string[] = [];
  for (const code of [...new Set(codes.map((c) => c.trim().toUpperCase()))].sort()) {
    const g = codeGoogle(code);
    if (!g) refuses.push(code);
    else morceaux.push(`"~${code}="&IFERROR(GOOGLEFINANCE("${g}"))&"="&IFERROR(GOOGLEFINANCE("${g}"${sep}"name"))`);
  }
  // « @MAJ » : heure du dernier calcul de la feuille, pour savoir si les cours sont à jour.
  const maj = `"~@MAJ="&TEXT(NOW()${sep}"dd/mm/yyyy hh:mm")`;
  return { formule: morceaux.length ? `="v2"&${maj}&${morceaux.join('&')}&${partieColonne(sep)}` : '', refuses };
}

/** Première case de la colonne A où l'utilisatrice peut taper à la main les codes de nouvelles actions. */
export const CASE_NOUVEAUX_CODES = 'A3';

/**
 * Partie de la formule qui lit les codes tapés dans la colonne A (à partir de A3), écrits comme dans l'application
 * (MC.PA, SAP.DE, AAPL) : utile sur le téléphone, où taper quelques lettres est possible mais pas coller.
 */
export function partieColonne(sep: ';' | ',' = ';'): string {
  const s = sep;
  const places = Object.entries(PLACES_GOOGLE)
    .map(([suffixe, place]) => `"${suffixe}"${s}"${place}"`)
    .join(s);
  // Noms choisis pour ne pas ressembler à des fonctions en français (TRIM = TRI.M, CODE, BASE existent).
  return (
    `TEXTJOIN(""${s}1${s}MAP(A3:A200${s}LAMBDA(x${s}LET(leCode${s}UPPER(REGEXREPLACE(x&""${s}"\\s"${s}""))${s}` +
    `leSuffixe${s}IFERROR(REGEXEXTRACT(leCode${s}"\\.([A-Z]+)$")${s}"")${s}` +
    `laRacine${s}REGEXREPLACE(leCode${s}"\\.[A-Z]+$"${s}"")${s}` +
    `leCodeG${s}IF(leSuffixe=""${s}laRacine${s}SWITCH(leSuffixe${s}${places}${s}"?")&":"&laRacine)${s}` +
    `IF(leCode=""${s}""${s}"~"&leCode&"="&IFERROR(GOOGLEFINANCE(leCodeG))&"="&IFERROR(GOOGLEFINANCE(leCodeG${s}"name")))))))`
  );
}

/** Lien de la feuille (tel que copié dans Google Sheets) → adresse de lecture de la case A1. */
export function adresseLecture(lien: string): string | null {
  const l = lien.trim();
  const publiee = l.match(/docs\.google\.com\/spreadsheets\/d\/e\/([\w-]+)/);
  if (publiee) return `https://docs.google.com/spreadsheets/d/e/${publiee[1]}/pub?output=csv&range=A1`;
  const feuille = l.match(/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/);
  if (feuille) return `https://docs.google.com/spreadsheets/d/${feuille[1]}/gviz/tq?tqx=out:csv&headers=0&range=A1`;
  return null;
}

/** Lit le contenu de la case A1 (formule avec noms « v2~… », ou ancienne formule « AI.PA=182,18 AAPL=… »). */
export function lireCase(csv: string): {
  cours: Record<string, number>;
  noms: Record<string, string>;
  presents: string[];
  virgule: boolean;
  /** true si la case vient de la formule avec les noms. */
  avecNoms: boolean;
  /** Heure du dernier calcul de la feuille (formule récente), sinon null. */
  calculeeA: number | null;
} {
  let texte = csv.trim().split(/\r?\n/)[0] ?? '';
  if (texte.startsWith('"')) texte = texte.slice(1, texte.endsWith('"') ? -1 : undefined).replace(/""/g, '"');
  const cours: Record<string, number> = {};
  const noms: Record<string, string> = {};
  const presents: string[] = [];
  let virgule = false;
  const lirePrix = (code: string, brut: string) => {
    presents.push(code);
    if (brut.includes(',')) virgule = true;
    const prix = parseFloat(brut.replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(prix) && prix > 0) cours[code] = prix;
  };
  if (texte.startsWith('v2~')) {
    for (const morceau of texte.slice(3).split('~')) {
      const m = morceau.match(/^([A-Z0-9][A-Z0-9.\-]*)=([^=]*)=?(.*)$/);
      if (!m) continue;
      lirePrix(m[1], m[2]);
      if (m[3].trim()) noms[m[1]] = m[3].trim();
    }
  } else {
    for (const m of texte.matchAll(/([A-Z0-9][A-Z0-9.\-]*)=(\S*)/g)) lirePrix(m[1], m[2]);
  }
  const maj = texte.match(/~@MAJ=(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
  const calculeeA = maj ? new Date(+maj[3], +maj[2] - 1, +maj[1], +maj[4], +maj[5]).getTime() : null;
  return { cours, noms, presents, virgule, avecNoms: texte.startsWith('v2~'), calculeeA };
}

export async function coursDeLaFeuille(lien: string): Promise<ReturnType<typeof lireCase>> {
  const url = adresseLecture(lien);
  if (!url) throw new Error('Ce lien n’est pas celui d’une feuille Google Sheets.');
  let r: Response;
  try {
    r = await fetch(url, { cache: 'no-store' });
  } catch {
    throw new Error(
      'Feuille Google injoignable : vérifiez qu’elle est partagée « Tous les utilisateurs disposant du lien » et votre connexion.',
    );
  }
  if (!r.ok) throw new Error(`Google a répondu ${r.status} : vérifiez que la feuille est partagée avec le lien.`);
  const texte = await r.text();
  if (/<html/i.test(texte.slice(0, 500)))
    throw new Error(
      'Google demande de se connecter : partagez la feuille « Tous les utilisateurs disposant du lien ».',
    );
  const res = lireCase(texte);
  // La feuille écrit les nombres avec une virgule : elle est en français, ses formules prennent « ; ».
  if (Object.keys(res.cours).length > 0) {
    try {
      localStorage.setItem(CLE_SEPARATEUR, res.virgule ? ';' : ',');
    } catch {
      /* rien */
    }
  }
  if (res.presents.length === 0)
    throw new Error('La case A1 de la feuille ne contient pas la formule (ou elle est encore en calcul).');
  return res;
}
