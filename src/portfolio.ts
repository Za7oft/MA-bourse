import {
  estOperationTitre,
  type Cours,
  type Devise,
  type FiscaliteDividende,
  type Position,
  type Resume,
  type Transaction,
} from './types';

export interface ContexteDevises {
  /** Monnaie de cotation d'une action. */
  deviseDe: (ticker: string) => Devise;
  /** Taux du jour : combien de dollars pour 1 €. */
  tauxActuel: number | null;
}

const EPS = 1e-9;

const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/**
 * Calcule les positions par la méthode du prix moyen pondéré (PRU),
 * celle retenue par l'administration fiscale française :
 * - un achat augmente le coût total (prix × quantité + frais) ;
 * - une vente sort les titres au PRU courant, la plus-value réalisée
 *   vaut (prix de vente × quantité − frais) − PRU × quantité.
 * Une même action détenue dans deux comptes donne deux positions distinctes,
 * chacune avec son PRU (c'est ainsi que l'impôt les traite).
 */
export function calculerPositions(transactions: Transaction[], cours: Cours, devises?: ContexteDevises): Position[] {
  const tri = transactions
    .filter(estOperationTitre)
    .sort((a, b) => a.date.localeCompare(b.date) || ordre(a) - ordre(b));
  const parCle = new Map<string, Position>();
  // Coût en dollars (chaque achat au taux de son jour), pour les actions cotées en dollars.
  const coutDevise = new Map<string, number | null>();

  for (const t of tri) {
    const cle = `${t.compteId}|${t.ticker}`;
    const p = parCle.get(cle) ?? nouvellePosition(t);
    if (t.nom) p.nom = t.nom;
    if (t.isin) p.isin = t.isin;

    if (t.type === 'achat') {
      p.investi += t.quantite * t.prix + t.frais;
      p.quantite += t.quantite;
      const cd = coutDevise.has(cle) ? coutDevise.get(cle)! : 0;
      coutDevise.set(
        cle,
        cd != null && t.taux ? cd + (t.quantite * t.prix + t.frais) * t.taux : t.quantite > 0 ? null : cd,
      );
    } else if (t.type === 'vente') {
      if (t.quantite > p.quantite + EPS) {
        throw new Error(
          `Vente de ${t.quantite} ${t.ticker} le ${dateFr(t.date)} : seulement ${p.quantite} sur ce compte à cette date.`,
        );
      }
      const pru = p.quantite > 0 ? p.investi / p.quantite : 0;
      const coutSorti = pru * t.quantite;
      p.plusValueRealisee += t.quantite * t.prix - t.frais - coutSorti;
      const cd = coutDevise.get(cle);
      if (cd != null && p.quantite > 0) coutDevise.set(cle, cd * (1 - t.quantite / p.quantite));
      p.investi -= coutSorti;
      p.quantite -= t.quantite;
      if (p.quantite < EPS) {
        p.quantite = 0;
        p.investi = 0;
        coutDevise.set(cle, 0);
      }
    } else {
      p.dividendes += t.prix - t.frais;
    }
    parCle.set(cle, p);
  }

  return [...parCle.values()].map((p) => {
    const pru = p.quantite > 0 ? p.investi / p.quantite : 0;
    const devise = devises?.deviseDe(p.ticker) ?? 'EUR';
    const c = cours[p.ticker];
    const coursDevise = c != null && Number.isFinite(c) ? c : null;
    const taux = devises?.tauxActuel ?? null;
    // Le cours d'une action en dollars est tapé en dollars : on le convertit au taux du jour.
    const coursActuel = coursDevise == null ? null : devise === 'EUR' ? coursDevise : taux ? coursDevise / taux : null;
    const valeur = coursActuel != null ? coursActuel * p.quantite : null;
    const plusValueLatente = valeur != null ? valeur - p.investi : null;
    const cd = coutDevise.get(`${p.compteId}|${p.ticker}`);
    const pruDevise = devise === 'USD' && cd != null && p.quantite > 0 ? cd / p.quantite : null;
    // Part due à l'action : (valeur en $ − coût en $), convertie au taux du jour ; le reste vient du dollar.
    const partAction =
      pruDevise != null && coursDevise != null && taux ? ((coursDevise - pruDevise) * p.quantite) / taux : null;
    return {
      ...p,
      pru,
      coursActuel,
      valeur,
      plusValueLatente,
      plusValueLatentePct: plusValueLatente != null && p.investi > 0 ? plusValueLatente / p.investi : null,
      devise,
      coursDevise: devise === 'EUR' ? coursActuel : coursDevise,
      pruDevise,
      partAction,
      partDevise: partAction != null && plusValueLatente != null ? plusValueLatente - partAction : null,
    };
  });
}

export function calculerResume(positions: Position[], transactions: Transaction[]): Resume {
  const ouvertes = positions.filter((p) => p.quantite > 0);
  return {
    investi: somme(ouvertes.map((p) => p.investi)),
    valeur: somme(ouvertes.map((p) => p.valeur ?? p.investi)),
    plusValueLatente: somme(ouvertes.map((p) => p.plusValueLatente ?? 0)),
    plusValueRealisee: somme(positions.map((p) => p.plusValueRealisee)),
    dividendes: somme(positions.map((p) => p.dividendes)),
    fraisOperations: somme(transactions.filter((t) => t.type === 'achat' || t.type === 'vente').map((t) => t.frais)),
    fraisCompte: montants(transactions, 'frais_compte'),
    versements: montants(transactions, 'versement'),
    retraits: montants(transactions, 'retrait'),
    coursManquants: ouvertes.filter((p) => p.coursActuel == null).map((p) => p.ticker),
  };
}

function montants(transactions: Transaction[], type: Transaction['type']): number {
  return somme(transactions.filter((t) => t.type === type).map((t) => t.prix));
}

function nouvellePosition(t: Transaction): Position {
  return {
    compteId: t.compteId,
    ticker: t.ticker,
    nom: t.nom,
    quantite: 0,
    pru: 0,
    investi: 0,
    coursActuel: null,
    valeur: null,
    plusValueLatente: null,
    plusValueLatentePct: null,
    plusValueRealisee: 0,
    dividendes: 0,
    devise: 'EUR',
    coursDevise: null,
    pruDevise: null,
    partAction: null,
    partDevise: null,
  };
}

/** Le même jour, on traite les achats avant les ventes. */
function ordre(t: Transaction): number {
  return t.type === 'achat' ? 0 : t.type === 'dividende' ? 1 : 2;
}

function somme(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}

/**
 * Applique plusieurs modifications d'un coup. Chacune n'est gardée que si l'historique reste cohérent
 * (par exemple une vente n'est acceptée que si les achats correspondants sont déjà complétés).
 * Les achats sont essayés avant les ventes, pour qu'une vente puisse s'appuyer sur un achat du même lot.
 */
export function appliquerModifications(
  transactions: Transaction[],
  modifs: Transaction[],
): { transactions: Transaction[]; erreurs: Record<string, string> } {
  const erreurs: Record<string, string> = {};
  let courant = transactions;
  const tri = [...modifs].sort((a, b) => a.date.localeCompare(b.date) || ordre(a) - ordre(b));
  // Plusieurs passages : une vente refusée au premier tour peut passer une fois un achat plus tardif ajouté.
  let restants = tri;
  for (let tour = 0; tour < 3 && restants.length > 0; tour++) {
    const refuses: Transaction[] = [];
    for (const m of restants) {
      const essai = courant.map((x) => (x.id === m.id ? m : x));
      try {
        calculerPositions(essai, {});
        courant = essai;
        delete erreurs[m.id];
      } catch (e) {
        erreurs[m.id] = (e as Error).message;
        refuses.push(m);
      }
    }
    if (refuses.length === restants.length) break;
    restants = refuses;
  }
  return { transactions: courant, erreurs };
}

export interface LigneAchat {
  t: Transaction;
  /** Coût par action, frais d'achat inclus. */
  coutUnitaire: number;
  /** Actions de cette ligne déjà rattachées à des ventes. */
  vendues: number;
}

/** Part d'une vente rattachée à une ligne d'achat. */
export interface PartVente {
  achat: Transaction;
  quantite: number;
  /** Prix d'achat + part des frais d'achat, pour ces actions. */
  cout: number;
  /** Prix de vente − part des frais de vente, pour ces actions. */
  net: number;
  plusValue: number;
}

export interface LigneVente {
  t: Transaction;
  /** PRU au moment de la vente. */
  pru: number;
  /** Montant encaissé, frais déduits. */
  net: number;
  /** Plus-value par rapport au PRU (calcul fiscal officiel du compte-titres). */
  plusValuePru: number;
  /** Lignes d'achat choisies pour cette vente (vide si aucun choix). */
  parts: PartVente[];
  /** Plus-value par rapport aux lignes choisies (null si aucun choix). */
  plusValueLignes: number | null;
  /** Problème dans le choix (quantités qui ne correspondent plus, achat supprimé…). */
  aRevoir: string | null;
}

export interface DetailPosition {
  achats: LigneAchat[];
  ventes: LigneVente[];
  dividendes: Transaction[];
  /** Achats et ventes dont la quantité reste à saisir. */
  incompletes: Transaction[];
}

const coutAchat = (a: Transaction, q: number) => q * a.prix + (a.frais * q) / a.quantite;

/**
 * Toutes les lignes d'une action dans un compte, dans l'ordre chronologique.
 * Plus-value = (prix de vente × quantité − frais de vente) − (prix d'achat × quantité + frais d'achat).
 * Quand une partie seulement d'une ligne est vendue, on prend la même part de ses frais.
 */
export function detailPosition(transactions: Transaction[], compteId: string, ticker: string): DetailPosition {
  const lignes = transactions
    .filter((t) => t.compteId === compteId && t.ticker === ticker && estOperationTitre(t))
    .sort((a, b) => a.date.localeCompare(b.date) || ordre(a) - ordre(b));
  const d: DetailPosition = { achats: [], ventes: [], dividendes: [], incompletes: [] };
  const achats = new Map<string, LigneAchat>();
  let quantite = 0;
  let investi = 0;
  for (const t of lignes) {
    if (t.type === 'dividende') {
      d.dividendes.push(t);
    } else if (!(t.quantite > 0)) {
      d.incompletes.push(t);
    } else if (t.type === 'achat') {
      quantite += t.quantite;
      investi += t.quantite * t.prix + t.frais;
      const l = { t, coutUnitaire: (t.quantite * t.prix + t.frais) / t.quantite, vendues: 0 };
      achats.set(t.id, l);
      d.achats.push(l);
    } else {
      const pru = quantite > 0 ? investi / quantite : 0;
      const net = t.quantite * t.prix - t.frais;
      const parts: PartVente[] = [];
      let aRevoir: string | null = null;
      // Une seule ligne d'achat encore en portefeuille : elle est choisie d'office.
      let affectations = t.affectations ?? [];
      if (!affectations.length) {
        const restantes = [...achats.values()].filter((l) => l.t.quantite - l.vendues > EPS);
        if (restantes.length === 1 && restantes[0].t.quantite - restantes[0].vendues >= t.quantite - EPS)
          affectations = [{ achatId: restantes[0].t.id, quantite: t.quantite }];
      }
      for (const a of affectations) {
        const l = achats.get(a.achatId);
        if (!l) {
          aRevoir = 'Une ligne d’achat choisie n’existe plus (ou est datée après la vente).';
          continue;
        }
        l.vendues += a.quantite;
        if (l.vendues > l.t.quantite + EPS)
          aRevoir = `La ligne d’achat du ${dateFr(l.t.date)} est vendue plus d’une fois.`;
        const netPart = a.quantite * t.prix - (t.frais * a.quantite) / t.quantite;
        const cout = coutAchat(l.t, a.quantite);
        parts.push({ achat: l.t, quantite: a.quantite, cout, net: netPart, plusValue: netPart - cout });
      }
      const choisies = parts.reduce((s, x) => s + x.quantite, 0);
      if (parts.length > 0 && !aRevoir && Math.abs(choisies - t.quantite) > EPS) {
        aRevoir = `${nombreTexte(choisies)} actions choisies pour une vente de ${nombreTexte(t.quantite)}.`;
      }
      d.ventes.push({
        t,
        pru,
        net,
        plusValuePru: net - pru * t.quantite,
        parts,
        plusValueLignes: parts.length > 0 ? parts.reduce((s, x) => s + x.plusValue, 0) : null,
        aRevoir,
      });
      investi -= pru * Math.min(t.quantite, quantite);
      quantite -= t.quantite;
      if (quantite < EPS) {
        quantite = 0;
        investi = 0;
      }
    }
  }
  return d;
}

const nombreTexte = (x: number) => String(x).replace('.', ',');

/** Montant des cessions (ventes) d'une année sur un compte. */
export interface Cession {
  annee: string;
  compteId: string;
  nbVentes: number;
  /** Quantité × prix de vente. */
  brut: number;
  frais: number;
  /** Brut moins les frais de vente. */
  net: number;
}

/** Total des ventes par année et par compte, de la plus récente à la plus ancienne. */
export function calculerCessions(transactions: Transaction[]): Cession[] {
  const parCle = new Map<string, Cession>();
  for (const t of transactions) {
    if (t.type !== 'vente' || !(t.quantite > 0)) continue;
    const annee = t.date.slice(0, 4);
    const cle = `${annee}|${t.compteId}`;
    const c = parCle.get(cle) ?? { annee, compteId: t.compteId, nbVentes: 0, brut: 0, frais: 0, net: 0 };
    const brut = t.quantite * t.prix;
    c.nbVentes++;
    c.brut += brut;
    c.frais += t.frais;
    c.net += brut - t.frais;
    parCle.set(cle, c);
  }
  return [...parCle.values()].sort((a, b) => b.annee.localeCompare(a.annee) || a.compteId.localeCompare(b.compteId));
}

/** Dividendes reçus, par année et par compte : brut, impôts prélevés, net. */
export interface DividendesAnnee {
  annee: string;
  compteId: string;
  brut: number;
  retenues: number;
  net: number;
  /** Répartition du brut selon l'imposition (utile pour un compte-titres). */
  brutAbattement: number;
  brutSansAbattement: number;
  brutNonImpose: number;
  retenueEtrangere: number;
}

export function calculerDividendes(transactions: Transaction[]): DividendesAnnee[] {
  const parCle = new Map<string, DividendesAnnee>();
  for (const t of transactions) {
    if (t.type !== 'dividende') continue;
    const annee = t.date.slice(0, 4);
    const cle = `${annee}|${t.compteId}`;
    const d = parCle.get(cle) ?? {
      annee,
      compteId: t.compteId,
      brut: 0,
      retenues: 0,
      net: 0,
      brutAbattement: 0,
      brutSansAbattement: 0,
      brutNonImpose: 0,
      retenueEtrangere: 0,
    };
    d.brut += t.prix;
    if (t.fiscalite === 'non_impose') d.brutNonImpose += t.prix;
    else if (t.fiscalite === 'sans_abattement') d.brutSansAbattement += t.prix;
    else d.brutAbattement += t.prix;
    d.retenueEtrangere += t.retenueEtrangere ?? 0;
    d.retenues += t.frais;
    d.net += t.prix - t.frais;
    parCle.set(cle, d);
  }
  return [...parCle.values()].sort((a, b) => b.annee.localeCompare(a.annee) || a.compteId.localeCompare(b.compteId));
}

/** Taux d'abattement pour durée de détention (actions achetées avant 2018, imposition au barème). */
export function tauxAbattement(dateAchat: string, dateVente: string): number {
  if (dateAchat >= '2018-01-01') return 0;
  const ans = (d: string) => Number(d.slice(0, 4));
  // Années pleines entre l'achat et la vente.
  let duree = ans(dateVente) - ans(dateAchat);
  if (dateVente.slice(5) < dateAchat.slice(5)) duree--;
  return duree >= 8 ? 0.65 : duree >= 2 ? 0.5 : 0;
}

/** +/- value d'une année sur les comptes-titres, flat tax et barème, avec report des pertes. */
export interface PlusValuesAnnee {
  annee: string;
  /** Somme des +/- values au PRU des ventes de l'année. */
  plusValue: number;
  /** Ventes gagnantes (somme des plus-values) et ventes perdantes (somme des moins-values, négative). */
  gains: number;
  pertes: number;
  /** Même chose, après abattements (barème). */
  plusValueAbattue: number;
  /** Flat tax : pertes des années passées déduites cette année, montant imposable, pertes restant à reporter. */
  pfu: { reportUtilise: number; imposable: number; reportRestant: number };
  bareme: { reportUtilise: number; imposable: number; reportRestant: number };
  /** Des dates d'achat approximatives empêchent de connaître l'abattement exact. */
  incertain: boolean;
}

const arrondiCts = (x: number) => Math.round(x * 100) / 100;

/**
 * +/- values imposables des comptes-titres, par année (estimation).
 * - +/- value de chaque vente au PRU (frais compris) ;
 * - barème : abattement de 50 % (2 à 8 ans) ou 65 % (8 ans et plus) pour les actions achetées avant 2018,
 *   durée comptée en « premier acheté, premier vendu » ; il s'applique aussi aux pertes ;
 * - pertes d'une année déduites des gains des 10 années suivantes, les plus anciennes d'abord.
 */
export function calculerPlusValuesFiscales(transactions: Transaction[], comptesCto: string[]): PlusValuesAnnee[] {
  const parAnnee = new Map<
    string,
    { pv: number; gains: number; pertes: number; abattue: number; incertain: boolean }
  >();
  const titres = new Set(
    transactions
      .filter((t) => comptesCto.includes(t.compteId) && estOperationTitre(t))
      .map((t) => `${t.compteId}|${t.ticker}`),
  );
  for (const cle of titres) {
    const [compteId, ticker] = cle.split('|');
    const d = detailPosition(transactions, compteId, ticker);
    // Lots d'achat dans l'ordre, pour la durée de détention.
    const lots = d.achats.map((a) => ({ t: a.t, reste: a.t.quantite }));
    for (const v of d.ventes) {
      const annee = v.t.date.slice(0, 4);
      const e = parAnnee.get(annee) ?? { pv: 0, gains: 0, pertes: 0, abattue: 0, incertain: false };
      let aVendre = v.t.quantite;
      let abattue = 0;
      for (const lot of lots) {
        if (aVendre <= EPS) break;
        if (lot.reste <= EPS || lot.t.date > v.t.date) continue;
        const q = Math.min(lot.reste, aVendre);
        lot.reste -= q;
        aVendre -= q;
        const approx = lot.t.dateApprox;
        // « avant 2026 » : impossible de savoir si l'achat date d'avant 2018.
        const inconnue = !!approx && !/^\d{4}$/.test(approx.trim());
        if (approx) e.incertain = true;
        const taux = inconnue ? 0 : tauxAbattement(lot.t.date, v.t.date);
        abattue += ((v.plusValuePru * q) / v.t.quantite) * (1 - taux);
      }
      // Actions vendues sans achat connu : pas d'abattement.
      if (aVendre > EPS) abattue += (v.plusValuePru * aVendre) / v.t.quantite;
      e.pv += v.plusValuePru;
      if (v.plusValuePru >= 0) e.gains += v.plusValuePru;
      else e.pertes += v.plusValuePru;
      e.abattue += abattue;
      parAnnee.set(annee, e);
    }
  }

  const annees = [...parAnnee.keys()].sort();
  const reports = {
    pfu: [] as { annee: number; montant: number }[],
    bareme: [] as { annee: number; montant: number }[],
  };
  const imputer = (liste: { annee: number; montant: number }[], annee: number, resultat: number) => {
    // Les pertes de plus de 10 ans sont perdues.
    const valides = liste.filter((r) => annee - r.annee <= 10 && r.montant > EPS);
    let reportUtilise = 0;
    let imposable = resultat;
    if (resultat > 0) {
      for (const r of valides) {
        const u = Math.min(r.montant, imposable);
        r.montant -= u;
        imposable -= u;
        reportUtilise += u;
        if (imposable <= EPS) break;
      }
    } else {
      if (resultat < 0) valides.push({ annee, montant: -resultat });
      imposable = 0;
    }
    liste.splice(0, liste.length, ...valides.filter((r) => r.montant > EPS));
    const reportRestant = liste.reduce((s, r) => s + r.montant, 0);
    return {
      reportUtilise: arrondiCts(reportUtilise),
      imposable: arrondiCts(imposable),
      reportRestant: arrondiCts(reportRestant),
    };
  };
  return annees
    .map((annee) => {
      const e = parAnnee.get(annee)!;
      return {
        annee,
        plusValue: arrondiCts(e.pv),
        gains: arrondiCts(e.gains),
        pertes: arrondiCts(e.pertes),
        plusValueAbattue: arrondiCts(e.abattue),
        pfu: imputer(reports.pfu, Number(annee), e.pv),
        bareme: imputer(reports.bareme, Number(annee), e.abattue),
        incertain: e.incertain,
      };
    })
    .reverse();
}

/**
 * Prix d'une ligne d'achat pour que le PRU de l'action soit celui affiché par le courtier.
 * Le PRU dépend de ce prix de façon linéaire : on le calcule pour deux prix et on en déduit le bon.
 * null si impossible (plus d'actions détenues, ou ligne sans effet sur le PRU).
 */
export function prixPourPru(
  transactions: Transaction[],
  compteId: string,
  ticker: string,
  achatId: string,
  pruCible: number,
): number | null {
  const lignes = transactions.filter((t) => t.compteId === compteId && t.ticker === ticker);
  const pruAvec = (prix: number) => {
    const p = calculerPositions(
      lignes.map((t) => (t.id === achatId ? { ...t, prix } : t)),
      {},
    ).find((x) => x.compteId === compteId && x.ticker === ticker);
    return p && p.quantite > EPS ? p.pru : null;
  };
  const a = pruAvec(0);
  const b = pruAvec(100);
  if (a == null || b == null || Math.abs(b - a) < 1e-9) return null;
  const prix = ((pruCible - a) * 100) / (b - a);
  return prix >= 0 ? Math.round(prix * 10000) / 10000 : null;
}

/** Taux en % : impôt de la flat tax et prélèvements sociaux (sur les plus-values, 2026). */
export const TAUX_IR_FORFAITAIRE = 12.8;
export const TAUX_PRELEVEMENTS_SOCIAUX = 18.6;

/** Impôt estimé d'une année : flat tax, ou barème (impôt sur la plus-value après abattement + prélèvements sociaux sans abattement). */
export function impotPlusValues(pv: PlusValuesAnnee, tmi: number) {
  const ps = (pv.pfu.imposable * TAUX_PRELEVEMENTS_SOCIAUX) / 100;
  const flatTax = arrondiCts((pv.pfu.imposable * TAUX_IR_FORFAITAIRE) / 100 + ps);
  const bareme = arrondiCts((pv.bareme.imposable * tmi) / 100 + ps);
  return { flatTax, bareme, abattement: arrondiCts(pv.plusValue - pv.plusValueAbattue) };
}

/**
 * Dividende : à partir du brut, du net, ou des deux, renvoie le brut et les prélèvements.
 * Sur un compte-titres, les dividendes français sont prélevés à la source de 31,4 %
 * (12,8 % d'acompte d'impôt + 18,6 % de prélèvements sociaux) ; rien sur un PEA.
 */
export function brutEtRetenues(
  brut: number | null,
  net: number | null,
  typeCompte: 'PEA' | 'CTO',
  fiscalite: FiscaliteDividende = 'abattement',
  retenueEtrangere = 0,
): { brut: number; retenues: number } | null {
  const taux =
    typeCompte === 'CTO' && fiscalite !== 'non_impose' ? (TAUX_IR_FORFAITAIRE + TAUX_PRELEVEMENTS_SOCIAUX) / 100 : 0;
  const ok = (x: number | null): x is number => x != null && Number.isFinite(x) && x >= 0;
  const etr = ok(retenueEtrangere) ? retenueEtrangere : 0;
  if (ok(brut) && ok(net)) return net > brut ? null : { brut, retenues: arrondiCts(brut - net) };
  if (ok(brut)) return { brut, retenues: arrondiCts(brut * taux + etr) };
  if (ok(net)) {
    const b = arrondiCts((net + etr) / (1 - taux));
    return { brut: b, retenues: arrondiCts(b - net) };
  }
  return null;
}

/** Impôt sur les dividendes d'une année (compte-titres) : ce qui a été prélevé, puis flat tax ou barème. */
export function impotDividendes(
  d: { brutAbattement: number; brutSansAbattement: number; retenueEtrangere: number },
  tmi: number,
) {
  const imposable = d.brutAbattement + d.brutSansAbattement;
  // Prélevé à la source par le courtier : acompte d'impôt et prélèvements sociaux.
  const acompte = arrondiCts((imposable * TAUX_IR_FORFAITAIRE) / 100);
  const prelevementsSociaux = arrondiCts((imposable * TAUX_PRELEVEMENTS_SOCIAUX) / 100);
  // L'acompte et l'impôt retenu à l'étranger sont déduits de l'impôt de l'année suivante (crédit d'impôt).
  const credit = arrondiCts(acompte + d.retenueEtrangere);
  const abattement = arrondiCts(d.brutAbattement * 0.4);
  const irFlat = acompte;
  const irBareme = arrondiCts(((imposable - abattement) * tmi) / 100);
  return {
    imposable,
    acompte,
    prelevementsSociaux,
    credit,
    abattement,
    flatTax: { impot: irFlat, solde: arrondiCts(irFlat - credit) },
    bareme: { impot: irBareme, solde: arrondiCts(irBareme - credit) },
  };
}

/**
 * Ce que le compte-titres a rapporté dans l'année : plus-values réalisées (au PRU, frais déduits)
 * et dividendes, avant impôts (brut) et après impôts (flat tax ou barème), en € et en %
 * du montant investi (prix de revient des actions encore détenues sur le compte-titres).
 */
export function gainAnnuelCto(transactions: Transaction[], comptesCto: string[], annee: string, tmi: number) {
  const tx = transactions.filter((t) => comptesCto.includes(t.compteId));
  const pv = calculerPlusValuesFiscales(tx, comptesCto).find((x) => x.annee === annee);
  const plusValue = pv?.plusValue ?? 0;
  const impotPv = pv ? impotPlusValues(pv, tmi) : { flatTax: 0, bareme: 0 };
  const div = calculerDividendes(tx).filter((d) => d.annee === annee);
  const somme = (k: 'brut' | 'net' | 'brutAbattement' | 'brutSansAbattement' | 'retenueEtrangere') =>
    div.reduce((s, d) => s + d[k], 0);
  const dividendesBrut = somme('brut');
  const dividendesNet = somme('net');
  const impDiv = impotDividendes(
    {
      brutAbattement: somme('brutAbattement'),
      brutSansAbattement: somme('brutSansAbattement'),
      retenueEtrangere: somme('retenueEtrangere'),
    },
    tmi,
  );
  // Montant investi à la fin de l'année (prix de revient des actions alors détenues).
  const investi = calculerPositions(
    tx.filter((t) => t.date <= `${annee}-12-31`),
    {},
  )
    .filter((p) => p.quantite > 0)
    .reduce((s, p) => s + p.investi, 0);
  const brut = arrondiCts(plusValue + dividendesBrut);
  // Net : plus-value moins son impôt, dividendes nets reçus, plus ou moins la régularisation de l'an prochain.
  const netFlat = arrondiCts(plusValue - impotPv.flatTax + dividendesNet - impDiv.flatTax.solde);
  const netBareme = arrondiCts(plusValue - impotPv.bareme + dividendesNet - impDiv.bareme.solde);
  const pct = (x: number) => (investi > 0 ? x / investi : null);
  return {
    plusValue,
    dividendesBrut,
    dividendesNet,
    impotPvFlat: impotPv.flatTax,
    impotPvBareme: impotPv.bareme,
    // Impôt complet sur les dividendes (impôt + prélèvements sociaux), et ce qui a déjà été prélevé à la source.
    impotDivFlat: arrondiCts(impDiv.flatTax.impot + impDiv.prelevementsSociaux),
    impotDivBareme: arrondiCts(impDiv.bareme.impot + impDiv.prelevementsSociaux),
    // Ce que le courtier a réellement retenu (brut − net saisis).
    divDejaPreleve: arrondiCts(dividendesBrut - dividendesNet),
    investi,
    brut,
    netFlat,
    netBareme,
    pctBrut: pct(brut),
    pctFlat: pct(netFlat),
    pctBareme: pct(netBareme),
    vide: !pv && div.length === 0,
  };
}
