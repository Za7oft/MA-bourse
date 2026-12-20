import { useEffect, useRef, useState } from 'react';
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
  const initiales = useRef(donnees);
  useEffect(() => {
    if (donnees === initiales.current) return; // simple ouverture : rien n'a changé
    localStorage.setItem(CLE, JSON.stringify(donnees));
    noterModification();
  }, [donnees]);
  return [donnees, setDonnees] as const;
}

/* ---------- Suivi des sauvegardes (pour le rappel) ---------- */

const CLE_SAUVEGARDE = 'ma-bourse:sauvegarde';
export const JOURS_AVANT_RAPPEL = 7;

export interface EtatSauvegarde {
  /** Date de la dernière sauvegarde réussie. */
  derniere: string | null;
  /** Date du premier changement fait depuis cette sauvegarde (null : tout est sauvegardé). */
  modifieDepuis: string | null;
}

export function lireEtatSauvegarde(): EtatSauvegarde {
  try {
    const e = JSON.parse(localStorage.getItem(CLE_SAUVEGARDE) ?? 'null');
    if (e && typeof e === 'object') return { derniere: e.derniere ?? null, modifieDepuis: e.modifieDepuis ?? null };
  } catch {
    /* ignoré */
  }
  return { derniere: null, modifieDepuis: null };
}

function ecrireEtatSauvegarde(e: EtatSauvegarde) {
  localStorage.setItem(CLE_SAUVEGARDE, JSON.stringify(e));
  window.dispatchEvent(new Event('ma-bourse:sauvegarde'));
}

function noterModification() {
  const e = lireEtatSauvegarde();
  if (!e.modifieDepuis) ecrireEtatSauvegarde({ ...e, modifieDepuis: new Date().toISOString() });
}

export function noterSauvegarde() {
  ecrireEtatSauvegarde({ derniere: new Date().toISOString(), modifieDepuis: null });
}

/** Le rappel s'affiche quand des changements attendent d'être sauvegardés depuis 7 jours ou plus. */
export function rappelNecessaire(e: EtatSauvegarde, maintenant = new Date()): boolean {
  if (!e.modifieDepuis) return false;
  const jours = (maintenant.getTime() - new Date(e.modifieDepuis).getTime()) / 86_400_000;
  return jours >= JOURS_AVANT_RAPPEL;
}

export function useEtatSauvegarde(): EtatSauvegarde {
  const [etat, setEtat] = useState(lireEtatSauvegarde);
  useEffect(() => {
    const maj = () => setEtat(lireEtatSauvegarde());
    window.addEventListener('ma-bourse:sauvegarde', maj);
    return () => window.removeEventListener('ma-bourse:sauvegarde', maj);
  }, []);
  return etat;
}

/** Demande au navigateur de ne jamais effacer ces données de lui-même pour faire de la place. */
export function demanderStockagePersistant() {
  navigator.storage?.persist?.().catch(() => {});
}

export function valider(x: unknown): Donnees {
  const d = x as Partial<Donnees>;
  if (!d || !Array.isArray(d.transactions) || typeof d.cours !== 'object' || d.cours === null) {
    throw new Error('Fichier invalide : il doit contenir « transactions » et « cours ».');
  }
  return { version: 1, transactions: d.transactions, cours: d.cours };
}

/**
 * Ouvre le menu de partage du téléphone (Google Drive, e-mail…) avec le fichier.
 * Sans menu de partage (ordinateur), le fichier est téléchargé.
 * Renvoie false si la personne a fermé le menu sans rien choisir.
 */
export async function partagerOuTelecharger(nom: string, contenu: string, type: string): Promise<boolean> {
  const fichier = new File([contenu], nom, { type });
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: nom });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
      // Partage impossible : on retombe sur le téléchargement.
    }
  }
  telecharger(nom, contenu, type);
  return true;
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
