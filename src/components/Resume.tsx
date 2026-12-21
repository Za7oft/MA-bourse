import type { Compte, Resume as R, Transaction } from '../types';
import {
  calculerCessions,
  calculerDividendes,
  calculerPlusValuesFiscales,
  impotPlusValues,
  TAUX_IR_FORFAITAIRE,
  TAUX_PRELEVEMENTS_SOCIAUX,
} from '../portfolio';
import { euros, pourcent, signe } from '../format';

interface Tuile {
  label: string;
  valeur: string;
  detail?: string;
  cls?: string;
  lignes?: string[];
  /** Tuile sur toute la largeur (texte long). */
  large?: boolean;
}

export function Resume({
  r,
  transactions,
  comptes,
  tmi,
  onTmi,
}: {
  r: R;
  transactions: Transaction[];
  comptes: Compte[];
  /** Tranche d'imposition, en %. */
  tmi: number;
  onTmi: (tmi: number) => void;
}) {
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
    const impots = impotPlusValues(pv, tmi);
    const resteApres = (impot: number) => euros(Math.max(pv.plusValue, 0) - impot);
    const lignesPv = [`Plus-values : ${euros(pv.gains)} · Moins-values : ${euros(pv.pertes)}`];
    if (pv.pfu.reportUtilise > 0) lignesPv.push(`Pertes des années passées déduites : ${euros(pv.pfu.reportUtilise)}`);
    if (pv.pfu.imposable <= 0 && pv.bareme.imposable <= 0) lignesPv.push('Pas d’impôt cette année.');
    else {
      const tauxFlat = String(TAUX_IR_FORFAITAIRE + TAUX_PRELEVEMENTS_SOCIAUX).replace('.', ',');
      lignesPv.push(
        `Flat tax (${tauxFlat} %) : impôt ${euros(impots.flatTax)}, il reste (= gain final) ${resteApres(impots.flatTax)}`,
      );
      lignesPv.push(
        `Barème (tranche ${tmi} %) : ` +
          (impots.abattement > 0 ? `abattement ${euros(impots.abattement)}, ` : 'pas d’abattement, ') +
          `impôt ${euros(impots.bareme)}, il reste (= gain final) ${resteApres(impots.bareme)}`,
      );
    }
    if (pv.pfu.reportRestant > 0 || pv.bareme.reportRestant > 0)
      lignesPv.push(
        `Moins-values à reporter sur les années suivantes : ${euros(pv.pfu.reportRestant)}` +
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
        large: true,
      },
    ];
  });
  // Dividendes, une tuile par année : brut (avant impôts et avant tout abattement), puis prélevé, net et par compte.
  const dividendes = calculerDividendes(transactions);
  const tuilesDividendes = [...new Set(dividendes.map((d) => d.annee))].map((annee): Tuile => {
    const lignes = dividendes.filter((d) => d.annee === annee);
    const brut = lignes.reduce((s, d) => s + d.brut, 0);
    const retenues = lignes.reduce((s, d) => s + d.retenues, 0);
    return {
      label: `Dividendes ${annee} (brut)`,
      valeur: euros(brut),
      detail:
        `net ${euros(brut - retenues)} (impôts prélevés ${euros(retenues)})` +
        (lignes.length > 1 ? ` · ${lignes.map((d) => `${nomCompte(d.compteId)} : ${euros(d.brut)}`).join(' · ')}` : ''),
    };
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
    ...tuilesDividendes,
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
          <div className={`tuile ${t.large ? 'large' : ''}`} key={t.label}>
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
          suivantes. Impôt : flat tax = 12,8 % d’impôt + 18,6 % de prélèvements sociaux ; barème = votre tranche sur la
          plus-value après abattement + 18,6 % de prélèvements sociaux sur la plus-value sans abattement. « Il reste (=
          gain final) » = plus-value de l’année (frais d’achat et de vente déjà déduits) moins l’impôt : ce que vous
          gagnez vraiment.
        </p>
      )}
      {plusValues.length > 0 && (
        <label className="choix-tmi">
          Votre tranche d’imposition (pour le barème)
          <select value={tmi} onChange={(e) => onTmi(Number(e.target.value))}>
            {[0, 11, 30, 41, 45].map((t) => (
              <option key={t} value={t}>
                {t} %
              </option>
            ))}
          </select>
        </label>
      )}
      {r.coursManquants.length > 0 && (
        <p className="avertissement">
          Cours non renseigné pour {r.coursManquants.join(', ')} : ces lignes sont comptées à leur PRU.
        </p>
      )}
    </section>
  );
}
