// GET /api/diagnostic : version du relais et réponse brute de Stooq pour une action connue (Apple),
// pour comprendre une panne sans rien changer.
export default async function handler(req, res) {
  let stooq;
  try {
    const r = await fetch('https://stooq.com/q/l/?s=aapl.us&f=sd2t2ohlcv&h&e=csv');
    stooq = { statut: r.status, debut: (await r.text()).slice(0, 300) };
  } catch (e) {
    stooq = { erreur: String(e && e.message) };
  }
  res.status(200).json({ version: (process.env.VERCEL_GIT_COMMIT_SHA ?? 'inconnue').slice(0, 7), stooq });
}
