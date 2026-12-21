// Relais des cours : va chercher les cours pour l'application Ma Bourse,
// d'abord sur Stooq (qui propose ses cours en téléchargement), sinon sur Yahoo Finance.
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

/** Code Stooq correspondant à un code Yahoo : AI.PA → ai.fr, SAP.DE → sap.de, AAPL → aapl.us. */
export function codeStooq(code) {
  const c = code.toLowerCase();
  const point = c.lastIndexOf('.');
  if (point < 0) return { code: `${c}.us`, devise: 'USD' };
  const base = c.slice(0, point);
  const suffixe = c.slice(point + 1);
  if (suffixe === 'pa') return { code: `${base}.fr`, devise: 'EUR' };
  if (suffixe === 'de') return { code: `${base}.de`, devise: 'EUR' };
  return null;
}

/** Heure de Paris « 2026-12-18 17:35:12 » → millisecondes. */
function heureParis(date, heure) {
  const approx = new Date(`${date}T${heure || '00:00:00'}Z`);
  const decale = new Date(approx.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
  const utc = new Date(approx.toLocaleString('en-US', { timeZone: 'UTC' }));
  return approx.getTime() - (decale.getTime() - utc.getTime());
}

/** Cours sur Stooq (fichier CSV : Symbol,Date,Time,Open,High,Low,Close,Volume). */
export async function coursStooq(code, chercher = fetch) {
  const s = codeStooq(code);
  if (!s) throw new Error('introuvable');
  const r = await chercher(`https://stooq.com/q/l/?s=${encodeURIComponent(s.code)}&f=sd2t2ohlcv&h&e=csv`);
  if (r.status === 404) throw new Error('introuvable');
  if (!r.ok) throw new Error(`Stooq a répondu ${r.status}`);
  const lignes = (await r.text()).trim().split(/\r?\n/);
  const entete = lignes[0]?.split(',') ?? [];
  const v = lignes[1]?.split(',') ?? [];
  const champ = (nom) => v[entete.indexOf(nom)];
  const prix = parseFloat(champ('Close'));
  if (!Number.isFinite(prix) || champ('Date') === 'N/D') throw new Error('introuvable');
  return { prix, devise: s.devise, heure: heureParis(champ('Date'), champ('Time')), place: 'Stooq', nom: '' };
}

/** Stooq d'abord ; s'il n'a pas l'action, Yahoo Finance. */
async function unCours(code, chercher) {
  try {
    return await coursStooq(code, chercher);
  } catch (eStooq) {
    try {
      return await coursYahoo(code, chercher);
    } catch (eYahoo) {
      throw new Error(eStooq.message === 'introuvable' ? eYahoo.message : eStooq.message);
    }
  }
}

export async function plusieursCours(codes, chercher = fetch) {
  const cours = {};
  const erreurs = {};
  const valides = [...new Set(codes)].filter((c) => CODE.test(c)).slice(0, 60);
  await Promise.all(
    valides.map(async (c) => {
      try {
        cours[c] = await unCours(c, chercher);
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
