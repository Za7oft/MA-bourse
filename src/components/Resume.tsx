import type { Compte, Resume as R, Transaction } from '../types';
import { calculerCessions, calculerPlusValuesFiscales } from '../portfolio';
import { euros, pourcent, signe } from '../format';

interface Tuile {
  label: string;
  valeur: string;
  detail?: string;
  cls?: string;
  lignes?: string[];
}

export function Resume({ r, transactions, comptes }: { r: R; transactions: Transaction[]; comptes: Compte[] }) {
  // Montant des cessions (ventes), une tuile par année : brut, puis net et détail par compte.
  const cessions = calculerCessions(transactions);
  const nomCompte = (id: string) => {
    const c = comptes.find((x) => x.id === id);
    return c ? (c.nom.toUpperCase().includes(c.type) ? c.nom : `${c.type} ${c.nom}`) : id;
  };
  const comptesCto = comptes.filter((c) => c.type === 'CTO').map((c) => c.id);
  const plusValues = calculerPlusValuesFiscales(transactions, comptesCto);
  const tuilesCessions = [...new Set(cessions.map((c) => c.annee))].flatMap((annee): Tuile[] => {
    const lignes = cessions.filter((c) => c.annee === annee);
    const brut = lignes.reduce((s, c) => s + c.brut, 0);
    const net = lignes.reduce((s, c) => s + c.net, 0);
    const frais = lignes.reduce((s, c) => s + c.frais, 0);
    const tuileCession = {
      label: `Cessions ${annee} (brut)`,
      valeur: euros(brut),
      detail:
        `net ${euros(net)} (frais ${euros(frais)})` +
        (lignes.length > 1 ? ` · ${lignes.map((c) => `${nomCompte(c.compteId)} : ${euros(c.brut)}`).join(' · ')}` : ''),
    };
    const pv = plusValues.find((x) => x.annee === annee);
    if (!pv) return [tuileCession];
    const pareil = Math.abs(pv.plusValueAbattue - pv.plusValue) < 0.005;
    const lignesPv = pareil
      ? [`Imposable : ${euros(pv.pfu.imposable)}`]
      : [
          `Flat tax : ${euros(pv.pfu.imposable)} imposable`,
          `Barème : ${euros(pv.bareme.imposable)} imposable (après abattement : ${euros(pv.plusValueAbattue)})`,
        ];
    if (pv.pfu.reportUtilise > 0) lignesPv.push(`Pertes passées déduites : ${euros(pv.pfu.reportUtilise)}`);
    if (pv.pfu.reportRestant > 0 || pv.bareme.reportRestant > 0)
      lignesPv.push(
        `Pertes à reporter : ${euros(pv.pfu.reportRestant)}` +
          (pv.bareme.reportRestant === pv.pfu.reportRestant ? '' : ` (barème : ${euros(pv.bareme.reportRestant)})`),
      );
    if (pv.incertain) lignesPv.push('Abattement à vérifier : dates d’achat approximatives.');
    return [
      tuileCession,
      {
        label: `+/- value ${annee} (CTO, au PRU)`,
        valeur: euros(pv.plusValue),
        cls: signe(pv.plusValue),
        lignes: lignesPv,
      },
    ];
  });
  const perfLatente = r.investi > 0 ? r.plusValueLatente / r.investi : null;
  const tuiles: Tuile[] = [
    { label: 'Valeur du portefeuille', valeur: euros(r.valeur) },
    { label: 'Montant investi', valeur: euros(r.investi) },
    {
      label: 'Plus-value latente',
      valeur: euros(r.plusValueLatente),
      detail: pourcent(perfLatente),
      cls: signe(r.plusValueLatente),
    },
    {
      label: 'Plus-value réalisée',
      valeur: euros(r.plusValueRealisee),
      cls: signe(r.plusValueRealisee),
    },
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
            <div className={`tuile-valeur ${t.cls ?? ''}`}>{t.valeur}</div>
            {t.detail && <div className={`tuile-detail ${t.cls ?? ''}`}>{t.detail}</div>}
            {t.lignes?.map((l) => (
              <div className="tuile-detail" key={l}>
                {l}
              </div>
            ))}
          </div>
        ))}
      </div>
      {plusValues.length > 0 && (
        <p className="sous">
          +/- values : estimation, pas un calcul fiscal officiel (comptes-titres seulement ; le PEA n’est pas imposé
          tant que l’argent y reste). L’abattement (50 % de 2 à 8 ans, 65 % au-delà) ne concerne que les actions
          achetées avant 2018 et seulement si vous choisissez le barème. Les pertes se déduisent des gains des 10 années
          suivantes.
        </p>
      )}
      {r.coursManquants.length > 0 && (
        <p className="avertissement">
          Cours non renseigné pour {r.coursManquants.join(', ')} : ces lignes sont comptées à leur PRU.
        </p>
      )}
    </section>
  );
}
