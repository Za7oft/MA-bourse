export type TypeCompte = 'PEA' | 'CTO';

export interface Compte {
  id: string;
  nom: string;
  type: TypeCompte;
  /** Date d'ouverture (AAAA-MM-JJ) : sert au PEA (règle des 5 ans), simple information pour un CTO. */
  dateOuverture?: string;
}

/** Opérations sur une action. */
export type TypeOperationTitre = 'achat' | 'vente' | 'dividende';
/** Mouvements d'argent sur le compte lui-même. */
export type TypeOperationCompte = 'versement' | 'retrait' | 'frais_compte';
export type TransactionType = TypeOperationTitre | TypeOperationCompte;

export interface Transaction {
  id: string;
  compteId: string;
  date: string; // AAAA-MM-JJ
  type: TransactionType;
  /** Code de l'action (ex. AI.PA). Vide pour un versement, un retrait ou des frais de compte. */
  ticker: string;
  /** Nom de l'action, ou description pour une opération de compte. */
  nom: string;
  /** Code ISIN (facultatif), ex. FR0000120073. */
  isin?: string;
  /** Nombre de titres (0 pour un dividende ou une opération de compte). */
  quantite: number;
  /** Prix unitaire pour achat/vente ; montant pour un dividende ou une opération de compte. */
  prix: number;
  frais: number;
  /** Date mal connue : texte à afficher à la place (ex. « 2017 », « avant 2026 »). */
  dateApprox?: string;
  /** Frais par action, connus avant la quantité (import d'un tableau) : servent à proposer les frais. */
  fraisUnitaire?: number;
  /** Position de la ligne dans le tableau d'origine (import), pour l'afficher dans le même ordre. */
  ordre?: number;
  /** Place de cotation (sert à proposer les frais par défaut). */
  place?: import('./frais').Place;
  /** Achat soumis à la taxe sur les transactions financières (comprise dans les frais). */
  ttf?: boolean;
  /** Pour une vente : les lignes d'achat choisies, et combien d'actions de chacune sont vendues. */
  affectations?: Affectation[];
}

export interface Affectation {
  /** Identifiant de l'achat. */
  achatId: string;
  quantite: number;
}

export type Tri = 'tableau' | 'action' | 'date';

/** Trie des opérations : ordre du tableau d'origine, par action, ou par date (plus récentes d'abord si demandé). */
export function trierOperations(liste: Transaction[], tri: Tri, recentesDabord = false): Transaction[] {
  const parDate = (a: Transaction, b: Transaction) => (recentesDabord ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date));
  const copie = [...liste];
  if (tri === 'tableau') {
    // Les opérations ajoutées à la main (sans place dans le tableau) viennent après, par date.
    return copie.sort((a, b) => (a.ordre ?? Infinity) - (b.ordre ?? Infinity) || parDate(a, b));
  }
  if (tri === 'action') {
    return copie.sort((a, b) => (a.ticker || '~').localeCompare(b.ticker || '~') || a.date.localeCompare(b.date));
  }
  return copie.sort(parDate);
}

/** Achat ou vente dont la quantité reste à saisir. */
export const aCompleter = (t: Transaction) => (t.type === 'achat' || t.type === 'vente') && !(t.quantite > 0);

export const estOperationTitre = (t: { type: TransactionType }) =>
  t.type === 'achat' || t.type === 'vente' || t.type === 'dividende';

export interface Position {
  compteId: string;
  ticker: string;
  nom: string;
  isin?: string;
  quantite: number;
  /** Prix de revient unitaire, frais d'achat inclus. */
  pru: number;
  investi: number;
  coursActuel: number | null;
  valeur: number | null;
  plusValueLatente: number | null;
  plusValueLatentePct: number | null;
  plusValueRealisee: number;
  dividendes: number;
}

export interface Resume {
  investi: number;
  valeur: number;
  plusValueLatente: number;
  plusValueRealisee: number;
  dividendes: number;
  /** Frais d'ordre (achats et ventes). */
  fraisOperations: number;
  /** Frais prélevés sur le compte (droits de garde, tenue de compte…). */
  fraisCompte: number;
  versements: number;
  retraits: number;
  /** Positions sans cours renseigné : valorisées à leur PRU. */
  coursManquants: string[];
}

export type Cours = Record<string, number>;
