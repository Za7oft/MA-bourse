import { useEffect, useState, type FormEvent } from 'react';
import { estOperationTitre, type Compte, type Transaction, type TransactionType } from '../types';
import { avisEligibilitePea, isinValide, normaliserIsin } from '../comptes';

interface Props {
  comptes: Compte[];
  compteParDefaut: string;
  onAjout: (t: Transaction) => string | null; // renvoie un message d'erreur éventuel
  titresConnus: { ticker: string; nom: string; isin?: string }[];
}

const TYPES: { id: TransactionType; libelle: string }[] = [
  { id: 'achat', libelle: 'Achat' },
  { id: 'vente', libelle: 'Vente' },
  { id: 'dividende', libelle: 'Dividende' },
  { id: 'versement', libelle: 'Versement' },
  { id: 'retrait', libelle: 'Retrait' },
  { id: 'frais_compte', libelle: 'Frais de compte' },
];

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const num = (s: string) => parseFloat(s.replace(',', '.').replace(/\s/g, ''));

export function FormulaireTransaction({ comptes, compteParDefaut, onAjout, titresConnus }: Props) {
  const [type, setType] = useState<TransactionType>('achat');
  const [compteId, setCompteId] = useState(compteParDefaut);
  const [date, setDate] = useState(aujourdhui);
  const [ticker, setTicker] = useState('');
  const [isin, setIsin] = useState('');
  const [nom, setNom] = useState('');
  const [quantite, setQuantite] = useState('');
  const [prix, setPrix] = useState('');
  const [frais, setFrais] = useState('0');
  const [erreur, setErreur] = useState<string | null>(null);

  // Quand on choisit un compte en haut de l'écran, le formulaire le suit.
  useEffect(() => {
    setCompteId(compteParDefaut);
    setErreur(null);
  }, [compteParDefaut]);

  const compte = comptes.find((c) => c.id === compteId) ?? comptes[0];
  const titre = estOperationTitre({ type });
  const isinSaisi = normaliserIsin(isin);
  const isinIncorrect = isinSaisi !== '' && !isinValide(isinSaisi);
  const avisPea = compte?.type === 'PEA' && type === 'achat' ? avisEligibilitePea(isinSaisi || undefined) : null;

  const choisirTicker = (v: string) => {
    setTicker(v);
    const connu = titresConnus.find((k) => k.ticker === v.trim().toUpperCase());
    if (connu?.isin && !isin) setIsin(connu.isin);
  };

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    if (!compte) return setErreur('Créez d’abord un compte.');
    const t = ticker.trim().toUpperCase();
    const q = type === 'achat' || type === 'vente' ? num(quantite) : 0;
    const p = num(prix);
    const f = !titre || frais.trim() === '' ? 0 : num(frais);
    if (titre && !t) return setErreur('Indiquez le code de l’action (ex. AI.PA).');
    if ((type === 'achat' || type === 'vente') && !(q > 0)) return setErreur('La quantité doit être positive.');
    if (!(p >= 0) || !Number.isFinite(p)) return setErreur(type === 'achat' || type === 'vente' ? 'Prix invalide.' : 'Montant invalide.');
    if (!(f >= 0)) return setErreur('Frais invalides.');
    if (titre && isinIncorrect) return setErreur('Ce code ISIN contient une erreur : vérifiez-le sur votre avis d’opéré (12 caractères).');
    if (avisPea?.niveau === 'alerte' && !confirm(`${avisPea.message}\n\nL’ajouter quand même à « ${compte.nom} » ?`)) return;

    const msg = onAjout({
      id: crypto.randomUUID(),
      compteId: compte.id,
      date,
      type,
      ticker: titre ? t : '',
      nom: nom.trim() || (titre ? titresConnus.find((k) => k.ticker === t)?.nom ?? '' : ''),
      isin: titre && isinSaisi ? isinSaisi : undefined,
      quantite: q,
      prix: p,
      frais: f,
    });
    setErreur(msg);
    if (!msg) {
      setQuantite('');
      setPrix('');
      setFrais('0');
      if (!titre) setNom('');
    }
  };

  if (comptes.length === 0) return null;

  return (
    <section>
      <h2>Nouvelle opération</h2>
      <form className="formulaire" onSubmit={soumettre}>
        <div className="types" role="radiogroup" aria-label="Type d'opération">
          {TYPES.map((k) => (
            <button
              type="button"
              key={k.id}
              role="radio"
              aria-checked={type === k.id}
              className={type === k.id ? 'actif' : ''}
              onClick={() => setType(k.id)}
            >
              {k.libelle}
            </button>
          ))}
        </div>
        <label>
          Compte
          <select value={compte?.id} onChange={(e) => setCompteId(e.target.value)}>
            {comptes.map((c) => (
              <option key={c.id} value={c.id}>{c.nom} ({c.type})</option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        {titre && (
          <>
            <label>
              Code de l’action
              <input list="tickers" value={ticker} onChange={(e) => choisirTicker(e.target.value)} placeholder="ex. AI.PA" />
              <datalist id="tickers">
                {titresConnus.map((k) => (
                  <option key={k.ticker} value={k.ticker}>{k.nom}</option>
                ))}
              </datalist>
            </label>
            <label>
              Code ISIN <span className="sous">(facultatif)</span>
              <input
                value={isin}
                onChange={(e) => setIsin(e.target.value)}
                placeholder="ex. FR0000120073"
                autoCapitalize="characters"
                aria-invalid={isinIncorrect}
              />
            </label>
          </>
        )}
        <label>
          {titre ? <>Nom <span className="sous">(facultatif)</span></> : <>Description <span className="sous">(facultatif)</span></>}
          <input
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder={titre ? 'ex. Air Liquide' : type === 'frais_compte' ? 'ex. droits de garde 2026' : ''}
          />
        </label>
        {(type === 'achat' || type === 'vente') && (
          <label>
            Quantité
            <input inputMode="decimal" value={quantite} onChange={(e) => setQuantite(e.target.value)} />
          </label>
        )}
        <label>
          {type === 'achat' || type === 'vente' ? 'Prix unitaire (€)' : type === 'dividende' ? 'Montant brut reçu (€)' : 'Montant (€)'}
          <input inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} />
        </label>
        {titre && (
          <label>
            {type === 'dividende' ? 'Retenues / impôts (€)' : 'Frais (€)'}
            <input inputMode="decimal" value={frais} onChange={(e) => setFrais(e.target.value)} />
          </label>
        )}
        {isinIncorrect && <p className="erreur">Ce code ISIN ne semble pas correct (12 caractères, ex. FR0000120073).</p>}
        {avisPea && avisPea.niveau !== 'ok' && (
          <p className={avisPea.niveau === 'alerte' ? 'alerte-pea' : 'note'}>
            {avisPea.niveau === 'alerte' ? '⚠️ ' : ''}
            {avisPea.message}
          </p>
        )}
        <button type="submit" className="principal">Ajouter</button>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
      </form>
    </section>
  );
}
