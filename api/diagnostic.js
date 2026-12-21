// GET /api/diagnostic : version du relais et réponse brute de Stooq pour une action connue (Apple),
// pour comprendre une panne sans rien changer.
export default async function handler(req, res) {
  const stooq = {};
  for (const s of ['aapl.us', 'ai.fr', 'sap.de']) {
    try {
      const r = await fetch(`https://stooq.com/q/d/l/?s=${s}&i=d`);
      const t = await r.text();
      stooq[s] = { statut: r.status, debut: t.slice(0, 120), fin: t.slice(-120) };
    } catch (e) {
      stooq[s] = { erreur: String(e && e.message) };
    }
  }
  res.status(200).json({ version: (process.env.VERCEL_GIT_COMMIT_SHA ?? 'inconnue').slice(0, 7), stooq });
}
