// Simulateur de vente : récupérer sa mise, dividendes perdus, rachat si le cours baisse.
import { calculerFrais, type Tarif } from './frais';
import { TAUX_IR_FORFAITAIRE, TAUX_PRELEVEMENTS_SOCIAUX, tauxAbattement } from './portfolio';
import type { Transaction, TypeCompte } from './types';

const arrondi = (x: number) => Math.round(x * 100) / 100;

/** Ce qu'il faut savoir d'une action pour simuler ses ventes. */
export interface ContexteSimulation {
  /** Actions détenues. */
  quantite: number;
  /** Prix de revient unitaire, frais d'achat inclus (celui du calcul fiscal). */
  pru: number;
  /** Mise de départ des actions détenues (quantité × PRU). */
  investi: number;
  typeCompte: TypeCompte;
  tarif: Tarif;
  /** Taxe sur les transactions financières (en %) à payer en cas de rachat, 0 sinon. */
  tauxTTF: number;
  /** Taux d'impôt sur la plus-value (fraction : 0,314 pour la flat tax). 0 sur un PEA. */
  tauxImpot: number;
  /** Dividende annuel par action, brut et net reçu (d'après l'année de référence). */
  dividende: { brut: number; net: number };
  /**
   * Calcul détaillé de l'impôt (compte-titres) : remplace tauxImpot.
   * Abattement pour durée de détention au barème (actions d'avant 2018, premières achetées vendues d'abord)
   * et moins-values déduites.
   */
  fiscal?: {
    regime: 'bareme' | 'flat';
    /** Tranche d'imposition, en %. */
    tmi: number;
    /** Actions encore détenues, par date d'achat (les plus anciennes d'abord). */
    lots: Lot[];
    /** Moins-values à déduire des plus-values du plan. */
    moinsValues: number;
    /** Date de la vente (AAAA-MM-JJ), pour la durée de détention. */
    dateVente: string;
  };
}

export interface Lot {
  date: string;
  quantite: number;
  /** Date d'achat inconnue (« avant 2026 ») : pas d'abattement compté. */
  inconnue?: boolean;
}

/** Ce qui change d'une vente à la suivante dans un plan : actions restantes par date d'achat, pertes à déduire. */
export interface EtatFiscal {
  lots: Lot[];
  pertes: number;
}

export interface VenteSimulee {
  quantite: number;
  prix: number;
  brut: number;
  frais: number;
  plusValue: number;
  impot: number;
  /** Argent qui reste vraiment : brut − frais − impôt. */
  net: number;
  /** Dividendes qui ne seront plus touchés chaque année. */
  dividendesPerdusNet: number;
  dividendesPerdusBrut: number;
  /** Abattement pour durée de détention (barème). */
  abattement: number;
  /** Moins-values déduites de cette plus-value. */
  pertesDeduites: number;
  /** Plus-value ajoutée aux revenus imposés au barème (après pertes et abattement). */
  imposableBareme: number;
  etatApres: EtatFiscal | null;
}

/** Une vente de n actions au prix p (le PRU ne change pas quand on vend). */
export function venteSimulee(c: ContexteSimulation, n: number, prix: number, etat?: EtatFiscal): VenteSimulee {
  const brut = arrondi(n * prix);
  const frais = calculerFrais(brut, c.tarif, { achat: false, ttf: false, tauxTTF: 0 }).total;
  const plusValue = arrondi(brut - frais - n * c.pru);
  let impot = c.typeCompte === 'CTO' ? arrondi(Math.max(0, plusValue) * c.tauxImpot) : 0;
  let abattement = 0;
  let pertesDeduites = 0;
  let imposableBareme = 0;
  let etatApres: EtatFiscal | null = null;
  const f = c.fiscal;
  if (c.typeCompte === 'CTO' && f) {
    const e = etat ?? { lots: f.lots, pertes: f.moinsValues };
    // Les actions vendues sont les plus anciennes (règle fiscale pour la durée de détention).
    const lots = e.lots.map((l) => ({ ...l }));
    let aPrendre = n;
    let tauxMoyen = 0;
    for (const l of lots) {
      if (aPrendre <= 0) break;
      const pris = Math.min(l.quantite, aPrendre);
      tauxMoyen += l.inconnue ? 0 : (pris / n) * tauxAbattement(l.date, f.dateVente);
      l.quantite -= pris;
      aPrendre -= pris;
    }
    let pertes = e.pertes;
    if (plusValue <= 0) {
      impot = 0;
      pertes = arrondi(pertes - plusValue);
    } else {
      pertesDeduites = Math.min(pertes, plusValue);
      pertes = arrondi(pertes - pertesDeduites);
      const imposable = plusValue - pertesDeduites;
      if (f.regime === 'flat') impot = arrondi((imposable * (TAUX_IR_FORFAITAIRE + TAUX_PRELEVEMENTS_SOCIAUX)) / 100);
      else {
        abattement = arrondi(imposable * tauxMoyen);
        imposableBareme = arrondi(imposable - abattement);
        impot = arrondi((imposableBareme * f.tmi) / 100 + (imposable * TAUX_PRELEVEMENTS_SOCIAUX) / 100);
      }
    }
    etatApres = { lots: lots.filter((l) => l.quantite > 0), pertes };
  }
  return {
    quantite: n,
    prix,
    brut,
    frais,
    plusValue,
    impot,
    net: arrondi(brut - frais - impot),
    dividendesPerdusNet: arrondi(n * c.dividende.net),
    dividendesPerdusBrut: arrondi(n * c.dividende.brut),
    abattement,
    pertesDeduites: arrondi(pertesDeduites),
    imposableBareme,
    etatApres,
  };
}

/** Combien d'actions on peut racheter au prix r avec une somme, frais d'achat (et taxe) compris. */
export function actionsRachetables(c: ContexteSimulation, somme: number, r: number): number {
  if (!(r > 0) || !(somme > 0)) return 0;
  const cout = (k: number) =>
    k * r + calculerFrais(k * r, c.tarif, { achat: true, ttf: c.tauxTTF > 0, tauxTTF: c.tauxTTF }).total;
  let k = Math.floor(somme / r);
  while (k > 0 && cout(k) > somme + 1e-9) k--;
  return k;
}

/** Prix de rachat le plus haut qui permet de racheter au moins n actions avec la somme. */
export function prixRachatEquilibre(c: ContexteSimulation, somme: number, n: number): number {
  if (!(n > 0) || !(somme > 0)) return 0;
  let bas = 0;
  let haut = somme / n;
  for (let i = 0; i < 60; i++) {
    const m = (bas + haut) / 2;
    if (actionsRachetables(c, somme, m) >= n) bas = m;
    else haut = m;
  }
  return Math.floor(bas * 100) / 100;
}

/** Plus petit nombre d'actions à vendre au prix p pour récupérer `part` (1 = 100 %) de la mise. null si impossible. */
export function quantitePourRecuperer(c: ContexteSimulation, prix: number, part: number): number | null {
  const cible = c.investi * part;
  if (cible <= 0) return 0;
  for (let n = 1; n <= c.quantite; n++) if (venteSimulee(c, n, prix).net >= cible - 0.005) return n;
  return null;
}

/** Prix auquel vendre n actions pour récupérer `part` de la mise (impôt et frais déduits). */
export function prixPourRecuperer(c: ContexteSimulation, n: number, part: number): number | null {
  if (!(n > 0) || n > c.quantite) return null;
  const cible = c.investi * part;
  let bas = 0;
  let haut = Math.max(1, (cible / n) * 4 + c.pru * 4);
  if (venteSimulee(c, n, haut).net < cible) return null;
  for (let i = 0; i < 60; i++) {
    const m = (bas + haut) / 2;
    if (venteSimulee(c, n, m).net >= cible) haut = m;
    else bas = m;
  }
  return Math.ceil(haut * 100) / 100;
}

export interface EtapePlan extends VenteSimulee {
  /** Actions qui restent après cette vente. */
  reste: number;
  /** Mise pas encore récupérée après cette vente (négative : tout est récupéré, et plus). */
  miseRestante: number;
}

/** Plusieurs ventes à la suite : après chacune, ce qui reste et la mise pas encore récupérée (null : ligne vide). */
export function planDeVentes(
  c: ContexteSimulation,
  lignes: { quantite: number; prix: number }[],
): (EtapePlan | null)[] {
  let reste = c.quantite;
  let mise = c.investi;
  let etat: EtatFiscal | null = null;
  const etapes: (EtapePlan | null)[] = [];
  for (const l of lignes) {
    const n = Math.min(l.quantite, reste);
    if (!(l.quantite > 0) || !(l.prix > 0) || n <= 0) {
      etapes.push(null);
      continue;
    }
    const v = venteSimulee(c, n, l.prix, etat ?? undefined);
    etat = v.etatApres;
    reste -= n;
    mise = arrondi(mise - v.net);
    etapes.push({ ...v, reste, miseRestante: mise });
  }
  return etapes;
}

/**
 * Dividende annuel par action, d'après les dividendes reçus dans l'année :
 * chaque versement est divisé par le nombre d'actions détenues ce jour-là.
 */
export function dividendeParAction(
  transactions: Transaction[],
  compteId: string,
  ticker: string,
  annee: string,
): { brut: number; net: number } {
  const propres = transactions
    .filter((t) => t.compteId === compteId && t.ticker === ticker)
    .sort((a, b) => a.date.localeCompare(b.date));
  let brut = 0;
  let net = 0;
  for (const d of propres) {
    if (d.type !== 'dividende' || !d.date.startsWith(annee)) continue;
    const q = propres
      .filter((t) => t.date <= d.date && (t.type === 'achat' || t.type === 'vente'))
      .reduce((s, t) => s + (t.type === 'achat' ? t.quantite : -t.quantite), 0);
    if (q > 0) {
      brut += d.prix / q;
      net += (d.prix - d.frais) / q;
    }
  }
  return { brut: Math.round(brut * 10000) / 10000, net: Math.round(net * 10000) / 10000 };
}

/** Actions encore détenues, par date d'achat : les ventes passées ont pris les plus anciennes d'abord. */
export function lotsRestants(transactions: Transaction[], compteId: string, ticker: string): Lot[] {
  const propres = transactions
    .filter((t) => t.compteId === compteId && t.ticker === ticker && (t.type === 'achat' || t.type === 'vente'))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.type === 'achat' ? -1 : 1));
  const lots: Lot[] = [];
  for (const t of propres) {
    if (t.type === 'achat')
      lots.push({
        date: t.date,
        quantite: t.quantite,
        ...(t.dateApprox && !/^\d{4}$/.test(t.dateApprox.trim()) ? { inconnue: true } : {}),
      });
    else {
      let q = t.quantite;
      for (const l of lots) {
        if (q <= 0) break;
        const pris = Math.min(l.quantite, q);
        l.quantite -= pris;
        q -= pris;
      }
    }
  }
  return lots.filter((l) => l.quantite > 0);
}

/**
 * Argent déjà récupéré sur une action, depuis le dernier moment où elle était à 0 :
 * ventes après frais, moins l'impôt estimé sur leur plus-value (au PRU, taux donné), plus les dividendes nets
 * si demandé. Reste à récupérer = tout ce qui a été payé − ce qui est déjà récupéré.
 */
export function miseARecuperer(
  transactions: Transaction[],
  compteId: string,
  ticker: string,
  tauxImpot: number,
  avecDividendes: boolean,
) {
  const propres = transactions
    .filter((t) => t.compteId === compteId && t.ticker === ticker)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.type === 'achat' ? -1 : 1));
  let quantite = 0;
  let cout = 0;
  let paye = 0;
  let ventesNettes = 0;
  let impot = 0;
  let dividendes = 0;
  for (const t of propres) {
    if (t.type === 'achat' && t.quantite > 0) {
      if (quantite <= 0) {
        // Nouvelle période de détention : on repart de zéro.
        paye = ventesNettes = impot = dividendes = 0;
        cout = 0;
      }
      quantite += t.quantite;
      cout += t.quantite * t.prix + t.frais;
      paye += t.quantite * t.prix + t.frais;
    } else if (t.type === 'vente' && t.quantite > 0 && quantite > 0) {
      const pru = cout / quantite;
      const net = t.quantite * t.prix - t.frais;
      const pv = net - pru * t.quantite;
      ventesNettes += net;
      impot += Math.max(0, pv) * tauxImpot;
      cout -= pru * Math.min(t.quantite, quantite);
      quantite -= t.quantite;
    } else if (t.type === 'dividende' && quantite > 0) {
      dividendes += t.prix - t.frais;
    }
  }
  const recupere = ventesNettes - impot + (avecDividendes ? dividendes : 0);
  return {
    paye: arrondi(paye),
    ventesNettes: arrondi(ventesNettes),
    impot: arrondi(impot),
    dividendes: arrondi(dividendes),
    recupere: arrondi(recupere),
    reste: arrondi(paye - recupere),
  };
}
