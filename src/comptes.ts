import type { Compte, Transaction } from './types';

/** Plafond des versements sur un PEA classique. */
export const PLAFOND_PEA = 150_000;

/**
 * Pays dont les actions peuvent entrer dans un PEA : Union européenne,
 * plus Islande, Norvège et Liechtenstein (Espace économique européen).
 * Les deux premières lettres d'un code ISIN donnent ce pays.
 */
const PAYS_PEA = new Set([
  'AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE',
  'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK', 'IS', 'LI', 'NO',
]);

const NOMS_PAYS: Record<string, string> = {
  US: 'américaine', CH: 'suisse', GB: 'britannique', CA: 'canadienne', JP: 'japonaise',
  CN: 'chinoise', HK: 'de Hong Kong', AU: 'australienne', KY: 'des îles Caïmans',
  BM: 'des Bermudes', JE: 'de Jersey', TW: 'taïwanaise', KR: 'coréenne', IN: 'indienne',
};

export const normaliserIsin = (s: string) => s.replace(/\s+/g, '').toUpperCase();

/** Vérifie la forme d'un code ISIN et sa clé de contrôle (le dernier chiffre). */
export function isinValide(isin: string): boolean {
  if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)) return false;
  // Chaque lettre devient un nombre (A=10 … Z=35), puis on applique la formule de Luhn.
  const chiffres = [...isin].map((c) => (/\d/.test(c) ? c : String(c.charCodeAt(0) - 55))).join('');
  let total = 0;
  for (let i = 0; i < chiffres.length; i++) {
    let d = Number(chiffres[chiffres.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    total += d;
  }
  return total % 10 === 0;
}

export type AvisPea =
  | { niveau: 'ok' }
  | { niveau: 'info'; message: string }
  | { niveau: 'alerte'; message: string };

/** Indique si une action semble pouvoir entrer dans un PEA, d'après son code ISIN. */
export function avisEligibilitePea(isin: string | undefined): AvisPea {
  if (!isin) {
    return { niveau: 'info', message: 'Ajoutez le code ISIN pour vérifier que cette action est autorisée dans un PEA.' };
  }
  if (!isinValide(isin)) return { niveau: 'ok' }; // l'erreur de saisie est signalée à part
  const pays = isin.slice(0, 2);
  if (!PAYS_PEA.has(pays)) {
    const nom = NOMS_PAYS[pays];
    return {
      niveau: 'alerte',
      message: `Ce code ISIN (${pays}) désigne une valeur ${nom ?? 'hors d’Europe'} : elle n’est en principe pas autorisée dans un PEA.`,
    };
  }
  if (pays === 'IE' || pays === 'LU') {
    return {
      niveau: 'info',
      message: 'Les codes IE et LU désignent souvent des fonds (ETF) : vérifiez auprès de ZA qu’il est bien éligible au PEA.',
    };
  }
  return { niveau: 'ok' };
}

export interface EtatPea {
  /** Âge du plan en années (décimales), ou null sans date d'ouverture. */
  ans: number | null;
  /** Date à laquelle le plan atteint 5 ans. */
  dateCinqAns: string | null;
  cinqAnsAtteints: boolean;
  versementsNets: number;
  resteAVerser: number;
}

export function etatPea(compte: Compte, transactions: Transaction[], aujourdhui = new Date()): EtatPea {
  const ops = transactions.filter((t) => t.compteId === compte.id);
  const versements = ops.filter((t) => t.type === 'versement').reduce((s, t) => s + t.prix, 0);
  const retraits = ops.filter((t) => t.type === 'retrait').reduce((s, t) => s + t.prix, 0);
  // Le plafond porte sur les versements ; un retrait ne libère pas de place (règle simplifiée).
  const resteAVerser = Math.max(0, PLAFOND_PEA - versements);

  if (!compte.dateOuverture) {
    return { ans: null, dateCinqAns: null, cinqAnsAtteints: false, versementsNets: versements - retraits, resteAVerser };
  }
  const [a, m, j] = compte.dateOuverture.split('-').map(Number);
  const ouverture = new Date(a, m - 1, j);
  const cinq = new Date(a + 5, m - 1, j);
  const deux = (n: number) => String(n).padStart(2, '0');
  return {
    ans: (aujourdhui.getTime() - ouverture.getTime()) / (365.25 * 86_400_000),
    dateCinqAns: `${a + 5}-${deux(m)}-${deux(j)}`,
    cinqAnsAtteints: aujourdhui >= cinq,
    versementsNets: versements - retraits,
    resteAVerser,
  };
}
