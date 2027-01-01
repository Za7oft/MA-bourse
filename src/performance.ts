import {
  calculerDividendes,
  calculerPlusValuesFiscales,
  calculerPositions,
  detailPosition,
  tauxAbattement,
  TAUX_IR_FORFAITAIRE,
  TAUX_PRELEVEMENTS_SOCIAUX,
} from './portfolio';
import { lotsRestants } from './simulateur';
import type { Position, Transaction } from './types';

const arrondi = (x: number) => Math.round(x * 100) / 100;

/**
 * Plus-value latente après impôt, « si je vendais tout aujourd'hui » (estimation).
 * Compte-titres : pertes reportées déduites ; barème avec abattement pour les actions d'avant 2018
 * (les plus anciennes vendues d'abord). PEA : rien tant que l'argent reste dans le plan ;
 * en cas de retrait, 18,6 % de prélèvements sociaux après 5 ans, 31,4 % avant.
 */
export function latenteApresImpot(
  positions: Position[],
  transactions: Transaction[],
  typeCompte: 'PEA' | 'CTO',
  tmi: number,
  options: { aujourdhui: string; peaPlusDe5Ans?: boolean },
) {
  const ouvertes = positions.filter((p) => p.quantite > 0 && p.plusValueLatente != null);
  const pv = arrondi(ouvertes.reduce((s, p) => s + (p.plusValueLatente ?? 0), 0));
  if (typeCompte === 'PEA') {
    const taux =
      (options.peaPlusDe5Ans ? TAUX_PRELEVEMENTS_SOCIAUX : TAUX_IR_FORFAITAIRE + TAUX_PRELEVEMENTS_SOCIAUX) / 100;
    const impot = arrondi(Math.max(0, pv) * taux);
    return {
      pv,
      abattement: 0,
      pertesDeduites: 0,
      impotFlat: impot,
      impotBareme: impot,
      netFlat: pv - impot,
      netBareme: pv - impot,
    };
  }
  // Part de la plus-value qui reste imposable après abattement, action par action.
  let abattue = 0;
  for (const p of ouvertes) {
    const lots = lotsRestants(transactions, p.compteId, p.ticker);
    const total = lots.reduce((s, l) => s + l.quantite, 0);
    let taux = 0;
    if (total > 0)
      for (const l of lots) if (!l.inconnue) taux += (l.quantite / total) * tauxAbattement(l.date, options.aujourdhui);
    abattue += (p.plusValueLatente ?? 0) * (1 - taux);
  }
  const comptes = [...new Set(ouvertes.map((p) => p.compteId))];
  const annees = calculerPlusValuesFiscales(transactions, comptes).sort((a, b) => b.annee.localeCompare(a.annee));
  const dernier = annees[0];
  const reportPfu = dernier?.pfu.reportRestant ?? 0;
  const reportBareme = dernier?.bareme.reportRestant ?? 0;
  const imposable = Math.max(0, pv - reportPfu);
  const imposableBareme = Math.max(0, abattue - reportBareme);
  const ps = (imposable * TAUX_PRELEVEMENTS_SOCIAUX) / 100;
  const impotFlat = arrondi((imposable * TAUX_IR_FORFAITAIRE) / 100 + ps);
  const impotBareme = arrondi((imposableBareme * tmi) / 100 + ps);
  return {
    pv,
    abattement: arrondi(Math.max(0, pv - abattue)),
    pertesDeduites: arrondi(Math.min(Math.max(0, pv), reportPfu)),
    impotFlat,
    impotBareme,
    netFlat: arrondi(pv - impotFlat),
    netBareme: arrondi(pv - impotBareme),
  };
}

/** Gain d'une année sur un PEA : plus-values des ventes et dividendes (rien n'est imposé dans le plan). */
export function gainAnnuelPea(transactions: Transaction[], comptesPea: string[], annee: string) {
  const tx = transactions.filter((t) => comptesPea.includes(t.compteId));
  const pv = calculerPlusValuesFiscales(tx, comptesPea).find((x) => x.annee === annee);
  const plusValue = pv?.plusValue ?? 0;
  const div = calculerDividendes(tx).filter((d) => d.annee === annee);
  const dividendes = div.reduce((s, d) => s + d.brut, 0);
  const investi = calculerPositions(
    tx.filter((t) => t.date <= `${annee}-12-31`),
    {},
  )
    .filter((p) => p.quantite > 0)
    .reduce((s, p) => s + p.investi, 0);
  return { plusValue, dividendes, brut: arrondi(plusValue + dividendes), investi, vide: !pv && div.length === 0 };
}

/**
 * Rendement des ventes : plus-value réalisée rapportée au prix de revient des actions vendues (frais compris).
 * Au PRU, et « lignes choisies » (pour les ventes sans choix, le PRU est utilisé).
 */
export function rendementVentes(transactions: Transaction[], comptesIds: string[], annee?: string) {
  let pvPru = 0;
  let coutPru = 0;
  let pvLignes = 0;
  let coutLignes = 0;
  let ventes = 0;
  let nonChoisies = 0;
  const titres = new Set(
    transactions
      .filter((t) => comptesIds.includes(t.compteId) && (t.type === 'achat' || t.type === 'vente'))
      .map((t) => `${t.compteId}|${t.ticker}`),
  );
  for (const cle of titres) {
    const [compteId, ticker] = cle.split('|');
    for (const v of detailPosition(transactions, compteId, ticker).ventes) {
      if (annee && !v.t.date.startsWith(annee)) continue;
      ventes++;
      pvPru += v.plusValuePru;
      coutPru += v.net - v.plusValuePru;
      if (v.plusValueLignes != null && !v.aRevoir) {
        pvLignes += v.plusValueLignes;
        coutLignes += v.net - v.plusValueLignes;
      } else {
        nonChoisies++;
        pvLignes += v.plusValuePru;
        coutLignes += v.net - v.plusValuePru;
      }
    }
  }
  return {
    ventes,
    nonChoisies,
    pvPru: arrondi(pvPru),
    coutPru: arrondi(coutPru),
    pctPru: coutPru > 0 ? pvPru / coutPru : null,
    pvLignes: arrondi(pvLignes),
    coutLignes: arrondi(coutLignes),
    pctLignes: coutLignes > 0 ? pvLignes / coutLignes : null,
  };
}
