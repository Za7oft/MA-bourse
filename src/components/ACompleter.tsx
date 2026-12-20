import { useState } from 'react';
import { aCompleter, type Transaction } from '../types';
import { ModifierOperation } from './ModifierOperation';

interface Props {
  transactions: Transaction[];
  onEnregistrer: (t: Transaction) => string | null;
}

/** Liste des achats et ventes dont la quantité reste à saisir (par exemple après un import). */
export function ACompleter({ transactions, onEnregistrer }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const liste = transactions
    .filter(aCompleter)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.type === 'achat' ? -1 : 1));

  if (liste.length === 0) return null;

  return (
    <section className="a-completer">
      <div className="entete-section">
        <h2>À compléter</h2>
        <span className="badge-compte">{liste.length}</span>
      </div>
      <p className="sous">
        Ces opérations n’ont pas encore de quantité : elles ne comptent pas dans les calculs. Saisissez la quantité de
        chacune ; les frais sont proposés d’après vos prix avec et sans frais. Commencez par les plus anciennes.
      </p>
      {ouvert ? (
        <div className="liste-modif">
          {liste.map((t) => (
            <ModifierOperation key={t.id} transaction={t} onEnregistrer={onEnregistrer} compact />
          ))}
          <button onClick={() => setOuvert(false)}>Replier la liste</button>
        </div>
      ) : (
        <button className="principal" onClick={() => setOuvert(true)}>
          Compléter les {liste.length} opérations
        </button>
      )}
    </section>
  );
}
