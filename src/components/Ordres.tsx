import type { Compte, Transaction } from '../types';
import { euros, nombre, prixEuros } from '../format';

const dateFr = (d: string) => d.split('-').reverse().join('/');

/** Le cours a-t-il atteint la limite de l'ordre ? (achat : cours ≤ limite ; vente : cours ≥ limite) */
export function limiteAtteinte(o: Transaction, coursEuro: number | null): boolean {
  if (coursEuro == null || !(o.prix > 0)) return false;
  return o.type === 'achat' ? coursEuro <= o.prix : coursEuro >= o.prix;
}

/** Texte court d'un ordre : « vente de 10 à 150,00 € ». */
export const texteOrdre = (o: Transaction) =>
  `${o.type === 'achat' ? 'achat' : 'vente'} de ${nombre(o.quantite)} à ${prixEuros(o.prix)}`;

/** Ordres passés chez le courtier, pas encore exécutés. */
export function Ordres({
  ordres,
  comptes,
  noms,
  coursEuro,
  onExecute,
  onAnnuler,
}: {
  ordres: Transaction[];
  comptes: Compte[];
  noms: Record<string, string>;
  coursEuro: (ticker: string) => number | null;
  onExecute: (o: Transaction) => void;
  onAnnuler: (id: string) => void;
}) {
  if (ordres.length === 0)
    return (
      <p className="sous">
        Aucun ordre en cours. Pour en ajouter un : « Nouvelle opération », remplissez l’achat ou la vente comme
        d’habitude (le prix = votre prix limite), puis « Ordre en cours ».
      </p>
    );
  const tries = [...ordres].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <ul className="liste-ordres">
      {tries.map((o) => {
        const c = coursEuro(o.ticker);
        const atteint = limiteAtteinte(o, c);
        const compte = comptes.find((k) => k.id === o.compteId);
        return (
          <li key={o.id} className={atteint ? 'ordre atteint' : 'ordre'}>
            <div>
              <span className={`badge ${o.type}`}>{o.type === 'achat' ? 'Achat' : 'Vente'}</span>{' '}
              <strong>{o.ticker}</strong>{' '}
              {noms[o.ticker] || o.nom ? <span className="sous">{noms[o.ticker] || o.nom}</span> : null}
              {compte && comptes.length > 1 && <span className={`badge ${compte.type}`}>{compte.nom}</span>}
            </div>
            <div>
              {nombre(o.quantite)} à {prixEuros(o.prix)} (limite) · {euros(o.quantite * o.prix)} · passé le{' '}
              {dateFr(o.date)}
              {c != null && <span className="sous"> · cours {prixEuros(c)}</span>}
            </div>
            {atteint && (
              <p className="alerte-ordre">
                Le cours a atteint votre limite : votre ordre est peut-être passé, vérifiez chez votre courtier.
              </p>
            )}
            <div className="boutons">
              <button className="principal" onClick={() => onExecute(o)}>
                Il est passé : l’enregistrer
              </button>
              <button
                onClick={() => {
                  if (confirm(`Retirer l’ordre (${o.ticker}, ${texteOrdre(o)}) ? À faire s’il est annulé ou expiré.`))
                    onAnnuler(o.id);
                }}
              >
                Annulé / expiré
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
