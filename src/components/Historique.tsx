import { useState } from 'react';
import type { Transaction } from '../types';
import { euros, nombre } from '../format';

interface Props {
  transactions: Transaction[];
  onSupprimer: (id: string) => void;
}

export function Historique({ transactions, onSupprimer }: Props) {
  const [filtre, setFiltre] = useState('');
  const liste = transactions
    .filter((t) => !filtre || (t.ticker + ' ' + t.nom).toLowerCase().includes(filtre.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));

  if (transactions.length === 0) return null;

  return (
    <section>
      <div className="entete-section">
        <h2>Historique</h2>
        <input
          className="filtre"
          placeholder="Filtrer par titre…"
          value={filtre}
          onChange={(e) => setFiltre(e.target.value)}
        />
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Titre</th>
              <th className="num">Quantité</th>
              <th className="num">Prix / montant</th>
              <th className="num">Frais</th>
              <th className="num">Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {liste.map((t) => {
              const total =
                t.type === 'achat'
                  ? -(t.quantite * t.prix + t.frais)
                  : t.type === 'vente'
                    ? t.quantite * t.prix - t.frais
                    : t.prix - t.frais;
              return (
                <tr key={t.id}>
                  <td>{new Date(t.date).toLocaleDateString('fr-FR')}</td>
                  <td><span className={`badge ${t.type}`}>{t.type}</span></td>
                  <td>{t.ticker}</td>
                  <td className="num">{t.type === 'dividende' ? '—' : nombre(t.quantite)}</td>
                  <td className="num">{euros(t.prix)}</td>
                  <td className="num">{euros(t.frais)}</td>
                  <td className={`num ${total >= 0 ? 'pos' : ''}`}>{euros(total)}</td>
                  <td>
                    <button
                      className="lien"
                      onClick={() => confirm('Supprimer cette opération ?') && onSupprimer(t.id)}
                      aria-label={`Supprimer l'opération ${t.type} ${t.ticker} du ${t.date}`}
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
