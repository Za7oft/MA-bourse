// Relais des cours : va chercher les cours pour l'application Ma Bourse,
// sur Yahoo Finance.
// Il ne reçoit que des codes d'actions (jamais de quantités ni de montants) et ne garde rien.

const ORIGINES = [/^https:\/\/za7oft\.github\.io$/, /^http:\/\/localhost(:\d+)?$/];
const NAVIGATEUR = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';

/** Seule l'application (à son adresse) peut lire les réponses du relais. */
export function autoriser(req, res) {
  const origine = req.headers.origin ?? '';
  if (ORIGINES.some((o) => o.test(origine))) {
    res.setHeader('Access-Control-Allow-Origin', origine);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    res.status(204).end();
    return false;
  }
  return true;
}

const CODE = /^[A-Za-z0-9.\-^=]{1,20}$/;

/** Cours d'une action : dernier prix, monnaie, heure du cours, place. */
export async function coursYahoo(code, chercher = fetch) {
  const r = await chercher(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(code)}?range=1d&interval=1d`, {
    headers: { 'User-Agent': NAVIGATEUR },
  });
  if (r.status === 404) throw new Error('introuvable');
  if (!r.ok) throw new Error(`Yahoo a répondu ${r.status}`);
  const m = (await r.json())?.chart?.result?.[0]?.meta;
  if (!m || typeof m.regularMarketPrice !== 'number') throw new Error('introuvable');
  return {
    prix: m.regularMarketPrice,
    devise: m.currency,
    heure: m.regularMarketTime ? m.regularMarketTime * 1000 : null,
    place: m.fullExchangeName ?? m.exchangeName ?? '',
    nom: m.longName ?? m.shortName ?? '',
  };
}

export async function plusieursCours(codes, chercher = fetch) {
  const cours = {};
  const erreurs = {};
  const valides = [...new Set(codes)].filter((c) => CODE.test(c)).slice(0, 60);
  await Promise.all(
    valides.map(async (c) => {
      try {
        cours[c] = await coursYahoo(c, chercher);
      } catch (e) {
        erreurs[c] = e.message;
      }
    }),
  );
  return { cours, erreurs };
}

/** Recherche par nom ou code ISIN. */
export async function rechercheYahoo(texte, chercher = fetch) {
  const r = await chercher(
    `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(texte)}&quotesCount=10&newsCount=0&listsCount=0`,
    { headers: { 'User-Agent': NAVIGATEUR } },
  );
  if (!r.ok) throw new Error(`Yahoo a répondu ${r.status}`);
  const quotes = (await r.json())?.quotes ?? [];
  return quotes
    .filter((q) => q.symbol && ['EQUITY', 'ETF'].includes(q.quoteType))
    .map((q) => ({ code: q.symbol, nom: q.longname ?? q.shortname ?? '', place: q.exchDisp ?? q.exchange ?? '', type: q.quoteType }));
}
