import type { Compte, Transaction } from '../types';
import { calculerCessions } from '../portfolio';
import { euros, nombre } from '../format';

interface Props {
  transactions: Transaction[];
  comptes: Compte[];
}

/** Montant des cessions : total des ventes par année et par compte, avant et après frais. */
export function Cessions({ transactions, comptes }: Props) {
  const cessions = calculerCessions(transactions);
  if (cessions.length === 0) return null;
  const annees = [...new Set(cessions.map((c) => c.annee))];
  const nomCompte = (id: string) => {
    const c = comptes.find((x) => x.id === id);
    return c ? (c.nom.toUpperCase().includes(c.type) ? c.nom : `${c.type} ${c.nom}`) : id;
  };
  return (
    <section>
      <h2>Montant des cessions</h2>
      <p className="sous">
        Total de vos ventes, par année et par compte. Brut = quantité × prix de vente ; net = brut moins les frais de vente.
      </p>
      <table className="table-cessions">
        <thead>
          <tr>
            <th>Année / compte</th>
            <th>Ventes</th>
            <th>Brut</th>
            <th>Frais</th>
            <th>Net</th>
          </tr>
        </thead>
        <tbody>
          {annees.map((annee) => {
            const lignes = cessions.filter((c) => c.annee === annee);
            const total = lignes.reduce(
              (s, c) => ({ n: s.n + c.nbVentes, brut: s.brut + c.brut, frais: s.frais + c.frais, net: s.net + c.net }),
              { n: 0, brut: 0, frais: 0, net: 0 },
            );
            return [
              ...lignes.map((c) => (
                <tr key={`${annee}-${c.compteId}`}>
                  <td data-label="Compte">
                    {annee} · {nomCompte(c.compteId)}
                  </td>
                  <td data-label="Ventes">{nombre(c.nbVentes)}</td>
                  <td data-label="Brut">{euros(c.brut)}</td>
                  <td data-label="Frais">{euros(c.frais)}</td>
                  <td data-label="Net">{euros(c.net)}</td>
                </tr>
              )),
              lignes.length > 1 && (
                <tr key={`${annee}-total`} className="total">
                  <td data-label="Total">
                    <strong>Total {annee}</strong>
                  </td>
                  <td data-label="Ventes">{nombre(total.n)}</td>
                  <td data-label="Brut">
                    <strong>{euros(total.brut)}</strong>
                  </td>
                  <td data-label="Frais">{euros(total.frais)}</td>
                  <td data-label="Net">
                    <strong>{euros(total.net)}</strong>
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>
      <p className="sous">
        Les ventes dont la quantité n’est pas encore saisie ne sont pas comptées. Pour la déclaration d’impôts, ce sont les
        ventes du compte-titres (CTO) qui comptent ; celles du PEA ne se déclarent pas.
      </p>
    </section>
  );
}
