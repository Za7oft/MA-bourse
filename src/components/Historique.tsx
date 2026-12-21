import { Fragment, useState } from 'react';
import { aCompleter, trierOperations, type Compte, type Tri, type Transaction } from '../types';
import { ChoixTri } from './ChoixTri';
import { euros, nombre } from '../format';
import { LIBELLES_TYPE as LIBELLES, ModifierOperation } from './ModifierOperation';

interface Props {
  transactions: Transaction[];
  comptes: Compte[];
  afficherCompte: boolean;
  onSupprimer: (id: string) => void;
  onModifier: (t: Transaction) => string | null;
}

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

export function Historique({ transactions, comptes, afficherCompte, onSupprimer, onModifier }: Props) {
  const [filtre, setFiltre] = useState('');
  const [edition, setEdition] = useState<string | null>(null);
  const [tri, setTri] = useState<Tri>('date');
  const [typeVu, setTypeVu] = useState<'tous' | 'achat' | 'vente' | 'dividende' | 'compte'>('tous');
  const avecTableau = transactions.some((t) => t.ordre != null);
  const nomCompte = (id: string) => comptes.find((c) => c.id === id)?.nom ?? '?';
  const liste = trierOperations(
    transactions.filter(
      (t) =>
        (typeVu === 'tous' ||
          t.type === typeVu ||
          (typeVu === 'compte' && t.type !== 'achat' && t.type !== 'vente' && t.type !== 'dividende')) &&
        (!filtre || `${t.ticker} ${t.nom} ${t.isin ?? ''}`.toLowerCase().includes(filtre.toLowerCase())),
    ),
    tri,
    true,
  );

  if (transactions.length === 0) return null;

  return (
    <section>
      <div className="entete-section">
        <h2>Historique</h2>
        <div className="outils-historique">
          <ChoixTri tri={tri} onChange={setTri} avecTableau={avecTableau} />
          <label className="choix-tri">
            Voir
            <select value={typeVu} onChange={(e) => setTypeVu(e.target.value as typeof typeVu)}>
              <option value="tous">tout</option>
              <option value="achat">les achats</option>
              <option value="vente">les ventes</option>
              <option value="dividende">les dividendes</option>
              <option value="compte">versements, retraits, frais de compte</option>
            </select>
          </label>
          <input className="filtre" placeholder="Filtrer…" value={filtre} onChange={(e) => setFiltre(e.target.value)} />
        </div>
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
              const total = montantNet(t) || 0; // évite « -0,00 € »
              const colonnes = afficherCompte ? 9 : 8;
              return (
                <Fragment key={t.id}>
                <tr className={aCompleter(t) ? 'incomplete' : ''}>
                  <td>{t.dateApprox ? <span title="Date approximative">≈ {t.dateApprox}</span> : new Date(t.date + 'T00:00:00').toLocaleDateString('fr-FR')}</td>
                  <td><span className={`badge ${t.type}`}>{LIBELLES[t.type]}</span></td>
                  {afficherCompte && <td>{nomCompte(t.compteId)}</td>}
                  <td>{t.ticker || <span className="sous">{t.nom || '—'}</span>}</td>
                  <td className="num">
                    {t.type === 'achat' || t.type === 'vente' ? (aCompleter(t) ? <span className="neg">à saisir</span> : nombre(t.quantite)) : '—'}
                  </td>
                  <td className="num">{euros(t.prix)}</td>
                  <td className="num">{t.frais ? euros(t.frais) : '—'}</td>
                  <td className={`num ${total >= 0 ? 'pos' : ''}`}>{euros(total)}</td>
                  <td className="actions-ligne">
                    <button className="lien" onClick={() => setEdition(edition === t.id ? null : t.id)}>
                      Modifier
                    </button>
                    <button
                      className="lien"
                      onClick={() => confirm('Supprimer cette opération ?') && onSupprimer(t.id)}
                      aria-label={`Supprimer l'opération ${LIBELLES[t.type]} du ${t.date}`}
                    >
                      Supprimer
                    </button>
                  </td>
                </tr>
                {edition === t.id && (
                  <tr>
                    <td colSpan={colonnes}>
                      <ModifierOperation
                        transaction={t}
                        comptes={comptes}
                        onEnregistrer={(m) => {
                          const msg = onModifier(m);
                          if (!msg) setEdition(null);
                          return msg;
                        }}
                        onAnnuler={() => setEdition(null)}
                      />
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
