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
