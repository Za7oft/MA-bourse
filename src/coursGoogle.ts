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

/**
 * Formule à coller dans la case A1. Elle n'utilise ni virgule ni point-virgule,
 * pour fonctionner quelle que soit la langue de Google Sheets.
 * Résultat dans la case : « AI.PA=182,18 AAPL=337,76 … » (vide si Google n'a pas le cours).
 */
export function formuleGoogle(codes: string[]): { formule: string; refuses: string[] } {
  const refuses: string[] = [];
  const morceaux: string[] = [];
  for (const code of [...new Set(codes.map((c) => c.trim().toUpperCase()))].sort()) {
    const g = codeGoogle(code);
    if (!g) refuses.push(code);
    else morceaux.push(`"${morceaux.length ? ' ' : ''}${code}="&IFERROR(GOOGLEFINANCE("${g}"))`);
  }
  return { formule: morceaux.length ? `=${morceaux.join('&')}` : '', refuses };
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

/** Lit le contenu de la case A1 : « AI.PA=182,18 AAPL=337,76 INCONNU= ». */
export function lireCase(csv: string): { cours: Record<string, number>; presents: string[] } {
  let texte = csv.trim().split(/\r?\n/)[0] ?? '';
  if (texte.startsWith('"')) texte = texte.slice(1, texte.endsWith('"') ? -1 : undefined).replace(/""/g, '"');
  const cours: Record<string, number> = {};
  const presents: string[] = [];
  for (const m of texte.matchAll(/([A-Z0-9][A-Z0-9.\-]*)=(\S*)/g)) {
    presents.push(m[1]);
    const prix = parseFloat(m[2].replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(prix) && prix > 0) cours[m[1]] = prix;
  }
  return { cours, presents };
}

export async function coursDeLaFeuille(lien: string): Promise<{ cours: Record<string, number>; presents: string[] }> {
  const url = adresseLecture(lien);
  if (!url) throw new Error('Ce lien n’est pas celui d’une feuille Google Sheets.');
  let r: Response;
  try {
    r = await fetch(url, { cache: 'no-store' });
  } catch {
    throw new Error('Feuille Google injoignable : vérifiez qu’elle est partagée « Tous les utilisateurs disposant du lien » et votre connexion.');
  }
  if (!r.ok) throw new Error(`Google a répondu ${r.status} : vérifiez que la feuille est partagée avec le lien.`);
  const texte = await r.text();
  if (/<html/i.test(texte.slice(0, 500)))
    throw new Error('Google demande de se connecter : partagez la feuille « Tous les utilisateurs disposant du lien ».');
  const res = lireCase(texte);
  if (res.presents.length === 0) throw new Error('La case A1 de la feuille ne contient pas la formule (ou elle est encore en calcul).');
  return res;
}
