import { useState } from 'react';
import type { Compte, Transaction } from '../types';
import { euros, nombre } from '../format';

interface Props {
  transactions: Transaction[];
  comptes: Compte[];
  afficherCompte: boolean;
  onSupprimer: (id: string) => void;
}

const LIBELLES: Record<Transaction['type'], string> = {
  achat: 'Achat',
  vente: 'Vente',
  dividende: 'Dividende',
  versement: 'Versement',
  retrait: 'Retrait',
  frais_compte: 'Frais de compte',
};

/** Effet de l'opération sur l'argent du compte : positif quand de l'argent entre. */
function montantNet(t: Transaction): number {
  switch (t.type) {
    case 'achat':
      return -(t.quantite * t.prix + t.frais);
    case 'vente':
      return t.quantite * t.prix - t.frais;
    case 'dividende':
      return t.prix - t.frais;
    case 'versement':
      return t.prix;
    case 'retrait':
    case 'frais_compte':
      return -t.prix;
  }
}

export function Historique({ transactions, comptes, afficherCompte, onSupprimer }: Props) {
  const [filtre, setFiltre] = useState('');
  const nomCompte = (id: string) => comptes.find((c) => c.id === id)?.nom ?? '?';
  const liste = transactions
    .filter((t) => !filtre || `${t.ticker} ${t.nom} ${t.isin ?? ''}`.toLowerCase().includes(filtre.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));

  if (transactions.length === 0) return null;

  return (
    <section>
      <div className="entete-section">
        <h2>Historique</h2>
        <input className="filtre" placeholder="Filtrer…" value={filtre} onChange={(e) => setFiltre(e.target.value)} />
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              {afficherCompte && <th>Compte</th>}
              <th>Titre / description</th>
              <th className="num">Quantité</th>
              <th className="num">Prix / montant</th>
              <th className="num">Frais</th>
              <th className="num">Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {liste.map((t) => {
              const total = montantNet(t);
              return (
                <tr key={t.id}>
                  <td>{new Date(t.date + 'T00:00:00').toLocaleDateString('fr-FR')}</td>
                  <td><span className={`badge ${t.type}`}>{LIBELLES[t.type]}</span></td>
                  {afficherCompte && <td>{nomCompte(t.compteId)}</td>}
                  <td>{t.ticker || <span className="sous">{t.nom || '—'}</span>}</td>
                  <td className="num">{t.type === 'achat' || t.type === 'vente' ? nombre(t.quantite) : '—'}</td>
                  <td className="num">{euros(t.prix)}</td>
                  <td className="num">{t.frais ? euros(t.frais) : '—'}</td>
                  <td className={`num ${total >= 0 ? 'pos' : ''}`}>{euros(total)}</td>
                  <td>
                    <button
                      className="lien"
                      onClick={() => confirm('Supprimer cette opération ?') && onSupprimer(t.id)}
                      aria-label={`Supprimer l'opération ${LIBELLES[t.type]} du ${t.date}`}
                    >
                      Supprimer
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
