import { estOperationTitre, type Cours, type Position, type Resume, type Transaction } from './types';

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
export function calculerPositions(transactions: Transaction[], cours: Cours): Position[] {
  const tri = transactions
    .filter(estOperationTitre)
    .sort((a, b) => a.date.localeCompare(b.date) || ordre(a) - ordre(b));
  const parCle = new Map<string, Position>();

  for (const t of tri) {
    const cle = `${t.compteId}|${t.ticker}`;
    const p = parCle.get(cle) ?? nouvellePosition(t);
    if (t.nom) p.nom = t.nom;
    if (t.isin) p.isin = t.isin;

    if (t.type === 'achat') {
      p.investi += t.quantite * t.prix + t.frais;
      p.quantite += t.quantite;
    } else if (t.type === 'vente') {
      if (t.quantite > p.quantite + EPS) {
        throw new Error(
          `Vente de ${t.quantite} ${t.ticker} le ${dateFr(t.date)} : seulement ${p.quantite} sur ce compte à cette date.`,
        );
      }
      const pru = p.quantite > 0 ? p.investi / p.quantite : 0;
      const coutSorti = pru * t.quantite;
      p.plusValueRealisee += t.quantite * t.prix - t.frais - coutSorti;
      p.investi -= coutSorti;
      p.quantite -= t.quantite;
      if (p.quantite < EPS) {
        p.quantite = 0;
        p.investi = 0;
      }
    } else {
      p.dividendes += t.prix - t.frais;
    }
    parCle.set(cle, p);
  }

  return [...parCle.values()].map((p) => {
    const pru = p.quantite > 0 ? p.investi / p.quantite : 0;
    const c = cours[p.ticker];
    const coursActuel = c != null && Number.isFinite(c) ? c : null;
    const valeur = coursActuel != null ? coursActuel * p.quantite : null;
    const plusValueLatente = valeur != null ? valeur - p.investi : null;
    return {
      ...p,
      pru,
      coursActuel,
      valeur,
      plusValueLatente,
      plusValueLatentePct:
        plusValueLatente != null && p.investi > 0 ? plusValueLatente / p.investi : null,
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
  };
}

/** Le même jour, on traite les achats avant les ventes. */
function ordre(t: Transaction): number {
  return t.type === 'achat' ? 0 : t.type === 'dividende' ? 1 : 2;
}

function somme(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}
