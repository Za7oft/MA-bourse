import { useState, type FormEvent } from 'react';
import type { Compte, Transaction } from '../types';
import { euros } from '../format';
import { ChampsDividende } from './ChampsDividende';
import type { FiscaliteDividende } from '../types';

interface Props {
  transaction: Transaction;
  /** Renvoie un message d'erreur, ou null si l'opération est enregistrée. */
  onEnregistrer: (t: Transaction) => string | null;
  onAnnuler?: () => void;
  /** Version courte, pour la liste « À compléter ». */
  compact?: boolean;
  /** Comptes possibles : permet de déplacer l'opération vers un autre compte. */
  comptes?: Compte[];
}

const num = (s: string) => parseFloat(s.replace(',', '.').replace(/\s/g, ''));
const arrondi = (x: number) => Math.round(x * 100) / 100;
const texte = (x: number) => (x ? String(x).replace('.', ',') : '');

export const LIBELLES_TYPE: Record<Transaction['type'], string> = {
  achat: 'Achat',
  vente: 'Vente',
  dividende: 'Dividende',
  versement: 'Versement',
  retrait: 'Retrait',
  frais_compte: 'Frais de compte',
};

export function ModifierOperation({ transaction: t, onEnregistrer, onAnnuler, compact, comptes }: Props) {
  const titre = t.type === 'achat' || t.type === 'vente';
  const [date, setDate] = useState(t.date);
  const [compteId, setCompteId] = useState(t.compteId);
  const [quantite, setQuantite] = useState(texte(t.quantite));
  const [prix, setPrix] = useState(texte(t.prix));
  const [frais, setFrais] = useState(texte(t.frais) || '0');
  const [fraisTouches, setFraisTouches] = useState(t.frais > 0);
  // Dividende : montant net reçu ; les impôts prélevés = brut − net.
  const dividende = t.type === 'dividende';
  const [net, setNet] = useState(texte(arrondi(t.prix - t.frais)));
  const [fiscalite, setFiscalite] = useState<FiscaliteDividende>(t.fiscalite ?? 'abattement');
  const [etranger, setEtranger] = useState(t.retenueEtrangere ? texte(t.retenueEtrangere) : '');
  const [erreur, setErreur] = useState<string | null>(null);
  // Action en dollars : taux de change du jour de l'opération.
  const [taux, setTaux] = useState(t.taux != null ? texte(t.taux) : '');
  const [tauxTouche, setTauxTouche] = useState(false);

  const changerQuantite = (v: string) => {
    setQuantite(v);
    // Frais proposés à partir des frais par action du tableau d'origine.
    const q = num(v);
    if (!fraisTouches && t.fraisUnitaire != null && q > 0) setFrais(texte(arrondi(q * t.fraisUnitaire)));
  };

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const q = titre ? num(quantite) : 0;
    const p = num(prix);
    const f = dividende ? arrondi(p - num(net)) : frais.trim() === '' ? 0 : num(frais);
    if (dividende && !(num(net) >= 0)) return setErreur('Montant net invalide.');
    if (dividende && f < 0) return setErreur('Le net ne peut pas dépasser le brut.');
    if (titre && !(q > 0)) return setErreur('Indiquez la quantité.');
    if (!(p >= 0)) return setErreur('Prix invalide.');
    if (!(f >= 0)) return setErreur('Frais invalides.');
    const dateChangee = date !== t.date;
    const tx = num(taux);
    if (t.taux != null && tauxTouche && !(tx > 0)) return setErreur('Taux de change invalide.');
    // Date changée sans taux tapé : le taux sera recherché à nouveau pour la nouvelle date.
    const nouveauTaux = t.taux == null ? undefined : tauxTouche ? tx : dateChangee ? undefined : t.taux;
    const compteChange = compteId !== t.compteId;
    const msg = onEnregistrer({
      ...t,
      compteId,
      // Une vente déplacée n'est plus liée aux lignes d'achat de l'ancien compte.
      affectations: compteChange ? undefined : t.affectations,
      date,
      dateApprox: dateChangee ? undefined : t.dateApprox,
      quantite: q,
      prix: p,
      frais: f,
      taux: nouveauTaux,
      ...(dividende
        ? {
            fiscalite: fiscalite === 'abattement' ? undefined : fiscalite,
            retenueEtrangere: fiscalite !== 'non_impose' && num(etranger) > 0 ? num(etranger) : undefined,
          }
        : {}),
    });
    setErreur(msg);
  };

  const q = num(quantite);
  const p = num(prix);
  const f = num(frais) || 0;
  const total = q > 0 && p >= 0 ? (t.type === 'achat' ? q * p + f : q * p - f) : null;

  return (
    <form className={`carte-modif ${compact ? 'compact' : ''}`} onSubmit={soumettre}>
      <div className="carte-modif-titre">
        <span className={`badge ${t.type}`}>{LIBELLES_TYPE[t.type]}</span> <strong>{t.ticker || t.nom}</strong>
        {t.dateApprox && <span className="sous"> · date approximative : {t.dateApprox}</span>}
      </div>
      <div className="carte-modif-champs">
        {comptes && comptes.length > 1 && (
          <label>
            Compte
            <select value={compteId} onChange={(e) => setCompteId(e.target.value)}>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom.toUpperCase().includes(c.type) ? c.nom : `${c.type} ${c.nom}`}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        {titre && (
          <label>
            Quantité
            <input
              inputMode="decimal"
              value={quantite}
              onChange={(e) => changerQuantite(e.target.value)}
              autoFocus={compact}
            />
          </label>
        )}
        <label>
          {t.type === 'dividende' ? 'Montant brut, avant impôts (€)' : titre ? 'Prix unitaire (€)' : 'Montant (€)'}
          <input inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} />
        </label>
        {dividende && (comptes?.find((c) => c.id === compteId)?.type ?? 'CTO') === 'CTO' && (
          <ChampsDividende
            fiscalite={fiscalite}
            onFiscalite={(f) => {
              setFiscalite(f);
              // Rien n'est prélevé : le brut est égal au net reçu.
              if (f === 'non_impose') setPrix(net);
            }}
            etranger={etranger}
            onEtranger={setEtranger}
          />
        )}
        {dividende && (
          <label>
            Montant net reçu (€)
            <input inputMode="decimal" value={net} onChange={(e) => setNet(e.target.value)} />
          </label>
        )}
        {dividende && num(prix) >= num(net) && <p className="sous">Impôts prélevés : {euros(num(prix) - num(net))}</p>}
        {titre && (
          <label>
            Frais (€)
            <input
              inputMode="decimal"
              value={frais}
              onChange={(e) => {
                setFrais(e.target.value);
                setFraisTouches(true);
              }}
            />
          </label>
        )}
        {t.taux != null && (
          <label>
            Taux (combien de $ pour 1 €)
            <input
              inputMode="decimal"
              value={taux}
              onChange={(e) => {
                setTaux(e.target.value);
                setTauxTouche(true);
              }}
            />
          </label>
        )}
      </div>
      {titre && total != null && (
        <p className="sous">
          {t.type === 'achat' ? 'Coût total' : 'Montant encaissé'} : {euros(total)}
        </p>
      )}
      <div className="boutons">
        <button type="submit" className="principal">
          Enregistrer
        </button>
        {onAnnuler && (
          <button type="button" onClick={onAnnuler}>
            Annuler
          </button>
        )}
      </div>
      {erreur && (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      )}
    </form>
  );
}
