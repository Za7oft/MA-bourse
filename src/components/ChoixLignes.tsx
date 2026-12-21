import { useState } from 'react';
import type { Affectation, Transaction } from '../types';
import type { LigneAchat, LigneVente } from '../portfolio';
import { euros, nombre } from '../format';

const dateFr = (iso: string) => iso.split('-').reverse().join('/');
export const dateLigne = (t: Transaction) => (t.dateApprox ? `≈ ${t.dateApprox}` : dateFr(t.date));
interface PropsChoix {
  vente: LigneVente;
  achats: LigneAchat[];
  onEnregistrer: (a: Affectation[] | undefined) => string | null;
  onAnnuler: () => void;
}

const num = (s: string) => parseFloat(s.replace(',', '.').replace(/\s/g, ''));

/** Choisir de quelle(s) ligne(s) d'achat viennent les actions vendues. */
export function ChoixLignes({ vente: v, achats, onEnregistrer, onAnnuler }: PropsChoix) {
  const t = v.t;
  // Achats faits avant la vente (ou le même jour).
  const possibles = achats.filter((l) => l.t.date <= t.date);
  const dejaChoisi = (id: string) => t.affectations?.find((a) => a.achatId === id)?.quantite ?? 0;
  const [saisies, setSaisies] = useState<Record<string, string>>(() =>
    Object.fromEntries(possibles.map((l) => [l.t.id, dejaChoisi(l.t.id) ? String(dejaChoisi(l.t.id)).replace('.', ',') : ''])),
  );
  const [erreur, setErreur] = useState<string | null>(null);

  // Ce qui reste de chaque ligne, sans compter cette vente-ci.
  const disponible = (l: LigneAchat) => l.t.quantite - (l.vendues - dejaChoisi(l.t.id));
  const quantite = (id: string) => (saisies[id]?.trim() ? num(saisies[id]) : 0);
  const total = possibles.reduce((s, l) => s + (quantite(l.t.id) || 0), 0);
  const reste = t.quantite - total;

  const enregistrer = () => {
    for (const l of possibles) {
      const q = quantite(l.t.id);
      if (!(q >= 0)) return setErreur(`Quantité invalide pour la ligne ${dateLigne(l.t)}.`);
      if (q > disponible(l) + 1e-9)
        return setErreur(`La ligne ${dateLigne(l.t)} n’a que ${nombre(Math.max(0, disponible(l)))} actions disponibles.`);
    }
    if (Math.abs(reste) > 1e-9) return setErreur(`Il faut choisir ${nombre(t.quantite)} actions en tout (${nombre(total)} pour l’instant).`);
    setErreur(onEnregistrer(possibles.filter((l) => quantite(l.t.id) > 0).map((l) => ({ achatId: l.t.id, quantite: quantite(l.t.id) }))));
  };

  /** Remplit une ligne avec ce qu'il manque, dans la limite de ce qui est disponible. */
  const completer = (l: LigneAchat) => {
    const q = Math.max(0, Math.min(disponible(l), (quantite(l.t.id) || 0) + reste));
    setSaisies({ ...saisies, [l.t.id]: String(q).replace('.', ',') });
  };

  return (
    <div className="choix-lignes">
      <p>
        De quelles lignes d’achat viennent les <strong>{nombre(t.quantite)}</strong> actions vendues ?
      </p>
      {possibles.length === 0 && <p className="vide">Aucun achat complété avant cette vente.</p>}
      {possibles.map((l) => (
        <div className="choix-ligne" key={l.t.id}>
          <div>
            <strong>{dateLigne(l.t)}</strong> · {euros(l.t.prix)}
            <div className="sous">
              {nombre(Math.max(0, disponible(l)))} disponibles sur {nombre(l.t.quantite)}
            </div>
          </div>
          <input
            inputMode="decimal"
            aria-label={`Quantité prise sur la ligne ${dateLigne(l.t)}`}
            value={saisies[l.t.id] ?? ''}
            onChange={(e) => setSaisies({ ...saisies, [l.t.id]: e.target.value })}
          />
          <button type="button" onClick={() => completer(l)} disabled={reste <= 0 || disponible(l) <= 0}>
            Compléter
          </button>
        </div>
      ))}
      <p className={reste === 0 ? 'pos' : ''}>
        {reste === 0 ? 'Le compte est bon ✓' : reste > 0 ? `Encore ${nombre(reste)} à répartir.` : `${nombre(-reste)} de trop.`}
      </p>
      <div className="boutons">
        <button className="principal" onClick={enregistrer}>
          Enregistrer ce choix
        </button>
        <button onClick={onAnnuler}>Annuler</button>
        {t.affectations?.length ? (
          <button className="danger" onClick={() => setErreur(onEnregistrer(undefined))}>
            Retirer le choix
          </button>
        ) : null}
      </div>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </div>
  );
}
