import type { Compte } from './types';

/** Places de cotation, pour proposer des frais par défaut différents. */
export type Place = 'paris' | 'allemagne' | 'usa' | 'europe';

export const PLACES: { id: Place; libelle: string }[] = [
  { id: 'paris', libelle: 'Paris (Euronext)' },
  { id: 'allemagne', libelle: 'Allemagne' },
  { id: 'usa', libelle: 'États-Unis' },
  { id: 'europe', libelle: 'Autres places européennes' },
];

/** Tarif d'un ordre : max(minimum, fixe + pourcentage du montant), plus les frais de change. */
export interface Tarif {
  /** Part fixe par ordre, en euros. */
  fixe: number;
  /** Pourcentage du montant (0,25 pour 0,25 %). */
  pourcent: number;
  /** Minimum par ordre, en euros. */
  minimum: number;
  /** Frais de change, en % du montant (actions dans une autre devise que l'euro). */
  change: number;
  /** Ordres sous ce montant (€) : autre pourcentage (0 ou absent = pas de palier). */
  seuil?: number;
  /** Pourcentage pour les ordres sous le seuil. */
  pourcentSousSeuil?: number;
}

export interface Parametres {
  /** Tarifs par compte, puis par place. */
  tarifs: Record<string, Partial<Record<Place, Tarif>>>;
  /** Taxe sur les transactions financières, en % du montant acheté. */
  tauxTTF: number;
  /** Adresse du relais des cours automatiques (ex. https://ma-bourse.vercel.app). */
  relais?: string;
  /** Lien de la feuille Google Sheets qui donne les cours (fonction GOOGLEFINANCE). */
  feuilleGoogle?: string;
  /** Adresse du « programme Google » (Apps Script) qui donne les cours sans rien coller. */
  programmeGoogle?: string;
  /** Tranche d'imposition (taux marginal, en %) pour l'estimation au barème. 30 par défaut. */
  tmi?: number;
}

export const TAUX_TTF_DEFAUT = 0.4;
export const parametresVides = (): Parametres => ({ tarifs: {}, tauxTTF: TAUX_TTF_DEFAUT });

const tarifNul: Tarif = { fixe: 0, pourcent: 0, minimum: 0, change: 0 };

/** Tarif retenu : celui saisi, sinon 0,25 % sur un compte-titres (tarif indiqué par l'utilisatrice), sinon rien. */
export function tarifPour(parametres: Parametres | undefined, compte: Compte | undefined, place: Place): Tarif {
  const saisi = compte ? parametres?.tarifs[compte.id]?.[place] : undefined;
  if (saisi) return saisi;
  return compte?.type === 'CTO' ? { ...tarifNul, pourcent: 0.25 } : tarifNul;
}

/** Devine la place d'après le code de l'action (AI.PA → Paris, CON.DE → Allemagne, AAPL → États-Unis). */
export function placeDuCode(ticker: string, isin?: string): Place {
  const t = ticker.trim().toUpperCase();
  const suffixe = t.includes('.') ? t.slice(t.lastIndexOf('.') + 1) : '';
  if (suffixe === 'PA') return 'paris';
  if (['DE', 'F', 'BE', 'DU', 'HM', 'MU', 'SG', 'XETRA'].includes(suffixe)) return 'allemagne';
  if (suffixe) return 'europe';
  if (isin && !isin.toUpperCase().startsWith('US')) return isin.toUpperCase().startsWith('FR') ? 'paris' : 'europe';
  return 'usa';
}

export interface DetailFrais {
  courtage: number;
  change: number;
  ttf: number;
  total: number;
}

const arrondi = (x: number) => Math.round(x * 100) / 100;

/** Frais d'un ordre de « montant » euros. La taxe (TTF) ne s'applique qu'aux achats. */
export function calculerFrais(
  montant: number,
  tarif: Tarif,
  options: { achat: boolean; ttf: boolean; tauxTTF: number },
): DetailFrais {
  if (!(montant > 0)) return { courtage: 0, change: 0, ttf: 0, total: 0 };
  const pourcent = tarif.seuil && montant < tarif.seuil ? (tarif.pourcentSousSeuil ?? tarif.pourcent) : tarif.pourcent;
  const courtage = arrondi(Math.max(tarif.minimum, tarif.fixe + (montant * pourcent) / 100));
  const change = arrondi((montant * tarif.change) / 100);
  const ttf = options.achat && options.ttf ? arrondi((montant * options.tauxTTF) / 100) : 0;
  return { courtage, change, ttf, total: arrondi(courtage + change + ttf) };
}
