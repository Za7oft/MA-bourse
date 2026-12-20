import { useState } from 'react';
import { aCompleter, trierOperations, type Tri, type Transaction } from '../types';
import { ModifierOperation } from './ModifierOperation';
import { ChoixTri } from './ChoixTri';

interface Props {
  transactions: Transaction[];
  onEnregistrer: (t: Transaction) => string | null;
}

/** Liste des achats et ventes dont la quantité reste à saisir (par exemple après un import). */
export function ACompleter({ transactions, onEnregistrer }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const incompletes = transactions.filter(aCompleter);
  const avecTableau = incompletes.some((t) => t.ordre != null);
  // Tant qu'on n'a rien choisi, l'ordre du tableau est proposé dès qu'il existe (par exemple juste après une restauration).
  const [triChoisi, setTri] = useState<Tri | null>(null);
  const tri = triChoisi ?? (avecTableau ? 'tableau' : 'action');
  const liste = trierOperations(incompletes, tri);

  if (liste.length === 0) return null;

  return (
    <section className="a-completer">
      <div className="entete-section">
        <h2>À compléter</h2>
        <span className="badge-compte">{liste.length}</span>
      </div>
      <p className="sous">
        Ces opérations n’ont pas encore de quantité : elles ne comptent pas dans les calculs. Saisissez la quantité de
        chacune ; les frais sont proposés d’après vos prix avec et sans frais. Pour une vente, complétez d’abord les
        achats de la même action.
      </p>
      {ouvert ? (
        <div className="liste-modif">
          <ChoixTri tri={tri} onChange={setTri} avecTableau={avecTableau} />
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
