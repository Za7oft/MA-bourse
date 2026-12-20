import type { Resume as R } from '../types';
import { euros, pourcent, signe } from '../format';

export function Resume({ r }: { r: R }) {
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
