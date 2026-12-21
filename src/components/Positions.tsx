import { useState } from 'react';
import type { Compte, Position } from '../types';
import { avisEligibilitePea } from '../comptes';
import { euros, nombre, pourcent, signe } from '../format';

interface Props {
  positions: Position[];
  comptes: Compte[];
  afficherCompte: boolean;
  onCours: (ticker: string, cours: number | null) => void;
  onOuvrir: (p: Position) => void;
}

export function Positions({ positions, comptes, afficherCompte, onCours, onOuvrir }: Props) {
  const compte = (id: string) => comptes.find((c) => c.id === id);
  const [voirSoldees, setVoirSoldees] = useState(false);
  const visibles = positions
    .filter((p) => voirSoldees || p.quantite > 0)
    .sort((a, b) => (b.valeur ?? b.investi) - (a.valeur ?? a.investi));

  if (positions.length === 0) {
    return (
      <section>
        <h2>Positions</h2>
        <p className="vide">Aucune action sur ce compte pour l’instant.</p>
      </section>
    );
  }

  return (
    <section>
      <div className="entete-section">
        <h2>Positions</h2>
        <label className="case">
          <input type="checkbox" checked={voirSoldees} onChange={(e) => setVoirSoldees(e.target.checked)} />
          Afficher les lignes soldées
        </label>
      </div>
      <p className="sous astuce">Touchez une action pour voir ses lignes d’achat et de vente.</p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Titre</th>
              <th className="num">Quantité</th>
              <th className="num">PRU</th>
              <th className="num">Cours actuel</th>
              <th className="num">Valeur</th>
              <th className="num">+/− latente</th>
              <th className="num">+/− réalisée</th>
              <th className="num">Dividendes</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((p) => (
              <tr
                key={`${p.compteId}|${p.ticker}`}
                className={`cliquable ${p.quantite === 0 ? 'soldee' : ''}`}
                onClick={() => onOuvrir(p)}
              >
                <td>
                  <button className="lien-titre" onClick={() => onOuvrir(p)}>
                    {p.ticker} ›
                  </button>
                  {compte(p.compteId)?.type === 'PEA' && avisEligibilitePea(p.isin).niveau === 'alerte' && (
                    <span className="alerte-pea-icone" title="Cette valeur n’est en principe pas autorisée dans un PEA"> ⚠️</span>
                  )}
                  {p.nom && <div className="sous">{p.nom}</div>}
                  {afficherCompte && <div className="sous">{compte(p.compteId)?.nom}</div>}
                </td>
                <td className="num">{nombre(p.quantite)}</td>
                <td className="num">{p.quantite > 0 ? euros(p.pru) : '—'}</td>
                <td className="num" onClick={(e) => e.stopPropagation()}>
                  <ChampCours key={String(p.coursActuel)} valeur={p.coursActuel} onChange={(c) => onCours(p.ticker, c)} />
                </td>
                <td className="num">{euros(p.valeur)}</td>
                <td className={`num ${signe(p.plusValueLatente)}`}>
                  {euros(p.plusValueLatente)}
                  <div className="sous">{pourcent(p.plusValueLatentePct)}</div>
                </td>
                <td className={`num ${signe(p.plusValueRealisee)}`}>{euros(p.plusValueRealisee)}</td>
                <td className="num">{euros(p.dividendes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ChampCours({ valeur, onChange }: { valeur: number | null; onChange: (c: number | null) => void }) {
  const [texte, setTexte] = useState(valeur?.toString() ?? '');
  const valider = () => {
    const v = parseFloat(texte.replace(',', '.'));
    onChange(Number.isFinite(v) && v >= 0 ? v : null);
  };
  return (
    <input
      className="champ-cours"
      inputMode="decimal"
      placeholder="à saisir"
      value={texte}
      onChange={(e) => setTexte(e.target.value)}
      onBlur={valider}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      aria-label="Cours actuel"
    />
  );
}
