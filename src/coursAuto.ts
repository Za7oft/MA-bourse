/**
 * Cours automatiques : l'application demande les cours à son relais (installé chez Vercel),
 * qui va les chercher sur Yahoo Finance. Seuls les codes des actions sont envoyés.
 */

export interface CoursRecu {
  prix: number;
  devise: string;
  heure: number | null;
  place: string;
  nom: string;
}

export interface ResultatRecherche {
  code: string;
  nom: string;
  place: string;
  type: string;
}

/** Nettoie l'adresse tapée : « ma-bourse.vercel.app/ » → « https://ma-bourse.vercel.app ». */
export function normaliserRelais(adresse: string): string {
  let a = adresse.trim().replace(/\/+$/, '');
  if (!a) return '';
  if (!/^https?:\/\//i.test(a)) a = `https://${a}`;
  return a.replace(/\/api$/, '');
}

async function lire<T>(url: string): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url);
  } catch {
    throw new Error('Relais injoignable : vérifiez son adresse et votre connexion.');
  }
  if (r.status === 404) throw new Error('Relais introuvable à cette adresse.');
  if (!r.ok) throw new Error(`Le relais a répondu ${r.status}.`);
  return (await r.json()) as T;
}

export async function recupererCours(relais: string, codes: string[]): Promise<{ cours: Record<string, CoursRecu>; erreurs: Record<string, string> }> {
  return lire(`${relais}/api/cours?codes=${encodeURIComponent(codes.join(','))}`);
}

export async function chercherActions(relais: string, texte: string): Promise<ResultatRecherche[]> {
  return (await lire<{ resultats: ResultatRecherche[] }>(`${relais}/api/recherche?q=${encodeURIComponent(texte)}`)).resultats;
}

/** Message compréhensible pour une erreur renvoyée par le relais pour une action. */
export function expliquerErreur(e: string): string {
  if (e === 'introuvable') return 'code inconnu de Yahoo Finance';
  if (e.includes('429')) return 'Yahoo limite les demandes, réessayez plus tard';
  return e;
}

/** Heure d'un cours, à la française : « 17:35 » aujourd'hui, sinon « 19/12 17:35 ». */
export function heureCours(ms: number, maintenant = new Date()): string {
  const d = new Date(ms);
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === maintenant.toDateString()
    ? heure
    : `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${heure}`;
}
