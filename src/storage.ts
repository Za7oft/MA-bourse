import { useEffect, useRef, useState } from 'react';
import type { Compte, Cours, Devise, Transaction } from './types';
import type { Parametres } from './frais';

export interface Donnees {
  version: 2;
  comptes: Compte[];
  transactions: Transaction[];
  cours: Cours;
  /** Réglages : frais par défaut, taux de taxe… (absents des anciennes sauvegardes). */
  parametres?: Parametres;
  /** Monnaie de cotation choisie pour certaines actions (sinon devinée d'après le code). */
  devises?: Record<string, Devise>;
  /** D'où vient chaque cours : heure du cours et place, s'il a été récupéré automatiquement. */
  infosCours?: Record<string, InfoCours>;
  /** Nom de chaque valeur, donné par Google (code → nom). */
  noms?: Record<string, string>;
  /** Plans de ventes du simulateur, par « compte|code ». */
  plans?: Record<string, { quantite: string; prix: string }[]>;
  /** Ordres passés chez le courtier, pas encore exécutés (même forme qu'une opération ; prix = limite). */
  ordres?: Transaction[];
  /** Plus-value latente figée en fin d'année : année → compte → montants (pris avec les derniers cours de l'année). */
  latentesFinAnnee?: Record<string, Record<string, LatenteFinAnnee>>;
}

export interface LatenteFinAnnee {
  /** Plus-value latente des actions détenues. */
  pv: number;
  /** Prix de revient de ces actions. */
  investi: number;
  /** Date des cours utilisés (AAAA-MM-JJ). */
  date: string;
}

export interface InfoCours {
  /** Heure du cours (millisecondes depuis 1970), selon Yahoo Finance. */
  heure: number | null;
  /** Place de cotation indiquée par Yahoo (Paris, XETRA, NasdaqGS…). */
  place: string;
}

/** Les données restent sous cette clé quelle que soit leur version (la conversion se fait à la lecture). */
const CLE = 'ma-bourse:v1';

export const donneesVides = (): Donnees => ({ version: 2, comptes: [], transactions: [], cours: {} });

export function chargerDonnees(): Donnees {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) return valider(JSON.parse(brut));
  } catch {
    /* données illisibles : on repart à vide */
  }
  return donneesVides();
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

/**
 * Vérifie un contenu (données enregistrées ou fichier de sauvegarde) et le met au format actuel.
 * Les sauvegardes d'avant les comptes (version 1) sont rattachées à un compte « Compte principal ».
 */
export function valider(x: unknown): Donnees {
  const d = x as {
    transactions?: unknown;
    cours?: unknown;
    comptes?: unknown;
    parametres?: unknown;
    devises?: unknown;
    infosCours?: unknown;
    noms?: unknown;
    plans?: unknown;
    ordres?: unknown;
    latentesFinAnnee?: unknown;
  };
  if (!d || !Array.isArray(d.transactions) || typeof d.cours !== 'object' || d.cours === null) {
    throw new Error('Ce fichier n’est pas une sauvegarde de Ma Bourse.');
  }
  const transactions = d.transactions as Transaction[];
  let comptes = Array.isArray(d.comptes) ? (d.comptes as Compte[]) : [];
  if (comptes.length === 0 && transactions.length > 0) {
    comptes = [{ id: 'compte-principal', nom: 'Compte principal', type: 'CTO' }];
  }
  const parDefaut = comptes[0]?.id ?? '';
  return {
    version: 2,
    comptes,
    transactions: transactions.map((t) => ({ ...t, compteId: t.compteId || parDefaut })),
    cours: d.cours as Cours,
    ...(d.parametres && typeof d.parametres === 'object' ? { parametres: d.parametres as Parametres } : {}),
    ...(d.devises && typeof d.devises === 'object' ? { devises: d.devises as Record<string, Devise> } : {}),
    ...(d.infosCours && typeof d.infosCours === 'object'
      ? { infosCours: d.infosCours as Record<string, InfoCours> }
      : {}),
    ...(d.noms && typeof d.noms === 'object' ? { noms: d.noms as Record<string, string> } : {}),
    ...(d.plans && typeof d.plans === 'object' ? { plans: d.plans as Donnees['plans'] } : {}),
    ...(Array.isArray(d.ordres) ? { ordres: d.ordres as Transaction[] } : {}),
    ...(d.latentesFinAnnee && typeof d.latentesFinAnnee === 'object'
      ? { latentesFinAnnee: d.latentesFinAnnee as Donnees['latentesFinAnnee'] }
      : {}),
  };
}

/** Efface toutes les données de l'appareil (portefeuille et suivi des sauvegardes). */
export function effacerTout() {
  localStorage.removeItem(CLE);
  localStorage.removeItem(CLE_SAUVEGARDE);
}

/**
 * Ouvre le menu de partage du téléphone (Google Drive, e-mail…) avec le fichier.
 * Sans menu de partage (ordinateur), le fichier est téléchargé.
 * Renvoie false si la personne a fermé le menu sans rien choisir.
 */
export async function partagerOuTelecharger(nom: string, contenu: string, type: string): Promise<boolean> {
  const fichier = new File([contenu], nom, { type });
  // Sur un ordinateur (souris), on télécharge directement le fichier : le menu de partage de Windows
  // ne permet pas de le ranger dans un dossier (Dropbox, Documents…).
  const telephone = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  if (telephone && navigator.canShare?.({ files: [fichier] })) {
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

export function transactionsEnCsv(txs: Transaction[], comptes: Compte[]): string {
  const nomCompte = (id: string) => comptes.find((c) => c.id === id)?.nom ?? '';
  const texte = (v: string) => `"${v.replace(/"/g, '""')}"`;
  // Nombres à la française (virgule) pour que le tableur les reconnaisse.
  const nombre = (n: number) => String(n).replace('.', ',');
  const entete = 'date;compte;type;code;isin;nom;quantite;prix_ou_montant;frais';
  const lignes = [...txs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) =>
      [
        t.date,
        texte(nomCompte(t.compteId)),
        t.type,
        t.ticker,
        t.isin ?? '',
        texte(t.nom),
        nombre(t.quantite),
        nombre(t.prix),
        nombre(t.frais),
      ].join(';'),
    );
  return [entete, ...lignes].join('\n');
}

/**
 * Restauration « sans perdre son travail » : recopie dans le fichier restauré les quantités, frais, dates
 * et lignes d'achat choisies pour les ventes
 * déjà saisis dans l'application, pour les opérations qui se correspondent
 * (même type de compte, même action, même sens et même prix, dans le même ordre).
 * La date n'est pas comparée : elle a pu être corrigée dans l'application.
 * Renvoie les nouvelles données et le nombre d'opérations reprises.
 */
export function reprendreQuantites(nouvelles: Donnees, anciennes: Donnees): { donnees: Donnees; reprises: number } {
  const typeCompte = (d: Donnees, id: string) => d.comptes.find((c) => c.id === id)?.type ?? id;
  const cle = (d: Donnees, t: Transaction) =>
    [typeCompte(d, t.compteId), t.ticker, t.type, Math.round(t.prix * 10000)].join('|');

  // Pour chaque clé, la liste des opérations déjà complétées, dans leur ordre.
  const disponibles = new Map<string, Transaction[]>();
  for (const t of anciennes.transactions) {
    if ((t.type !== 'achat' && t.type !== 'vente') || !(t.quantite > 0)) continue;
    const k = cle(anciennes, t);
    disponibles.set(k, [...(disponibles.get(k) ?? []), t]);
  }

  let reprises = 0;
  const nouvelId = new Map<string, string>();
  const reprisesDe = new Map<string, Transaction>();
  let transactions = nouvelles.transactions.map((t) => {
    if ((t.type !== 'achat' && t.type !== 'vente') || t.quantite > 0) return t;
    const ancienne = disponibles.get(cle(nouvelles, t))?.shift();
    if (!ancienne) return t;
    reprises++;
    nouvelId.set(ancienne.id, t.id);
    reprisesDe.set(t.id, ancienne);
    // La date aussi, si elle a été précisée dans l'application.
    return {
      ...t,
      quantite: ancienne.quantite,
      frais: ancienne.frais,
      date: ancienne.date,
      dateApprox: ancienne.dateApprox,
    };
  });
  // Lignes d'achat choisies pour les ventes : on suit les achats sous leur nouvel identifiant.
  transactions = transactions.map((t) => {
    const affectations = reprisesDe
      .get(t.id)
      ?.affectations?.filter((a) => nouvelId.has(a.achatId))
      .map((a) => ({ ...a, achatId: nouvelId.get(a.achatId)! }));
    return affectations?.length ? { ...t, affectations } : t;
  });
  return { donnees: { ...nouvelles, transactions }, reprises };
}
