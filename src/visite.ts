import type { Position } from './types';

/** « Photo » des actions détenues à un moment donné : plus-value latente et cours (en euros), par « compte|code ». */
export interface Photo {
  /** Date et heure de la photo (ISO). */
  date: string;
  actions: Record<string, { pv: number; cours: number; nom?: string }>;
}

export const CLE_PHOTO = 'ma-bourse:derniere-visite';

export const cleAction = (p: { compteId: string; ticker: string }) => `${p.compteId}|${p.ticker}`;

/** Photo des actions détenues qui ont un cours. */
export function photographier(positions: Position[], maintenant = new Date()): Photo {
  const actions: Photo['actions'] = {};
  for (const p of positions) {
    if (p.quantite > 0 && p.plusValueLatente != null && p.coursActuel != null)
      actions[cleAction(p)] = { pv: p.plusValueLatente, cours: p.coursActuel, nom: p.nom || undefined };
  }
  return { date: maintenant.toISOString(), actions };
}

export interface Mouvement {
  cle: string;
  ticker: string;
  nom?: string;
  /** Variation de la plus-value latente depuis la photo, en euros. */
  ecart: number;
  /** Variation du cours, en % (null si l'action est nouvelle ou vendue). */
  coursPct: number | null;
  etat: 'gardee' | 'nouvelle' | 'vendue';
}

/**
 * Ce qui a bougé depuis la photo, pour les comptes affichés : écart total de plus-value latente
 * et actions classées de la plus grosse variation (hausse ou baisse) à la plus petite.
 */
export function depuisPhoto(
  photo: Photo,
  positions: Position[],
  comptes: string[],
): { total: number; mouvements: Mouvement[] } {
  const maintenant = photographier(positions, new Date(photo.date));
  const duCompte = (cle: string) => comptes.includes(cle.slice(0, cle.indexOf('|')));
  const cles = new Set([...Object.keys(photo.actions), ...Object.keys(maintenant.actions)].filter(duCompte));
  const mouvements: Mouvement[] = [...cles].map((cle) => {
    const avant = photo.actions[cle];
    const apres = maintenant.actions[cle];
    return {
      cle,
      ticker: cle.slice(cle.indexOf('|') + 1),
      nom: apres?.nom ?? avant?.nom,
      ecart: (apres?.pv ?? 0) - (avant?.pv ?? 0),
      coursPct: avant && apres && avant.cours > 0 ? apres.cours / avant.cours - 1 : null,
      etat: avant && apres ? 'gardee' : apres ? 'nouvelle' : 'vendue',
    };
  });
  mouvements.sort((a, b) => Math.abs(b.ecart) - Math.abs(a.ecart));
  return { total: mouvements.reduce((s, m) => s + m.ecart, 0), mouvements };
}

/** « lundi 18:40 », « hier 09:05 », « aujourd'hui 14:12 » ou « 12/11 18:40 ». */
export function texteVisite(iso: string, maintenant = new Date()): string {
  const d = new Date(iso);
  const heure = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const jour = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const jours = Math.round((jour(maintenant) - jour(d)) / 86400000);
  if (jours === 0) return `aujourd’hui ${heure}`;
  if (jours === 1) return `hier ${heure}`;
  if (jours < 7) return `${d.toLocaleDateString('fr-FR', { weekday: 'long' })} ${heure}`;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${heure}`;
}
