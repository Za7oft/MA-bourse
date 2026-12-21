import type { Compte, Resume as R, Transaction } from '../types';
import { calculerCessions } from '../portfolio';
import { euros, pourcent, signe } from '../format';

export function Resume({ r, transactions, comptes }: { r: R; transactions: Transaction[]; comptes: Compte[] }) {
  // Montant des cessions (ventes), une tuile par année : brut, puis net et détail par compte.
  const cessions = calculerCessions(transactions);
  const nomCompte = (id: string) => {
    const c = comptes.find((x) => x.id === id);
    return c ? (c.nom.toUpperCase().includes(c.type) ? c.nom : `${c.type} ${c.nom}`) : id;
  };
  const tuilesCessions = [...new Set(cessions.map((c) => c.annee))].map((annee) => {
    const lignes = cessions.filter((c) => c.annee === annee);
    const brut = lignes.reduce((s, c) => s + c.brut, 0);
    const net = lignes.reduce((s, c) => s + c.net, 0);
    const frais = lignes.reduce((s, c) => s + c.frais, 0);
    return {
      label: `Cessions ${annee} (brut)`,
      valeur: euros(brut),
      detail:
        `net ${euros(net)} (frais ${euros(frais)})` +
        (lignes.length > 1 ? ` · ${lignes.map((c) => `${nomCompte(c.compteId)} : ${euros(c.brut)}`).join(' · ')}` : ''),
    };
  });
  const perfLatente = r.investi > 0 ? r.plusValueLatente / r.investi : null;
  const tuiles = [
    { label: 'Valeur du portefeuille', valeur: euros(r.valeur) },
    { label: 'Montant investi', valeur: euros(r.investi) },
    {
      label: 'Plus-value latente',
      valeur: euros(r.plusValueLatente),
      detail: pourcent(perfLatente),
      cls: signe(r.plusValueLatente),
    },
    { label: 'Plus-value réalisée', valeur: euros(r.plusValueRealisee), cls: signe(r.plusValueRealisee) },
    { label: 'Dividendes nets', valeur: euros(r.dividendes) },
    {
      label: 'Frais payés',
      valeur: euros(r.fraisOperations + r.fraisCompte),
      detail: r.fraisCompte > 0 ? `dont ${euros(r.fraisCompte)} de frais de compte` : undefined,
    },
    ...tuilesCessions,
    ...(r.versements > 0 || r.retraits > 0
      ? [
          {
            label: 'Argent versé (net)',
            valeur: euros(r.versements - r.retraits),
            detail: r.retraits > 0 ? `${euros(r.versements)} versés, ${euros(r.retraits)} retirés` : undefined,
          },
        ]
      : []),
  ];
  return (
    <section>
      <div className="tuiles">
        {tuiles.map((t) => (
          <div className="tuile" key={t.label}>
            <div className="tuile-label">{t.label}</div>
            <div className={`tuile-valeur ${'cls' in t ? t.cls : ''}`}>{t.valeur}</div>
            {t.detail && <div className={`tuile-detail ${'cls' in t ? t.cls : ''}`}>{t.detail}</div>}
          </div>
        ))}
      </div>
      {r.coursManquants.length > 0 && (
        <p className="avertissement">
          Cours non renseigné pour {r.coursManquants.join(', ')} : ces lignes sont comptées à leur PRU.
        </p>
      )}
    </section>
  );
}
