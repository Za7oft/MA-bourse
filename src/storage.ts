import { useEffect, useState } from 'react';
import type { Cours, Transaction } from './types';

export interface Donnees {
  version: 1;
  transactions: Transaction[];
  cours: Cours;
}

const CLE = 'ma-bourse:v1';

export function chargerDonnees(): Donnees {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) return valider(JSON.parse(brut));
  } catch {
    /* données illisibles : on repart à vide */
  }
  return { version: 1, transactions: [], cours: {} };
}

export function useDonnees() {
  const [donnees, setDonnees] = useState<Donnees>(chargerDonnees);
  useEffect(() => {
    localStorage.setItem(CLE, JSON.stringify(donnees));
  }, [donnees]);
  return [donnees, setDonnees] as const;
}

export function valider(x: unknown): Donnees {
  const d = x as Partial<Donnees>;
  if (!d || !Array.isArray(d.transactions) || typeof d.cours !== 'object' || d.cours === null) {
    throw new Error('Fichier invalide : il doit contenir « transactions » et « cours ».');
  }
  return { version: 1, transactions: d.transactions, cours: d.cours };
}

export function telecharger(nom: string, contenu: string, type: string) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.click();
  URL.revokeObjectURL(url);
}

export function transactionsEnCsv(txs: Transaction[]): string {
  const entete = 'date;type;ticker;nom;quantite;prix;frais';
  const lignes = txs.map((t) =>
    [t.date, t.type, t.ticker, `"${t.nom.replace(/"/g, '""')}"`, t.quantite, t.prix, t.frais]
      .map(String)
      .join(';'),
  );
  return [entete, ...lignes].join('\n');
}
