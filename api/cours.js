import { autoriser, plusieursCours } from './_yahoo.js';

// GET /api/cours?codes=AI.PA,SAP.DE,AAPL
export default async function handler(req, res) {
  if (!autoriser(req, res)) return;
  const codes = String(req.query.codes ?? '').split(',').map((c) => c.trim()).filter(Boolean);
  res.setHeader('Cache-Control', 's-maxage=60');
  res.status(200).json(await plusieursCours(codes));
}
