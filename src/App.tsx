import { useMemo, useRef } from 'react';
import { calculerPositions, calculerResume } from './portfolio';
import {
  JOURS_AVANT_RAPPEL,
  noterSauvegarde,
  partagerOuTelecharger,
  rappelNecessaire,
  transactionsEnCsv,
  useDonnees,
  useEtatSauvegarde,
  valider,
} from './storage';
import type { Position, Transaction } from './types';
import { Resume } from './components/Resume';
import { Positions } from './components/Positions';
import { Repartition } from './components/Repartition';
import { FormulaireTransaction } from './components/FormulaireTransaction';
import { Historique } from './components/Historique';

export default function App() {
  const [donnees, setDonnees] = useDonnees();
  const etatSauvegarde = useEtatSauvegarde();
  const fichier = useRef<HTMLInputElement>(null);

  const { positions, erreur } = useMemo(() => {
    try {
      return { positions: calculerPositions(donnees.transactions, donnees.cours), erreur: null };
    } catch (e) {
      return { positions: [] as Position[], erreur: (e as Error).message };
    }
  }, [donnees]);
  const resume = useMemo(() => calculerResume(positions, donnees.transactions), [positions, donnees]);
  const tickersConnus = positions.map((p) => ({ ticker: p.ticker, nom: p.nom }));

  const ajouter = (t: Transaction): string | null => {
    const transactions = [...donnees.transactions, t];
    try {
      calculerPositions(transactions, {});
    } catch (e) {
      return (e as Error).message;
    }
    setDonnees({ ...donnees, transactions });
    return null;
  };

  const supprimer = (id: string) =>
    setDonnees({ ...donnees, transactions: donnees.transactions.filter((t) => t.id !== id) });

  const majCours = (ticker: string, c: number | null) => {
    const cours = { ...donnees.cours };
    if (c == null) delete cours[ticker];
    else cours[ticker] = c;
    setDonnees({ ...donnees, cours });
  };

  const importer = async (f: File) => {
    try {
      const d = valider(JSON.parse(await f.text()));
      if (confirm(`Remplacer vos données par les ${d.transactions.length} opérations de ce fichier ?`)) {
        setDonnees(d);
        // Les données restaurées sont déjà dans un fichier de sauvegarde.
        setTimeout(noterSauvegarde, 0);
      }
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const date = new Date().toISOString().slice(0, 10);

  const sauvegarder = async () => {
    const ok = await partagerOuTelecharger(
      // Format texte : c'est le seul que les téléphones Android acceptent de partager.
      `ma-bourse-sauvegarde-${date}.txt`,
      JSON.stringify(donnees, null, 2),
      'text/plain',
    );
    if (ok) noterSauvegarde();
  };

  return (
    <main>
      <header>
        <h1>Ma Bourse</h1>
        <div className="actions">
          <button onClick={sauvegarder} disabled={donnees.transactions.length === 0}>
            Sauvegarder
          </button>
          <button onClick={() => fichier.current?.click()}>Restaurer</button>
          <button
            onClick={() =>
              partagerOuTelecharger(`ma-bourse-operations-${date}.csv`, transactionsEnCsv(donnees.transactions), 'text/csv')
            }
            disabled={donnees.transactions.length === 0}
          >
            Exporter pour tableur
          </button>
          <input
            ref={fichier}
            type="file"
            accept=".txt,.json,text/plain,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importer(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {rappelNecessaire(etatSauvegarde) && (
        <div className="rappel" role="status">
          <span>
            Vos derniers changements ne sont pas sauvegardés depuis plus de {JOURS_AVANT_RAPPEL} jours.
          </span>
          <button className="principal" onClick={sauvegarder}>Sauvegarder maintenant</button>
        </div>
      )}

      {erreur && <p className="erreur" role="alert">Incohérence dans l’historique : {erreur}</p>}

      <Resume r={resume} />
      <div className="grille">
        <Positions positions={positions} onCours={majCours} />
        <Repartition positions={positions} />
      </div>
      <FormulaireTransaction onAjout={ajouter} tickersConnus={tickersConnus} />
      <Historique transactions={donnees.transactions} onSupprimer={supprimer} />

      <footer>
        Vos données restent uniquement sur cet appareil.{' '}
        {etatSauvegarde.derniere
          ? `Dernière sauvegarde : ${new Date(etatSauvegarde.derniere).toLocaleDateString('fr-FR')}.`
          : 'Aucune sauvegarde faite pour l’instant.'}
      </footer>
    </main>
  );
}
