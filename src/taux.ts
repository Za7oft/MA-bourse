import { useEffect, useState } from 'react';

/**
 * Taux de change officiels de la Banque centrale européenne (BCE) : combien de dollars pour 1 €.
 * Service gratuit, sans compte : seule la date demandée est envoyée.
 * La BCE publie un taux par jour ouvré, vers 16 h ; un week-end ou un jour férié, on prend le dernier publié avant.
 */
const URL_BCE = 'https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A';
const CLE_CACHE = 'ma-bourse:taux-bce';

export interface TauxDate {
  /** Date de publication (AAAA-MM-JJ). */
  date: string;
  taux: number;
}

/** Lit la réponse de la BCE (format CSV) : renvoie la dernière observation. */
export function lireCsvBce(csv: string): TauxDate | null {
  const lignes = csv.trim().split(/\r?\n/);
  if (lignes.length < 2) return null;
  const entete = lignes[0].split(',');
  const iDate = entete.indexOf('TIME_PERIOD');
  const iValeur = entete.indexOf('OBS_VALUE');
  if (iDate < 0 || iValeur < 0) return null;
  let dernier: TauxDate | null = null;
  for (const l of lignes.slice(1)) {
    const c = l.split(',');
    const taux = parseFloat(c[iValeur]);
    if (c[iDate] && Number.isFinite(taux) && (!dernier || c[iDate] > dernier.date)) dernier = { date: c[iDate], taux };
  }
  return dernier;
}

const moinsJours = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

function lireCache(): Record<string, TauxDate> {
  try {
    return JSON.parse(localStorage.getItem(CLE_CACHE) ?? '{}');
  } catch {
    return {};
  }
}

/** Taux du jour d'une opération (ou du dernier jour ouvré avant). Les réponses sont gardées sur l'appareil. */
export async function tauxDuJourDe(date: string): Promise<TauxDate> {
  const cache = lireCache();
  if (cache[date]) return cache[date];
  const r = await fetch(
    `${URL_BCE}?startPeriod=${moinsJours(date, 10)}&endPeriod=${date}&format=csvdata&detail=dataonly`,
  );
  if (!r.ok) throw new Error(`La Banque centrale européenne ne répond pas (${r.status}).`);
  const t = lireCsvBce(await r.text());
  if (!t) throw new Error(`Pas de taux publié autour du ${date}.`);
  localStorage.setItem(CLE_CACHE, JSON.stringify({ ...lireCache(), [date]: t }));
  return t;
}

const CLE_JOUR = 'ma-bourse:taux-jour';

/** Dernier taux publié, rafraîchi au plus toutes les 3 heures ; gardé pour fonctionner hors connexion. */
export function useTauxActuel(): { taux: TauxDate | null; erreur: string | null } {
  const [taux, setTaux] = useState<TauxDate | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(CLE_JOUR) ?? 'null')?.taux ?? null;
    } catch {
      return null;
    }
  });
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => {
    const charger = (delaiMin: number) => {
      let lu: { taux: TauxDate; le: number } | null = null;
      try {
        lu = JSON.parse(localStorage.getItem(CLE_JOUR) ?? 'null');
      } catch {
        /* rien */
      }
      // Redemandé à chaque ouverture (seule la date est envoyée) ; le dernier taux connu reste affiché en attendant.
      if (lu && Date.now() - lu.le < delaiMin) return;
      // Les 10 derniers jours (le service ne répond pas toujours à « dernier taux ») : on garde le plus récent.
      const aujourdhui = new Date().toISOString().slice(0, 10);
      fetch(
        `${URL_BCE}?startPeriod=${moinsJours(aujourdhui, 10)}&endPeriod=${aujourdhui}&format=csvdata&detail=dataonly`,
      )
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
        .then((csv) => {
          const t = lireCsvBce(csv);
          if (!t) throw new Error('réponse illisible');
          localStorage.setItem(CLE_JOUR, JSON.stringify({ taux: t, le: Date.now() }));
          setTaux(t);
          setErreur(null);
        })
        .catch(() => setErreur('Taux du jour indisponible (pas de connexion ?).'));
    };
    charger(60 * 1000);
    // Application rouverte sans être rechargée (téléphone) : on redemande si le taux a plus de 30 min.
    const auRetour = () => document.visibilityState === 'visible' && charger(30 * 60 * 1000);
    document.addEventListener('visibilitychange', auRetour);
    return () => document.removeEventListener('visibilitychange', auRetour);
  }, []);
  return { taux, erreur };
}
