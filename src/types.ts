export type TransactionType = 'achat' | 'vente' | 'dividende';

export interface Transaction {
  id: string;
  date: string; // AAAA-MM-JJ
  type: TransactionType;
  ticker: string; // ex. AI.PA, CW8.PA
  nom: string;
  /** Nombre de titres (0 pour un dividende saisi en montant global). */
  quantite: number;
  /** Prix unitaire pour achat/vente ; montant total brut pour un dividende. */
  prix: number;
  frais: number;
}

export interface Position {
  ticker: string;
  nom: string;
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
  fraisTotaux: number;
  /** Positions sans cours renseigné : valorisées à leur PRU. */
  coursManquants: string[];
}

export type Cours = Record<string, number>;
