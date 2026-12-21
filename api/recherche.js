import { autoriser, rechercheYahoo } from './_yahoo.js';

// GET /api/recherche?q=air liquide  (ou un code ISIN)
export default async function handler(req, res) {
  if (!autoriser(req, res)) return;
  const q = String(req.query.q ?? '').trim().slice(0, 60);
  if (!q) return res.status(400).json({ erreur: 'Rien à chercher.' });
  try {
    res.status(200).json({ resultats: await rechercheYahoo(q) });
  } catch (e) {
    res.status(502).json({ erreur: e.message });
  }
}
