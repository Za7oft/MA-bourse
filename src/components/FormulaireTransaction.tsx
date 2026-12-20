import { useState, type FormEvent } from 'react';
import type { Transaction, TransactionType } from '../types';

interface Props {
  onAjout: (t: Transaction) => string | null; // renvoie un message d'erreur éventuel
  tickersConnus: { ticker: string; nom: string }[];
}

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const num = (s: string) => parseFloat(s.replace(',', '.'));

export function FormulaireTransaction({ onAjout, tickersConnus }: Props) {
  const [type, setType] = useState<TransactionType>('achat');
  const [date, setDate] = useState(aujourdhui);
  const [ticker, setTicker] = useState('');
  const [nom, setNom] = useState('');
  const [quantite, setQuantite] = useState('');
  const [prix, setPrix] = useState('');
  const [frais, setFrais] = useState('0');
  const [erreur, setErreur] = useState<string | null>(null);

  const estDividende = type === 'dividende';

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const t = ticker.trim().toUpperCase();
    const q = estDividende ? 0 : num(quantite);
    const p = num(prix);
    const f = frais.trim() === '' ? 0 : num(frais);
    if (!t) return setErreur('Indiquez le ticker du titre.');
    if (!estDividende && !(q > 0)) return setErreur('La quantité doit être positive.');
    if (!(p >= 0) || !Number.isFinite(p)) return setErreur(estDividende ? 'Montant invalide.' : 'Prix invalide.');
    if (!(f >= 0)) return setErreur('Frais invalides.');

    const msg = onAjout({
      id: crypto.randomUUID(),
      date,
      type,
      ticker: t,
      nom: nom.trim() || tickersConnus.find((k) => k.ticker === t)?.nom || '',
      quantite: q,
      prix: p,
      frais: f,
    });
    setErreur(msg);
    if (!msg) {
      setQuantite('');
      setPrix('');
      setFrais('0');
    }
  };

  return (
    <section>
      <h2>Nouvelle opération</h2>
      <form className="formulaire" onSubmit={soumettre}>
        <div className="types" role="radiogroup" aria-label="Type d'opération">
          {(['achat', 'vente', 'dividende'] as const).map((k) => (
            <button
              type="button"
              key={k}
              role="radio"
              aria-checked={type === k}
              className={type === k ? 'actif' : ''}
              onClick={() => setType(k)}
            >
              {k[0].toUpperCase() + k.slice(1)}
            </button>
          ))}
        </div>
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label>
          Ticker
          <input
            list="tickers"
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            placeholder="ex. CW8.PA"
          />
          <datalist id="tickers">
            {tickersConnus.map((k) => (
              <option key={k.ticker} value={k.ticker}>{k.nom}</option>
            ))}
          </datalist>
        </label>
        <label>
          Nom <span className="sous">(facultatif)</span>
          <input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="ex. Amundi MSCI World" />
        </label>
        {!estDividende && (
          <label>
            Quantité
            <input inputMode="decimal" value={quantite} onChange={(e) => setQuantite(e.target.value)} />
          </label>
        )}
        <label>
          {estDividende ? 'Montant brut reçu (€)' : 'Prix unitaire (€)'}
          <input inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} />
        </label>
        <label>
          {estDividende ? 'Retenues / impôts (€)' : 'Frais (€)'}
          <input inputMode="decimal" value={frais} onChange={(e) => setFrais(e.target.value)} />
        </label>
        <button type="submit" className="principal">Ajouter</button>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
      </form>
    </section>
  );
}
